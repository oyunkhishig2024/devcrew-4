import "server-only";
import { and, desc, eq, isNull, min, ne } from "drizzle-orm";
import { db, issues, pullRequests, workspaces, type Workspace } from "@/db";
import { withBoardLock } from "@/lib/board-lock";
import {
  commitChecks,
  compareBranches,
  createPullRequest,
  getGitHubConnection,
  getPullRequest,
  GitHubError,
  mergeGitHubPullRequest,
} from "@/lib/github";
import { MAX_DESCRIPTION_LENGTH } from "@/lib/issues";

type PullRow = typeof pullRequests.$inferSelect;
type Card = typeof issues.$inferSelect;

export function listPullRequests(workspaceId: number) {
  return db.select().from(pullRequests).where(eq(pullRequests.workspaceId, workspaceId)).orderBy(desc(pullRequests.createdAt));
}

/** Opens the pull request for a tested branch and records it. */
export async function openPullRequest(
  workspace: Workspace,
  encryptedToken: string,
  card: Card,
  input: { branch: string; headSha: string; title: string; body: string },
) {
  const title = input.title || card.title;
  const body = card.githubNumber ? `${input.body}\n\nCloses #${card.githubNumber}` : input.body;
  const pull = await createPullRequest(
    encryptedToken,
    { id: workspace.repoId, fullName: workspace.repoFullName },
    { head: input.branch, base: workspace.repoDefaultBranch, title, body },
  );
  const fresh = { headSha: input.headSha, state: "open" as const, mergeError: null, followUpIssueId: null, updatedAt: new Date() };
  const [row] = await db
    .insert(pullRequests)
    .values({
      ...fresh,
      workspaceId: workspace.id,
      issueId: card.id,
      number: pull.number,
      url: pull.url,
      title,
      body,
      branch: input.branch,
      baseBranch: workspace.repoDefaultBranch,
    })
    // A fix pushed to the same branch updates the pull request it already has.
    .onConflictDoUpdate({ target: [pullRequests.workspaceId, pullRequests.number], set: fresh })
    .returning();
  return row;
}

async function markMerged(row: PullRow) {
  await db
    .update(pullRequests)
    .set({ state: "merged", mergeError: null, mergedAt: new Date(), updatedAt: new Date() })
    .where(eq(pullRequests.id, row.id));
  // Every card that worked on this branch is finished, including conflict fixes.
  await db
    .update(issues)
    .set({ status: "done", agentNote: null, updatedAt: new Date() })
    .where(and(eq(issues.workspaceId, row.workspaceId), eq(issues.branch, row.branch), ne(issues.status, "done")));
}

const setError = (id: number, mergeError: string) =>
  db.update(pullRequests).set({ mergeError, updatedAt: new Date() }).where(eq(pullRequests.id, id));

/** The Tester's report of a merge that can't happen: a new card at the top of To do. */
async function createFollowUp(row: PullRow, title: string, details: string) {
  const created = await withBoardLock(row.workspaceId, async (tx) => {
    const [current] = await tx
      .select({ followUp: pullRequests.followUpIssueId })
      .from(pullRequests)
      .where(and(eq(pullRequests.id, row.id), isNull(pullRequests.followUpIssueId)));
    if (!current) return false;
    const [{ top }] = await tx.select({ top: min(issues.position) }).from(issues).where(eq(issues.workspaceId, row.workspaceId));
    const [original] = row.issueId ? await tx.select({ depth: issues.followUpDepth }).from(issues).where(eq(issues.id, row.issueId)) : [];
    const [card] = await tx
      .insert(issues)
      .values({
        workspaceId: row.workspaceId,
        type: "bug",
        title: `${title} in PR #${row.number}`.slice(0, 120),
        description: `Reported by the Tester agent.\nBranch: ${row.branch}\n${row.url}\n\n${details}`.slice(0, MAX_DESCRIPTION_LENGTH),
        status: "todo",
        priority: "high",
        labels: ["merge"],
        branch: row.branch,
        followUpDepth: (original?.depth ?? 0) + 1,
        position: (top ?? 0) - 1,
      })
      .returning({ id: issues.id });
    await tx
      .update(pullRequests)
      .set({ followUpIssueId: card.id, mergeError: `${title}. A card was added to To do.`, updatedAt: new Date() })
      .where(eq(pullRequests.id, row.id));
    return true;
  });
  return created;
}

export type MergeOutcome =
  | { status: "merged" }
  /** Worth trying again shortly. */
  | { status: "waiting"; message: string }
  | { status: "blocked"; message: string; followUp: boolean };

/**
 * Merges a pull request, or records why it can't be. `auto` merges only the
 * commit the Tester passed. Callers must check the user owns the workspace.
 */
export async function attemptMerge(pullId: number, { auto }: { auto: boolean }): Promise<MergeOutcome> {
  const blocked = (message: string, followUp = false) => ({ status: "blocked" as const, message, followUp });
  const [found] = await db
    .select({ row: pullRequests, workspace: workspaces })
    .from(pullRequests)
    .innerJoin(workspaces, eq(workspaces.id, pullRequests.workspaceId))
    .where(eq(pullRequests.id, pullId));
  if (!found) return blocked("That pull request no longer exists.");
  const { row, workspace } = found;
  if (row.state === "merged") return { status: "merged" };
  const connection = await getGitHubConnection(workspace.ownerId);
  if (!connection) return blocked("Connect your GitHub account first.");
  const token = connection.accessToken;

  const pull = await getPullRequest(token, workspace.repoId, row.number);
  if (pull.merged) {
    await markMerged(row);
    return { status: "merged" };
  }
  if (pull.state === "closed") {
    await db.update(pullRequests).set({ state: "closed", updatedAt: new Date() }).where(eq(pullRequests.id, row.id));
    return blocked("The pull request was closed on GitHub.");
  }
  if (auto && pull.headSha !== row.headSha) {
    const message = "The branch changed after testing, so it was not merged automatically.";
    await setError(row.id, message);
    return blocked(message);
  }
  if (pull.mergeable === null) return { status: "waiting", message: "GitHub is still checking for conflicts." };

  if (!pull.mergeable) {
    // GitHub doesn't name conflicting files; those changed on both sides are the candidates.
    const ours = await compareBranches(token, workspace.repoId, row.baseBranch, row.branch);
    const theirs = ours && (await compareBranches(token, workspace.repoId, ours.mergeBase, row.baseBranch));
    const both = ours && theirs ? ours.files.filter((file) => theirs.files.includes(file)) : [];
    await createFollowUp(
      row,
      "Merge conflict",
      `Merge ${row.baseBranch} into ${row.branch}, resolve the conflicts and push.\nFiles changed on both sides:\n${both.map((file) => `- ${file}`).join("\n") || "(unknown)"}`,
    );
    return blocked("Merge conflict. A card was added to To do.", true);
  }

  const checks = await commitChecks(token, workspace.repoId, pull.headSha);
  if (checks.failures.length) {
    await createFollowUp(row, "Build failed", `Fix these failing checks on ${row.branch} and push:\n${checks.failures.map((item) => `- ${item}`).join("\n")}`);
    return blocked("Checks failed. A card was added to To do.", true);
  }
  if (checks.pending) return { status: "waiting", message: "Checks are still running." };

  try {
    await mergeGitHubPullRequest(token, workspace.repoId, row.number, pull.headSha);
  } catch (error) {
    if (!(error instanceof GitHubError)) throw error;
    const message =
      error.status === 405
        ? "GitHub refused the merge. A branch rule may require a review or a check."
        : `GitHub couldn't merge it (${error.status}). Try again.`;
    await setError(row.id, message);
    return blocked(message);
  }
  await markMerged(row);
  return { status: "merged" };
}

/** Picks up merges and closes made on GitHub. */
export async function syncPullRequests(workspace: Workspace, encryptedToken: string) {
  const open = await db
    .select()
    .from(pullRequests)
    .where(and(eq(pullRequests.workspaceId, workspace.id), eq(pullRequests.state, "open")))
    .limit(30);
  let changed = 0;
  for (const row of open) {
    try {
      const pull = await getPullRequest(encryptedToken, workspace.repoId, row.number);
      if (pull.merged) {
        await markMerged(row);
        changed++;
      } else if (pull.state === "closed") {
        changed++;
        await db.update(pullRequests).set({ state: "closed", updatedAt: new Date() }).where(eq(pullRequests.id, row.id));
      }
    } catch (error) {
      console.error("Could not sync a pull request", error);
    }
  }
  return changed;
}

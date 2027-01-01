import "server-only";
import { and, eq, inArray, min } from "drizzle-orm";
import { issues, type Workspace } from "@/db";
import { withBoardLock } from "@/lib/board-lock";
import { listRepoIssues, type GitHubIssue } from "@/lib/github";
import type { IssuePriority, IssueType } from "@/lib/issues";

const MAX_BODY_LENGTH = 10_000;

function typeFromLabels(labels: string[]): IssueType | undefined {
  const names = labels.map((label) => label.toLowerCase());
  if (names.includes("bug")) return "bug";
  if (names.includes("enhancement") || names.includes("feature")) return "feature";
}

/** Reads labels such as "high" or "priority: urgent". */
function priorityFromLabels(labels: string[]): IssuePriority | undefined {
  for (const label of labels) {
    const match = /^(?:priority\s*[:/-]?\s*)?(low|medium|high|urgent|critical)$/i.exec(label.trim());
    if (match) {
      const value = match[1].toLowerCase();
      return value === "critical" ? "urgent" : (value as IssuePriority);
    }
  }
}

const githubFields = (issue: GitHubIssue) => ({
  title: issue.title,
  description: issue.body.length > MAX_BODY_LENGTH ? `${issue.body.slice(0, MAX_BODY_LENGTH)}…` : issue.body,
  labels: issue.labels,
  githubUrl: issue.url,
  githubState: issue.state,
});

/**
 * Copies the repository's issues onto the board. New open issues go to the top of
 * To do; closing one moves its card to Done and reopening it moves it back.
 * Callers must first check that the user owns the workspace.
 */
export async function syncGitHubIssues(workspace: Workspace, encryptedToken: string) {
  const remote = await listRepoIssues(encryptedToken, workspace.repoId);

  return withBoardLock(workspace.id, async (tx) => {
    const cards = await tx.select().from(issues).where(eq(issues.workspaceId, workspace.id));
    const byNumber = new Map(cards.flatMap((card) => (card.githubNumber ? [[card.githubNumber, card] as const] : [])));
    const [{ top }] = await tx
      .select({ top: min(issues.position) })
      .from(issues)
      .where(eq(issues.workspaceId, workspace.id));
    // Every card placed at the top of a column takes the next position up.
    let position = top ?? 0;
    let added = 0;
    let changed = 0;

    // Oldest first, so the newest issue ends up on top.
    for (const issue of [...remote.issues].sort((a, b) => a.number - b.number)) {
      const card = byNumber.get(issue.number);
      const next = githubFields(issue);

      if (!card) {
        // Issues closed before the board first saw them are left out.
        if (issue.state === "closed") continue;
        await tx.insert(issues).values({
          ...next,
          workspaceId: workspace.id,
          githubNumber: issue.number,
          type: typeFromLabels(issue.labels) ?? "issue",
          priority: priorityFromLabels(issue.labels) ?? "medium",
          status: "todo",
          position: --position,
        });
        added++;
        changed++;
        continue;
      }

      const labelsChanged = JSON.stringify(card.labels) !== JSON.stringify(next.labels);
      const stateChanged = card.githubState !== next.githubState;
      if (
        !labelsChanged &&
        !stateChanged &&
        card.title === next.title &&
        card.description === next.description &&
        card.githubUrl === next.githubUrl
      ) {
        continue;
      }

      const moveTo = !stateChanged
        ? undefined
        : issue.state === "closed"
          ? ("done" as const)
          : card.status === "done"
            ? ("todo" as const)
            : undefined;
      await tx
        .update(issues)
        .set({
          ...next,
          // Board choices stand unless the labels on GitHub change.
          type: labelsChanged ? typeFromLabels(issue.labels) : undefined,
          priority: labelsChanged ? priorityFromLabels(issue.labels) : undefined,
          status: moveTo,
          position: moveTo && moveTo !== card.status ? --position : undefined,
          updatedAt: new Date(),
        })
        .where(eq(issues.id, card.id));
      changed++;
    }

    // Remove cards whose issue was deleted or transferred, if every issue was read.
    if (remote.complete) {
      const numbers = new Set(remote.issues.map((issue) => issue.number));
      const gone = [...byNumber.values()].filter((card) => !numbers.has(card.githubNumber!)).map((card) => card.id);
      if (gone.length) {
        await tx.delete(issues).where(and(eq(issues.workspaceId, workspace.id), inArray(issues.id, gone)));
        changed += gone.length;
      }
    }

    return { added, changed };
  });
}

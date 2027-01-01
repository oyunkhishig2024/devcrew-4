"use server";

import { and, asc, eq, max, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, issues } from "@/db";
import { withBoardLock, type Transaction } from "@/lib/board-lock";
import { GitHubError, getGitHubConnection } from "@/lib/github";
import { syncGitHubIssues } from "@/lib/issue-sync";
import {
  ISSUE_PRIORITIES,
  ISSUE_STATUSES,
  ISSUE_TYPES,
  MAX_DESCRIPTION_LENGTH,
  MAX_LABELS,
  MAX_LABEL_LENGTH,
  MAX_TITLE_LENGTH,
  type IssueInput,
  type IssueStatus,
} from "@/lib/issues";
import { pickNext, runCard, stopCard } from "@/lib/pipeline/engine";
import { syncPullRequests } from "@/lib/pull-requests";
import { requireLocalUser } from "@/lib/session";
import { getWorkspace } from "@/lib/workspaces";

export type BoardActionState = { error?: string };

const NOT_FOUND = { error: "That card no longer exists. Reload the board." };

async function ownsWorkspace(workspaceId: number) {
  const user = await requireLocalUser();
  return Boolean(await getWorkspace(user.id, workspaceId));
}

function isId(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) > 0 && (value as number) <= 2147483647;
}

function oneOf<T extends string>(allowed: readonly T[], value: unknown): value is T {
  return allowed.includes(value as T);
}

/** Server actions can be called with anything, so check every field. */
function parseInput(input: IssueInput): { error: string } | { value: IssueInput } {
  const title = String(input?.title ?? "").trim();
  const description = String(input?.description ?? "").trim();
  if (!title || title.length > MAX_TITLE_LENGTH) {
    return { error: `Enter a title of up to ${MAX_TITLE_LENGTH} characters.` };
  }
  if (description.length > MAX_DESCRIPTION_LENGTH) {
    return { error: `Keep the description under ${MAX_DESCRIPTION_LENGTH} characters.` };
  }
  const { type, status, priority } = input;
  if (!oneOf(ISSUE_TYPES, type)) return { error: "Choose a type." };
  if (!oneOf(ISSUE_STATUSES, status)) return { error: "Choose a status." };
  if (!oneOf(ISSUE_PRIORITIES, priority)) return { error: "Choose a priority." };

  if (!Array.isArray(input.labels)) return { error: "Check your labels." };
  const labels = [...new Set(input.labels.map((label) => String(label).trim()).filter(Boolean))];
  if (labels.length > MAX_LABELS || labels.some((label) => label.length > MAX_LABEL_LENGTH)) {
    return { error: `Add up to ${MAX_LABELS} labels of ${MAX_LABEL_LENGTH} characters each.` };
  }

  const dueDate = input.dueDate || null;
  if (dueDate) {
    const parsed = new Date(`${dueDate}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== dueDate) {
      return { error: "Enter a valid due date." };
    }
  }

  return { value: { type, title, description, status, priority, labels, dueDate } };
}

async function nextPosition(tx: Transaction, workspaceId: number, status: IssueStatus) {
  const [row] = await tx
    .select({ last: max(issues.position) })
    .from(issues)
    .where(and(eq(issues.workspaceId, workspaceId), eq(issues.status, status)));
  return (row.last ?? -1) + 1;
}

export async function createIssueAction(workspaceId: number, input: IssueInput): Promise<BoardActionState> {
  if (!(await ownsWorkspace(workspaceId))) return { error: "Workspace not found." };
  const parsed = parseInput(input);
  if ("error" in parsed) return parsed;

  await withBoardLock(workspaceId, async (tx) => {
    const position = await nextPosition(tx, workspaceId, parsed.value.status);
    await tx.insert(issues).values({ ...parsed.value, workspaceId, position });
  });
  await pickNext(workspaceId);
  revalidatePath("/dashboard/board");
  return {};
}

export async function updateIssueAction(
  workspaceId: number,
  issueId: number,
  input: IssueInput,
): Promise<BoardActionState> {
  if (!(await ownsWorkspace(workspaceId)) || !isId(issueId)) return NOT_FOUND;

  const where = and(eq(issues.id, issueId), eq(issues.workspaceId, workspaceId));
  const [card] = await db.select({ githubNumber: issues.githubNumber }).from(issues).where(where);
  if (!card) return NOT_FOUND;
  const fromGitHub = card.githubNumber !== null;
  // GitHub's own text may be longer than the form allows, so it isn't validated.
  const parsed = parseInput(fromGitHub ? { ...input, title: "GitHub", description: "", labels: [] } : input);
  if ("error" in parsed) return parsed;
  const { type, status, priority, dueDate } = parsed.value;
  const changes = fromGitHub ? { type, status, priority, dueDate } : parsed.value;

  const found = await withBoardLock(workspaceId, async (tx) => {
    const [current] = await tx.select({ status: issues.status }).from(issues).where(where);
    if (!current) return false;
    // A card that changes column goes to the bottom of the new one.
    const position =
      current.status === parsed.value.status
        ? undefined
        : await nextPosition(tx, workspaceId, parsed.value.status);
    await tx
      .update(issues)
      .set({ ...changes, position, updatedAt: new Date() })
      .where(where);
    return true;
  });
  if (!found) return NOT_FOUND;
  revalidatePath("/dashboard/board");
  return {};
}

export async function moveIssueAction(
  workspaceId: number,
  issueId: number,
  status: IssueStatus,
  index: number,
): Promise<BoardActionState> {
  if (!(await ownsWorkspace(workspaceId)) || !isId(issueId)) return NOT_FOUND;
  if (!oneOf(ISSUE_STATUSES, status) || !Number.isSafeInteger(index) || index < 0) {
    return { error: "That move isn't possible." };
  }

  const found = await withBoardLock(workspaceId, async (tx) => {
    const where = and(eq(issues.id, issueId), eq(issues.workspaceId, workspaceId));
    const [moved] = await tx.update(issues).set({ status, updatedAt: new Date() }).where(where).returning({ id: issues.id });
    if (!moved) return false;

    const column = await tx
      .select({ id: issues.id })
      .from(issues)
      .where(and(eq(issues.workspaceId, workspaceId), eq(issues.status, status), eq(issues.hidden, false)))
      .orderBy(asc(issues.position), asc(issues.id));
    const ids = column.map((row) => row.id).filter((id) => id !== issueId);
    ids.splice(index, 0, issueId);
    const cases = sql.join(
      ids.map((id, position) => sql`when ${issues.id} = ${id} then ${position}::int`),
      sql` `,
    );
    await tx
      .update(issues)
      .set({ position: sql`case ${cases} else ${issues.position} end` })
      .where(and(eq(issues.workspaceId, workspaceId), eq(issues.status, status)));
    return true;
  });
  if (!found) return NOT_FOUND;
  revalidatePath("/dashboard/board");
  return {};
}

/** Removes a card from the board. A GitHub issue itself is left untouched. */
export async function deleteIssueAction(workspaceId: number, issueId: number): Promise<BoardActionState> {
  if (!(await ownsWorkspace(workspaceId)) || !isId(issueId)) return NOT_FOUND;
  const where = and(eq(issues.id, issueId), eq(issues.workspaceId, workspaceId));
  // Don't leave an agent working on a card that is gone.
  await stopCard(workspaceId, issueId);
  await withBoardLock(workspaceId, async (tx) => {
    const [card] = await tx.select({ githubNumber: issues.githubNumber }).from(issues).where(where);
    if (!card) return;
    if (card.githubNumber === null) await tx.delete(issues).where(where);
    else await tx.update(issues).set({ hidden: true, updatedAt: new Date() }).where(where);
  });
  revalidatePath("/dashboard/board");
  return {};
}

/** Hands a card to the Analyst agent, which starts the pipeline. */
export async function runIssueAction(workspaceId: number, issueId: number): Promise<BoardActionState> {
  if (!(await ownsWorkspace(workspaceId)) || !isId(issueId)) return NOT_FOUND;
  const result = await runCard(workspaceId, issueId);
  revalidatePath("/dashboard/board");
  return result;
}

export async function stopIssueAction(workspaceId: number, issueId: number): Promise<BoardActionState> {
  if (!(await ownsWorkspace(workspaceId)) || !isId(issueId)) return NOT_FOUND;
  await stopCard(workspaceId, issueId);
  revalidatePath("/dashboard/board");
  return {};
}

export type SyncResult = { added: number; error?: string; reconnect?: boolean };

/** Brings the board up to date with the workspace repository's GitHub issues. */
export async function syncIssuesAction(workspaceId: number): Promise<SyncResult> {
  const user = await requireLocalUser();
  const workspace = await getWorkspace(user.id, workspaceId);
  if (!workspace) return { added: 0, error: "Workspace not found." };
  const connection = await getGitHubConnection(user.id);
  if (!connection) return { added: 0, error: "Connect your GitHub account to load issues.", reconnect: true };

  try {
    const { added, changed } = await syncGitHubIssues(workspace, connection.accessToken);
    const pulls = await syncPullRequests(workspace, connection.accessToken);
    if (added) await pickNext(workspaceId);
    // Only re-render when there is something new to show.
    if (changed || pulls) revalidatePath("/dashboard/board");
    return { added };
  } catch (error) {
    if (error instanceof GitHubError) {
      if (error.status === 401) {
        return { added: 0, error: "Your GitHub connection expired. Connect it again.", reconnect: true };
      }
      if (error.status === 410) return { added: 0, error: "Issues are turned off for this repository." };
    }
    console.error("Failed to sync GitHub issues", error);
    return { added: 0, error: "We couldn't load issues from GitHub. Please try again." };
  }
}

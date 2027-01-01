import "server-only";
import { and, asc, desc, eq } from "drizzle-orm";
import { agentRuns, db, issues, pullRequests } from "@/db";
import type { BoardIssue } from "@/lib/issues";

/** Callers must first check that the user owns the workspace. */
export async function listIssues(workspaceId: number): Promise<BoardIssue[]> {
  const [cards, runs, pulls] = await Promise.all([
    db
      .select({
        id: issues.id,
        assignee: issues.assignee,
        type: issues.type,
        title: issues.title,
        description: issues.description,
        status: issues.status,
        priority: issues.priority,
        labels: issues.labels,
        dueDate: issues.dueDate,
        githubNumber: issues.githubNumber,
        githubUrl: issues.githubUrl,
        agentNote: issues.agentNote,
        branch: issues.branch,
      })
      .from(issues)
      .where(and(eq(issues.workspaceId, workspaceId), eq(issues.hidden, false)))
      .orderBy(asc(issues.position), asc(issues.id)),
    // The latest run of each card.
    db
      .selectDistinctOn([agentRuns.issueId], {
        issueId: agentRuns.issueId,
        id: agentRuns.id,
        agentKey: agentRuns.agentKey,
        status: agentRuns.status,
        turns: agentRuns.turns,
        maxTurns: agentRuns.maxTurns,
      })
      .from(agentRuns)
      .where(eq(agentRuns.workspaceId, workspaceId))
      .orderBy(agentRuns.issueId, desc(agentRuns.id)),
    db
      .select()
      .from(pullRequests)
      .where(and(eq(pullRequests.workspaceId, workspaceId), eq(pullRequests.state, "open"))),
  ]);
  const latest = new Map(runs.map(({ issueId, ...run }) => [issueId, run]));
  return cards.map(({ branch, ...card }) => {
    // A conflict fix shares the branch, but still has to be run until it reaches testing.
    const pull = pulls.find((row) => row.issueId === card.id || (card.status === "testing" && row.branch === branch));
    return {
      ...card,
      run: latest.get(card.id) ?? null,
      pr: pull && card.status !== "done" ? { number: pull.number, url: pull.url, failed: Boolean(pull.mergeError) } : null,
    };
  });
}

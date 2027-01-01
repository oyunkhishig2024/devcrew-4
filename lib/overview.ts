import "server-only";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { agentRuns, db, issues, pullRequests } from "@/db";

const WEEK_MS = 7 * 24 * 60 * 60_000;

/** The numbers and lists on the Overview page. Callers must first check that the user owns the workspace. */
export async function getOverview(workspaceId: number) {
  const [cards, running, open] = await Promise.all([
    db
      .select({
        id: issues.id,
        title: issues.title,
        status: issues.status,
        priority: issues.priority,
        assignee: issues.assignee,
        createdAt: issues.createdAt,
      })
      .from(issues)
      .where(and(eq(issues.workspaceId, workspaceId), eq(issues.hidden, false)))
      .orderBy(sql`array_position(array['urgent','high','medium','low'], ${issues.priority})`, asc(issues.position)),
    db
      .select({
        id: agentRuns.id,
        agentKey: agentRuns.agentKey,
        status: agentRuns.status,
        issueId: agentRuns.issueId,
        title: issues.title,
        turns: agentRuns.turns,
        maxTurns: agentRuns.maxTurns,
      })
      .from(agentRuns)
      .innerJoin(issues, eq(issues.id, agentRuns.issueId))
      .where(and(eq(agentRuns.workspaceId, workspaceId), inArray(agentRuns.status, ["queued", "running"])))
      .orderBy(asc(agentRuns.createdAt)),
    db.$count(pullRequests, and(eq(pullRequests.workspaceId, workspaceId), eq(pullRequests.state, "open"))),
  ]);

  const openCards = cards.filter((card) => card.status !== "done");
  const weekAgo = Date.now() - WEEK_MS;

  return {
    openTasks: openCards.length,
    addedThisWeek: openCards.filter((card) => card.createdAt.getTime() >= weekAgo).length,
    inProgress: openCards.filter((card) => card.status !== "todo").length,
    agentsWorking: new Set(running.filter((run) => run.status === "running").map((run) => run.agentKey)).size,
    openPulls: open,
    upcoming: openCards.filter((card) => card.status === "todo").slice(0, 5),
    running,
  };
}

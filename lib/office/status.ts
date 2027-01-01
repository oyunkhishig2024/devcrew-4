import "server-only";
import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { agentActivity, agentRuns, agents, db, issues } from "@/db";
import { startOfMonth } from "@/lib/agent-queries";
import { AGENT_DEFAULTS, AGENT_KEYS, toModelId } from "@/lib/agents";
import type { OfficeAgent, OfficeStatus } from "@/lib/office/types";

/**
 * What every agent is doing now. Polled every few seconds, so it only reads the
 * database. Callers must first check that the user owns the workspace.
 */
export async function getOfficeAgents(workspaceId: number): Promise<OfficeAgent[]> {
  const inWorkspace = eq(agents.workspaceId, workspaceId);
  const [rows, runs, spending, latest] = await Promise.all([
    db.select().from(agents).where(inWorkspace),
    db
      .select({
        agentKey: agentRuns.agentKey,
        status: agentRuns.status,
        issueId: agentRuns.issueId,
        title: issues.title,
        turns: agentRuns.turns,
        maxTurns: agentRuns.maxTurns,
        startedAt: agentRuns.startedAt,
      })
      .from(agentRuns)
      .innerJoin(issues, eq(issues.id, agentRuns.issueId))
      .where(and(eq(agentRuns.workspaceId, workspaceId), inArray(agentRuns.status, ["queued", "running"])))
      .orderBy(asc(agentRuns.createdAt)),
    db
      .select({ agentId: agentActivity.agentId, micros: sql<number>`sum(${agentActivity.costMicros})`.mapWith(Number) })
      .from(agentActivity)
      .innerJoin(agents, eq(agents.id, agentActivity.agentId))
      .where(and(inWorkspace, gte(agentActivity.createdAt, startOfMonth())))
      .groupBy(agentActivity.agentId),
    db
      .selectDistinctOn([agentActivity.agentId], {
        agentId: agentActivity.agentId,
        title: agentActivity.title,
        detail: agentActivity.detail,
        at: agentActivity.createdAt,
      })
      .from(agentActivity)
      .innerJoin(agents, eq(agents.id, agentActivity.agentId))
      .where(inWorkspace)
      .orderBy(agentActivity.agentId, desc(agentActivity.createdAt)),
  ]);

  return AGENT_KEYS.map((key) => {
    // A workspace gets its agent rows on the first visit to AI team; until then, show the defaults.
    const row = rows.find((agent) => agent.key === key);
    const { description, model, budgetCents } = row ?? AGENT_DEFAULTS[key];
    const spentMicros = spending.find((item) => item.agentId === row?.id)?.micros ?? 0;
    const event = latest.find((item) => item.agentId === row?.id);
    const own = runs.filter((run) => run.agentKey === key);
    const running = own.find((run) => run.status === "running");
    const task = running ?? own[0];

    // The same precedence as the agent cards, plus "queued".
    const status: OfficeStatus =
      row && !row.enabled
        ? "paused"
        : spentMicros >= budgetCents * 10_000
          ? "over_budget"
          : running
            ? "working"
            : task
              ? "queued"
              : "idle";

    return {
      key,
      status,
      description,
      model: toModelId(model),
      budgetCents,
      spentMicros,
      task: task
        ? {
            issueId: task.issueId,
            title: task.title,
            turns: task.turns,
            maxTurns: task.maxTurns,
            startedAt: task === running ? (task.startedAt?.toISOString() ?? null) : null,
          }
        : null,
      waiting: Math.max(own.length - 1, 0),
      lastActivity: event ? { title: event.title, detail: event.detail, at: event.at.toISOString() } : null,
    };
  });
}

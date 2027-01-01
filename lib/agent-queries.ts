import "server-only";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { agentActivity, agentRuns, agents, db, issues } from "@/db";
import {
  AGENT_DEFAULTS,
  AGENT_KEYS,
  type ActivityItem,
  type AgentStatus,
  type AgentView,
  DEFAULT_MAX_TURNS,
  toModelId,
} from "@/lib/agents";
import { roiActivity } from "@/lib/switch-roi";
import { scanStates } from "@/lib/switch-scan/service";

export function startOfMonth() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/** This month's spending and agent runs for one agent. */
export async function monthlyUsage(agentId: number) {
  const [row] = await db
    .select({
      spentMicros: sql<number>`coalesce(sum(${agentActivity.costMicros}), 0)`.mapWith(Number),
      runs: sql<number>`count(*) filter (where ${agentActivity.type} = 'run')`.mapWith(Number),
    })
    .from(agentActivity)
    .where(and(eq(agentActivity.agentId, agentId), gte(agentActivity.createdAt, startOfMonth())));
  return row;
}

/** Adds any default agent the workspace doesn't have yet. */
export function ensureAgents(workspaceId: number) {
  return db
    .insert(agents)
    .values(
      AGENT_KEYS.map((key) => {
        const { description, instructions, skills, model, budgetCents } = AGENT_DEFAULTS[key];
        // trustScore and trustChecks are unused legacy columns that can't be null.
        return { workspaceId, key, description, instructions, skills, model, budgetCents, trustScore: 0, trustChecks: [] };
      }),
    )
    .onConflictDoNothing();
}

/** Callers must first check that the user owns the workspace. */
export async function listAgents(workspaceId: number, switchKey: string | null): Promise<AgentView[]> {
  await ensureAgents(workspaceId);
  const cards = await db
    .select({ id: issues.id, title: issues.title, assignee: issues.assignee, status: issues.status, at: issues.updatedAt })
    .from(issues)
    .where(and(eq(issues.workspaceId, workspaceId), eq(issues.hidden, false)));

  const [scans, roi] = await Promise.all([scanStates(workspaceId), roiActivity(switchKey)]);
  // Read again: checking scan states may have followed a finished scan.
  const fresh = await db.select().from(agents).where(eq(agents.workspaceId, workspaceId));

  const running = new Set(
    (
      await db
        .select({ key: agentRuns.agentKey })
        .from(agentRuns)
        .where(and(eq(agentRuns.workspaceId, workspaceId), eq(agentRuns.status, "running")))
    ).map((run) => run.key),
  );

  const views = await Promise.all(
    fresh.map(async (row): Promise<AgentView> => {
      const [usage, events] = await Promise.all([
        monthlyUsage(row.id),
        db
          .select()
          .from(agentActivity)
          .where(eq(agentActivity.agentId, row.id))
          .orderBy(desc(agentActivity.createdAt))
          .limit(30),
      ]);
      const assigned = cards.filter((card) => card.assignee === `${AGENT_DEFAULTS[row.key].name} agent`);
      const activity: ActivityItem[] = [
        ...events.map((event) => ({
          id: `event-${event.id}`,
          type: event.type,
          title: event.title,
          detail: event.detail,
          costMicros: event.costMicros,
          at: event.createdAt.toISOString(),
        })),
        ...assigned.map((card) => ({
          id: `card-${card.id}`,
          type: "card" as const,
          title: `Assigned to DC-${card.id}`,
          detail: card.title,
          costMicros: 0,
          at: card.at.toISOString(),
        })),
      ].sort((a, b) => b.at.localeCompare(a.at));

      const status: AgentStatus = !row.enabled
        ? "paused"
        : usage.spentMicros >= row.budgetCents * 10_000
          ? "over_budget"
          : running.has(row.key)
            ? "working"
            : "idle";

      return {
        id: row.id,
        key: row.key,
        description: row.description,
        instructions: row.instructions,
        skills: row.skills,
        model: toModelId(row.model),
        budgetCents: row.budgetCents,
        maxTurns: row.maxTurns ?? DEFAULT_MAX_TURNS[row.key],
        enabled: row.enabled,
        status,
        trustScore: row.switchScore,
        scanCostMicros: row.switchCostMicros,
        trustScannedAt: row.switchScannedAt?.toISOString() ?? null,
        // A score with no evaluation came from the earlier code scan.
        trustStale: row.switchScannedAt !== null && (row.configUpdatedAt > row.switchScannedAt || !row.switchEvaluationId),
        scanning: scans.get(row.id)?.scanning ?? false,
        scanError: scans.get(row.id)?.error ?? null,
        roiInteractions: roi ? ((row.switchAgentId && roi.get(row.switchAgentId)) || 0) : null,
        spentMicros: usage.spentMicros,
        runsThisMonth: usage.runs,
        activity,
      };
    }),
  );
  return views.sort((a, b) => AGENT_KEYS.indexOf(a.key) - AGENT_KEYS.indexOf(b.key));
}

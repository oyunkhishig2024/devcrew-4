import "server-only";
import { and, desc, eq, ne, sql } from "drizzle-orm";
import { agentActivity, agentRuns, agents, db, issues, pullRequests } from "@/db";
import { AGENT_DEFAULTS } from "@/lib/agents";

export type ActivityEvent = {
  id: string;
  kind: "card" | "started" | "finished" | "failed" | "opened" | "merged" | "closed" | "config" | "scan" | "model";
  actor: string;
  action: string;
  detail: string;
  costMicros: number;
  at: Date;
};

const OUTCOMES = { succeeded: "finished", failed: "could not finish", stopped: "was stopped on" } as const;

const agentName = (key: keyof typeof AGENT_DEFAULTS) => `${AGENT_DEFAULTS[key].name} agent`;

const lowerFirst = (text: string) => (text.startsWith("SwitchAgent") ? text : text.charAt(0).toLowerCase() + text.slice(1));

/** What happened in a workspace, newest first. Callers must first check that the user owns it. */
export async function listActivity(workspaceId: number, limit: number): Promise<ActivityEvent[]> {
  const [cards, runs, pulls, events] = await Promise.all([
    db
      .select({ id: issues.id, title: issues.title, githubNumber: issues.githubNumber, createdAt: issues.createdAt })
      .from(issues)
      .where(and(eq(issues.workspaceId, workspaceId), eq(issues.hidden, false)))
      .orderBy(desc(issues.createdAt))
      .limit(limit),
    db
      .select({ run: agentRuns, title: issues.title })
      .from(agentRuns)
      .innerJoin(issues, eq(issues.id, agentRuns.issueId))
      .where(eq(agentRuns.workspaceId, workspaceId))
      .orderBy(desc(sql`coalesce(${agentRuns.finishedAt}, ${agentRuns.startedAt}, ${agentRuns.createdAt})`))
      .limit(limit),
    db
      .select()
      .from(pullRequests)
      .where(eq(pullRequests.workspaceId, workspaceId))
      .orderBy(desc(pullRequests.updatedAt))
      .limit(limit),
    db
      .select({ event: agentActivity, key: agents.key })
      .from(agentActivity)
      .innerJoin(agents, eq(agents.id, agentActivity.agentId))
      // Runs are read from agent_runs, which also knows when they started.
      .where(and(eq(agents.workspaceId, workspaceId), ne(agentActivity.type, "run")))
      .orderBy(desc(agentActivity.createdAt))
      .limit(limit),
  ]);

  const items: ActivityEvent[] = [];
  const add = (item: Omit<ActivityEvent, "costMicros"> & { costMicros?: number }) => items.push({ costMicros: 0, ...item });

  for (const card of cards) {
    add({
      id: `card-${card.id}`,
      kind: "card",
      actor: `DC-${card.id}`,
      action: card.githubNumber ? `was imported from GitHub issue #${card.githubNumber}` : "was added to the board",
      detail: card.title,
      at: card.createdAt,
    });
  }
  for (const { run, title } of runs) {
    const actor = agentName(run.agentKey);
    if (run.startedAt) {
      add({ id: `start-${run.id}`, kind: "started", actor, action: `started working on DC-${run.issueId}`, detail: title, at: run.startedAt });
    }
    if (run.finishedAt && run.status !== "queued" && run.status !== "running") {
      add({
        id: `end-${run.id}`,
        kind: run.status === "succeeded" ? "finished" : "failed",
        actor,
        action: `${OUTCOMES[run.status]} DC-${run.issueId}`,
        detail: run.status === "succeeded" ? title : (run.error ?? title),
        costMicros: run.costMicros,
        at: run.finishedAt,
      });
    }
  }
  for (const pull of pulls) {
    const actor = `PR #${pull.number}`;
    add({ id: `opened-${pull.id}`, kind: "opened", actor, action: "was opened", detail: pull.title, at: pull.createdAt });
    if (pull.mergedAt) {
      add({ id: `merged-${pull.id}`, kind: "merged", actor, action: "was merged", detail: pull.title, at: pull.mergedAt });
    } else if (pull.state === "closed") {
      add({ id: `closed-${pull.id}`, kind: "closed", actor, action: "was closed", detail: pull.title, at: pull.updatedAt });
    }
  }
  for (const { event, key } of events) {
    if (event.type === "run") continue;
    add({
      id: `event-${event.id}`,
      kind: event.type,
      actor: agentName(key),
      action: lowerFirst(event.title),
      detail: event.detail,
      costMicros: event.costMicros,
      at: event.createdAt,
    });
  }

  return items.sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, limit);
}

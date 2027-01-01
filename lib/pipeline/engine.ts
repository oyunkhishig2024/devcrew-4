import "server-only";
import { and, asc, eq, inArray, isNull, lt, max, sql } from "drizzle-orm";
import { agentActivity, agentRuns, agents, db, issues, workspaces } from "@/db";
import { ensureAgents, monthlyUsage } from "@/lib/agent-queries";
import { AGENT_DEFAULTS, DEFAULT_MAX_TURNS, type AgentKey } from "@/lib/agents";
import { asModelError, claude, ModelError } from "@/lib/anthropic";
import { withBoardLock } from "@/lib/board-lock";
import { decrypt } from "@/lib/crypto";
import { compareBranches, getGitHubConnection } from "@/lib/github";
import { inngest } from "@/lib/inngest/client";
import type { IssueStatus } from "@/lib/issues";
import { kickoffMessage } from "@/lib/pipeline/protocol";
import { ensureClaudeAgent, ensureEnvironment, interrupt, sessionCost, startSession, tickSession } from "@/lib/pipeline/session";
import { getPipelineSettings } from "@/lib/pipeline/settings";
import { nextStep, STAGE_STATUS } from "@/lib/pipeline/transitions";
import type { RunResult, RunTask } from "@/lib/pipeline/types";
import { openPullRequest } from "@/lib/pull-requests";
import { getAnthropicKey } from "@/lib/user-keys";

const ACTIVE = ["queued", "running"] as const;
const MAX_RUN_MS = 60 * 60_000;

type Run = typeof agentRuns.$inferSelect;

/** Writes what happened to the card, moving it to the bottom of another column if asked. */
async function updateCard(
  workspaceId: number,
  issueId: number,
  changes: { status?: IssueStatus; agentNote?: string | null; assignee?: string; branch?: string },
) {
  await withBoardLock(workspaceId, async (tx) => {
    const where = and(eq(issues.id, issueId), eq(issues.workspaceId, workspaceId));
    const [card] = await tx.select({ status: issues.status }).from(issues).where(where);
    if (!card) return;
    let position: number | undefined;
    if (changes.status && changes.status !== card.status) {
      const [row] = await tx
        .select({ last: max(issues.position) })
        .from(issues)
        .where(and(eq(issues.workspaceId, workspaceId), eq(issues.status, changes.status)));
      position = (row.last ?? -1) + 1;
    }
    await tx
      .update(issues)
      .set({ ...changes, agentNote: changes.agentNote?.slice(0, 2000), position, updatedAt: new Date() })
      .where(where);
  });
}

/** Why an agent can't take work right now, or the agent if it can. */
async function readyAgent(workspaceId: number, key: AgentKey) {
  await ensureAgents(workspaceId);
  const [agent] = await db.select().from(agents).where(and(eq(agents.workspaceId, workspaceId), eq(agents.key, key)));
  const { name } = AGENT_DEFAULTS[key];
  if (!agent.enabled) return { error: `The ${name} agent is paused. Activate it on the AI team page.` };
  const { spentMicros } = await monthlyUsage(agent.id);
  const remainingCents = Math.floor(agent.budgetCents - spentMicros / 10_000);
  if (remainingCents < 1) return { error: `The ${name} agent has reached its monthly budget.` };
  return { agent, remainingCents };
}

/** Queues one agent on one card. Callers must check the user owns the workspace. */
export async function startRun(workspaceId: number, issueId: number, key: AgentKey, task: RunTask): Promise<{ error?: string }> {
  const [workspace] = await db.select().from(workspaces).where(eq(workspaces.id, workspaceId));
  if (!workspace) return { error: "Workspace not found." };
  if (!(await getAnthropicKey(workspace.ownerId))) return { error: "Add your Anthropic API key in Settings first." };
  if (!(await getGitHubConnection(workspace.ownerId))) return { error: "Connect your GitHub account first." };
  const ready = await readyAgent(workspaceId, key);
  if ("error" in ready) return { error: ready.error };

  const [run] = await db
    .insert(agentRuns)
    .values({ workspaceId, issueId, agentKey: key, task, maxTurns: ready.agent.maxTurns ?? DEFAULT_MAX_TURNS[key] })
    // The index allows one active run per card.
    .onConflictDoNothing()
    .returning();
  if (!run) return { error: "An agent is already working on this card." };

  await updateCard(workspaceId, issueId, {
    status: STAGE_STATUS[key],
    assignee: `${AGENT_DEFAULTS[key].name} agent`,
    agentNote: null,
    ...(task.branch && { branch: task.branch }),
  });
  try {
    await inngest.send({ name: "agent/run.requested", data: { runId: run.id } });
  } catch (error) {
    console.error("Could not queue an agent run", error);
    const message = "The background job service could not be reached. Check Inngest is running.";
    await finishRun(run, "failed", { error: message });
    await updateCard(workspaceId, issueId, { agentNote: message });
    return { error: message };
  }
  return {};
}

/** Starts the pipeline: the Analyst always looks at a card first. */
export async function runCard(workspaceId: number, issueId: number) {
  const [card] = await db
    .select()
    .from(issues)
    .where(and(eq(issues.id, issueId), eq(issues.workspaceId, workspaceId), eq(issues.hidden, false)));
  if (!card) return { error: "That card no longer exists. Reload the board." };
  if (card.status === "done") return { error: "That card is already done." };
  return startRun(workspaceId, issueId, "analyst", { branch: card.branch, round: 0 });
}

/** With auto pickup on, starts the top To do card when the workspace is free. */
export async function pickNext(workspaceId: number) {
  if (!(await getPipelineSettings(workspaceId)).autoRun) return;
  const [busy] = await db
    .select({ id: agentRuns.id })
    .from(agentRuns)
    .where(and(eq(agentRuns.workspaceId, workspaceId), inArray(agentRuns.status, [...ACTIVE])))
    .limit(1);
  if (busy) return;
  const [card] = await db
    .select({ id: issues.id })
    .from(issues)
    .where(
      and(
        eq(issues.workspaceId, workspaceId),
        eq(issues.status, "todo"),
        eq(issues.hidden, false),
        // A card with a note already needs a person.
        isNull(issues.agentNote),
        // Stops a conflict and its fix from chasing each other for ever.
        lt(issues.followUpDepth, 2),
      ),
    )
    .orderBy(sql`array_position(array['urgent','high','medium','low'], ${issues.priority})`, asc(issues.position))
    .limit(1);
  if (card) await runCard(workspaceId, card.id);
}

/** Ends a run once and records its spend. False if something else already ended it. */
async function finishRun(
  run: Run,
  status: "succeeded" | "failed" | "stopped",
  values: { result?: RunResult | null; error?: string | null; turns?: number; costMicros?: number },
) {
  return db.transaction(async (tx) => {
    const [done] = await tx
      .update(agentRuns)
      .set({ ...values, status, finishedAt: new Date() })
      .where(and(eq(agentRuns.id, run.id), inArray(agentRuns.status, [...ACTIVE])))
      .returning();
    if (!done) return false;
    if (!done.sessionId) return true;
    const [agent] = await tx.select({ id: agents.id }).from(agents).where(and(eq(agents.workspaceId, done.workspaceId), eq(agents.key, done.agentKey)));
    await tx.insert(agentActivity).values({
      agentId: agent.id,
      type: "run",
      title: `${status === "succeeded" ? "Finished" : "Could not finish"} DC-${done.issueId} in ${done.turns} turns`,
      detail: `Session ${done.sessionId}`,
      costMicros: done.costMicros,
    });
    return true;
  });
}

/** Interrupts a session and reads what it has cost. Best effort: the run ends either way. */
async function endSession(client: ReturnType<typeof claude>, sessionId: string) {
  await interrupt(client, sessionId).catch((error) => console.error("Could not interrupt a session", error));
  return sessionCost(client, sessionId).catch((error) => {
    console.error("Could not read a session's cost", error);
    return 0;
  });
}

async function failRun(run: Run, message: string, values: { turns?: number; costMicros?: number } = {}) {
  if (!(await finishRun(run, "failed", { ...values, error: message }))) return;
  const { name } = AGENT_DEFAULTS[run.agentKey];
  await updateCard(run.workspaceId, run.issueId, { status: "todo", agentNote: `${name}: ${message}` });
  await pickNext(run.workspaceId);
}

async function load(runId: number) {
  const [row] = await db
    .select({ run: agentRuns, workspace: workspaces, card: issues })
    .from(agentRuns)
    .innerJoin(workspaces, eq(workspaces.id, agentRuns.workspaceId))
    .innerJoin(issues, eq(issues.id, agentRuns.issueId))
    .where(eq(agentRuns.id, runId));
  return row ?? null;
}

/** Creates the Claude session for a queued run. */
export async function launchRun(runId: number) {
  // Claim it first, so a repeated delivery cannot start a second session.
  const [claimed] = await db
    .update(agentRuns)
    .set({ status: "running", startedAt: new Date() })
    .where(and(eq(agentRuns.id, runId), eq(agentRuns.status, "queued")))
    .returning();
  if (!claimed) return;
  const row = await load(runId);
  if (!row) return;
  const { run, workspace, card } = row;

  try {
    const apiKey = await getAnthropicKey(workspace.ownerId);
    const connection = await getGitHubConnection(workspace.ownerId);
    if (!apiKey || !connection) throw new ModelError("The Anthropic key or GitHub connection was removed.");
    const ready = await readyAgent(workspace.id, run.agentKey);
    if ("error" in ready) throw new ModelError(ready.error);

    const client = claude(apiKey);
    // The Developer starts from the default branch and makes the task branch itself.
    const checkout = run.agentKey !== "developer" && run.task.branch ? run.task.branch : workspace.repoDefaultBranch;
    // A branch from an earlier attempt may never have been pushed.
    const exists =
      checkout === workspace.repoDefaultBranch ||
      (await compareBranches(connection.accessToken, workspace.repoId, workspace.repoDefaultBranch, checkout));
    const sessionId = await startSession(client, {
      agentId: await ensureClaudeAgent(client, ready.agent),
      environmentId: await ensureEnvironment(client, workspace.ownerId),
      title: `${AGENT_DEFAULTS[run.agentKey].name}: ${card.title}`,
      repoUrl: workspace.repoUrl,
      githubToken: decrypt(connection.accessToken),
      branch: exists ? checkout : workspace.repoDefaultBranch,
      message: kickoffMessage(run.agentKey, card, run.task, workspace.repoDefaultBranch, run.maxTurns),
      budgetCents: ready.remainingCents,
    });
    await db.update(agentRuns).set({ sessionId }).where(eq(agentRuns.id, run.id));
  } catch (error) {
    const known = error instanceof ModelError ? error : asModelError(error);
    console.error("Could not start an agent run", error);
    await failRun(run, known instanceof ModelError ? known.message : "The agent could not be started. Check the server log.");
  }
}

/** Looks at a running session and moves the card on when it finishes. True when there is nothing left to watch. */
export async function pollRun(runId: number) {
  const row = await load(runId);
  if (!row || row.run.status !== "running") return true;
  const { run, workspace } = row;
  const apiKey = await getAnthropicKey(workspace.ownerId);
  if (!apiKey) {
    await failRun(run, "The Anthropic key was removed.");
    return true;
  }
  const expired = Date.now() - run.createdAt.getTime() > MAX_RUN_MS;
  if (!run.sessionId) {
    if (expired) await failRun(run, "The agent never started. Run the card again.");
    return expired;
  }

  const client = claude(apiKey);
  const tick = await tickSession(client, run.sessionId, run.agentKey, run.maxTurns);
  if (!tick.done) {
    await db.update(agentRuns).set({ turns: tick.turns }).where(eq(agentRuns.id, run.id));
    if (!expired) return false;
    const costMicros = await endSession(client, run.sessionId);
    await failRun(run, "The agent ran for over an hour and was stopped.", { turns: tick.turns, costMicros });
    return true;
  }

  await complete(row, tick.result, tick.error, { turns: tick.turns, costMicros: tick.costMicros });
  return true;
}

async function complete(
  { run, workspace, card }: NonNullable<Awaited<ReturnType<typeof load>>>,
  result: RunResult | null,
  error: string | null,
  usage: { turns: number; costMicros: number },
) {
  if (!result) return failRun(run, error ?? "The agent did not finish.", usage);

  const connection = await getGitHubConnection(workspace.ownerId);
  if (!connection) return failRun(run, "The GitHub connection was removed.", usage);

  // Don't take the Developer's word for it: the branch has to hold new commits.
  const branch = run.task.branch;
  const compared = branch ? await compareBranches(connection.accessToken, workspace.repoId, workspace.repoDefaultBranch, branch) : null;
  if (result.kind === "work" && !compared?.aheadBy) {
    return failRun(run, `Nothing was pushed to ${branch}.`, usage);
  }

  if (!(await finishRun(run, "succeeded", { ...usage, result }))) return;
  const next = nextStep(run.agentKey, result, run.task, `devcrew/card-${card.id}`);

  if (next.type === "run") {
    const started = await startRun(workspace.id, card.id, next.agent, next.task);
    if (started.error) await updateCard(workspace.id, card.id, { status: "todo", agentNote: started.error });
    return;
  }
  if (next.type === "done") {
    await updateCard(workspace.id, card.id, { status: "done", agentNote: next.note });
  } else if (next.type === "stop") {
    await updateCard(workspace.id, card.id, { status: "todo", agentNote: next.note });
  } else {
    try {
      if (!branch || !compared?.aheadBy) throw new Error("The branch has no commits.");
      const pull = await openPullRequest(workspace, connection.accessToken, card, {
        branch,
        headSha: compared.headSha,
        title: next.title,
        body: next.body,
      });
      await updateCard(workspace.id, card.id, { agentNote: `Pull request #${pull.number} is ready.` });
      if ((await getPipelineSettings(workspace.id)).autoMerge) {
        await inngest.send({ name: "pr/merge.requested", data: { pullId: pull.id } });
      }
    } catch (error) {
      console.error("Could not open a pull request", error);
      await updateCard(workspace.id, card.id, { agentNote: `The work passed, but opening the pull request for ${branch} failed. Run the card to try again.` });
    }
  }
  await pickNext(workspace.id);
}

/** Stops the agent working on a card. Callers must check the user owns the workspace. */
export async function stopCard(workspaceId: number, issueId: number) {
  const [run] = await db
    .select()
    .from(agentRuns)
    .where(and(eq(agentRuns.workspaceId, workspaceId), eq(agentRuns.issueId, issueId), inArray(agentRuns.status, [...ACTIVE])));
  if (!run) return;
  const [workspace] = await db.select().from(workspaces).where(eq(workspaces.id, workspaceId));
  const apiKey = await getAnthropicKey(workspace.ownerId);
  const costMicros = apiKey && run.sessionId ? await endSession(claude(apiKey), run.sessionId) : 0;
  if (await finishRun(run, "stopped", { error: "Stopped by you.", costMicros })) {
    await updateCard(workspaceId, issueId, { status: "todo", agentNote: "Stopped by you." });
  }
}

/** Rescues runs whose background job was lost, so a card can't stay busy for ever. */
export async function recoverStaleRuns() {
  const stale = await db
    .select({ id: agentRuns.id, status: agentRuns.status })
    .from(agentRuns)
    .where(and(inArray(agentRuns.status, [...ACTIVE]), lt(agentRuns.createdAt, new Date(Date.now() - MAX_RUN_MS - 10 * 60_000))));
  for (const run of stale) {
    if (run.status === "queued") await launchRun(run.id);
    await pollRun(run.id);
  }
}

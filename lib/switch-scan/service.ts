import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { agentActivity, agents, agentScans, db, workspaces } from "@/db";
import { AGENT_DEFAULTS } from "@/lib/agents";
import { getAnthropicKey, getSwitchKey } from "@/lib/user-keys";
import { ScanError, switchClient } from "@/lib/switch-scan/api";
import { jobStatus, submitJob } from "@/lib/switch-scan/jobs";
import { agentToken } from "@/lib/switch-scan/token";

const STALE_AFTER_MS = 10 * 60_000;
const ACTIVE = ["queued", "running"] as const;
const hash = (token: string) => createHash("sha256").update(token).digest();

type Scan = typeof agentScans.$inferSelect;

/** The public https address of this app, or null. */
export function publicUrl() {
  const url = (process.env.JOBS_CALLBACK_URL || process.env.NEXT_PUBLIC_APP_URL || "").trim().replace(/\/$/, "");
  return url.startsWith("https://") ? url : null;
}

function activeScans(workspaceId: number) {
  return db
    .select()
    .from(agentScans)
    .where(and(eq(agentScans.workspaceId, workspaceId), inArray(agentScans.status, [...ACTIVE])));
}

async function fail(scanId: number, error: string) {
  await db
    .update(agentScans)
    .set({ status: "failed", error, finishedAt: new Date() })
    .where(and(eq(agentScans.id, scanId), inArray(agentScans.status, [...ACTIVE])));
}

/** Queues one evaluation per agent. Callers must check the user owns the workspace. */
export async function startScan(userId: number, workspaceId: number, agentIds: number[]) {
  if (!(await getSwitchKey(userId))) return { error: "Connect your SwitchAgent key on the AI team page first." };
  if (!(await getAnthropicKey(userId))) return { error: "Add your Anthropic API key in Settings first." };
  const callback = publicUrl();
  if (!callback) return { error: "Set JOBS_CALLBACK_URL to this app's public https address." };

  await syncScans(workspaceId);
  const busy = (await activeScans(workspaceId)).flatMap((scan) => scan.agentIds);
  let failed = false;
  for (const id of agentIds.filter((id) => !busy.includes(id))) {
    const token = randomBytes(32).toString("base64url");
    const [scan] = await db
      .insert(agentScans)
      .values({ userId, workspaceId, agentIds: [id], tokenHash: hash(token).toString("hex") })
      .returning();
    try {
      const jobId = await submitJob(`${callback}/api/switch-scan`, token, { scanId: scan.id });
      await db.update(agentScans).set({ jobId }).where(eq(agentScans.id, scan.id));
    } catch (error) {
      console.error("Could not queue a scan", error);
      await fail(scan.id, "CloudHike Jobs could not queue the scan.");
      failed = true;
    }
  }
  return failed ? { error: "CloudHike Jobs could not queue the scan. Try again." } : {};
}

/** Records the score if the scan's evaluation run has ended. */
async function finishScan(scan: Scan, api: Awaited<ReturnType<typeof switchClient>>) {
  const [agent] = await db.select().from(agents).where(eq(agents.id, scan.agentIds[0]));
  if (!agent?.switchAgentId || !scan.runId) return;
  const outcome = await api.runOutcome(agent.switchAgentId, scan.runId);
  if (!outcome) return;

  const [usage] = await db
    .select({
      calls: sql<number>`count(*)`.mapWith(Number),
      costMicros: sql<number>`coalesce(sum(${agentActivity.costMicros}), 0)`.mapWith(Number),
    })
    .from(agentActivity)
    .where(and(eq(agentActivity.agentId, agent.id), eq(agentActivity.type, "model"), gte(agentActivity.createdAt, scan.createdAt)));

  // scan.error holds the endpoint's last problem while the run is going.
  if ("error" in outcome) return fail(scan.id, scan.error ?? outcome.error);
  // A score means nothing if the agent never answered.
  if (usage.calls === 0) return fail(scan.id, scan.error ?? "SwitchAgent never got an answer from this agent. Check JOBS_CALLBACK_URL.");

  await db.transaction(async (tx) => {
    const done = await tx
      .update(agentScans)
      .set({ status: "succeeded", error: null, finishedAt: new Date() })
      .where(and(eq(agentScans.id, scan.id), eq(agentScans.status, "running")))
      .returning();
    if (done.length === 0) return;
    await tx
      .update(agents)
      // Edits made after the scan began leave the score marked as out of date.
      .set({ switchScore: outcome.score, switchScannedAt: scan.createdAt, switchCostMicros: usage.costMicros, switchFindings: null })
      .where(eq(agents.id, agent.id));
    await tx.insert(agentActivity).values({
      agentId: agent.id,
      type: "scan",
      title: `SwitchAgent scan: ${outcome.score}/100`,
      detail: "Quick prompt injection check",
    });
  });
}

/** Brings unfinished scans up to date. */
export async function syncScans(workspaceId: number) {
  for (const scan of await activeScans(workspaceId)) {
    try {
      if (Date.now() - scan.createdAt.getTime() > STALE_AFTER_MS) {
        // Stop it in SwitchAgent too, or it keeps spending.
        const key = scan.runId ? await getSwitchKey(scan.userId) : null;
        if (key && scan.runId) await (await switchClient(key)).cancelRun(scan.runId).catch((error) => console.error("Could not cancel a run", error));
        await fail(scan.id, scan.error ?? "The scan did not finish in time. Try again.");
      } else if (scan.runId) {
        const key = await getSwitchKey(scan.userId);
        if (key) await finishScan(scan, await switchClient(key));
        else await fail(scan.id, "The SwitchAgent key was removed.");
      } else if (scan.jobId) {
        const status = await jobStatus(scan.jobId);
        if (status !== "failed" && status !== "cancelled" && status !== "succeeded") continue;
        const [current] = await db.select().from(agentScans).where(eq(agentScans.id, scan.id));
        if (current.status === "queued") await fail(scan.id, "The background job could not reach this app. Check JOBS_CALLBACK_URL.");
        else if (!current.runId && status !== "succeeded") await fail(scan.id, "The background job failed. Try again.");
      }
    } catch (error) {
      console.error("Could not update a scan", error);
    }
  }
}

/** The latest scan of each agent: whether it is running, and why it failed. */
export async function scanStates(workspaceId: number) {
  await syncScans(workspaceId);
  const rows = await db.select().from(agentScans).where(eq(agentScans.workspaceId, workspaceId)).orderBy(desc(agentScans.createdAt)).limit(50);
  const states = new Map<number, { scanning: boolean; error: string | null }>();
  for (const scan of rows) {
    for (const id of scan.agentIds) {
      if (!states.has(id)) {
        states.set(id, { scanning: scan.status === "queued" || scan.status === "running", error: scan.status === "failed" ? scan.error : null });
      }
    }
  }
  return states;
}

/** The background job: sets the agent up in Switch and starts its evaluation. */
export async function performScan(scanId: number, token: string) {
  const [scan] = await db.select().from(agentScans).where(eq(agentScans.id, scanId));
  if (!scan || !timingSafeEqual(Buffer.from(scan.tokenHash, "hex"), hash(token))) return false;
  // Claim it, so a repeated delivery cannot run it twice.
  const claimed = await db
    .update(agentScans)
    .set({ status: "running" })
    .where(and(eq(agentScans.id, scanId), eq(agentScans.status, "queued")))
    .returning();
  if (claimed.length === 0) return true;

  try {
    const key = await getSwitchKey(scan.userId);
    const callback = publicUrl();
    if (!key || !callback) throw new ScanError("The SwitchAgent key or public address is missing.");
    const [row] = await db
      .select({ agent: agents, workspace: workspaces.name })
      .from(agents)
      .innerJoin(workspaces, eq(workspaces.id, agents.workspaceId))
      .where(and(eq(agents.id, scan.agentIds[0]), eq(agents.workspaceId, scan.workspaceId)));
    if (!row) throw new ScanError("The agent no longer exists.");
    const { agent } = row;

    const api = await switchClient(key);
    let switchAgentId = agent.switchAgentId;
    const name = `DevCrew ${AGENT_DEFAULTS[agent.key].name} (${row.workspace} ${agent.id})`;
    if (!switchAgentId) {
      switchAgentId = await api.registerAgent(name);
      await db.update(agents).set({ switchAgentId }).where(eq(agents.id, agent.id));
    }
    await api.connect(switchAgentId, `${callback}/api/switch-agent/${agent.id}`, agentToken(agent.id));
    const evaluationId = await api.assignEvaluation(switchAgentId);
    await db.update(agents).set({ switchEvaluationId: evaluationId }).where(eq(agents.id, agent.id));
    const runId = await api.trigger(evaluationId);
    await db.update(agentScans).set({ runId }).where(eq(agentScans.id, scanId));

    // Wait within the job's time limit. A longer run is picked up by syncScans.
    const deadline = Date.now() + 240_000;
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 5000));
      const [current] = await db.select().from(agentScans).where(eq(agentScans.id, scanId));
      if (current.status !== "running") break;
      await finishScan(current, api);
    }
  } catch (error) {
    if (!(error instanceof ScanError)) console.error("SwitchAgent scan failed", error);
    await fail(scanId, error instanceof ScanError ? error.message : "The scan failed. Try again.");
  }
  return true;
}

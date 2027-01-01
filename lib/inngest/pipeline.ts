import { and, eq } from "drizzle-orm";
import { db, pullRequests, workspaces, workspaceSettings } from "@/db";
import { getGitHubConnection } from "@/lib/github";
import { syncGitHubIssues } from "@/lib/issue-sync";
import { launchRun, pickNext, pollRun, recoverStaleRuns } from "@/lib/pipeline/engine";
import { attemptMerge } from "@/lib/pull-requests";
import { inngest } from "./client";

/** Starts one agent session and watches it. Each look is a separate short step. */
export const runAgent = inngest.createFunction(
  { id: "run-agent", name: "Run an agent on a card", retries: 3 },
  [{ event: "agent/run.requested" }, { event: "agent/run.poll" }],
  async ({ event, step }) => {
    const runId = Number(event.data.runId);
    await step.run("launch", () => launchRun(runId));
    for (let i = 0; i < 150; i++) {
      await step.sleep(`wait-${i}`, "5s");
      if (await step.run(`poll-${i}`, () => pollRun(runId))) return { runId };
    }
    // Carry on in a new function run, so the step history stays small.
    await step.sendEvent("continue", { name: "agent/run.poll", data: { runId } });
    return { runId };
  },
);

/** Auto merge: waits for GitHub's conflict check and CI, then merges. */
export const autoMerge = inngest.createFunction(
  { id: "auto-merge", name: "Merge a tested pull request", retries: 3 },
  { event: "pr/merge.requested" },
  async ({ event, step }) => {
    const pullId = Number(event.data.pullId);
    for (let i = 0; i < 60; i++) {
      // The first wait gives CI time to register its checks.
      await step.sleep(`wait-${i}`, i === 0 ? "90s" : "60s");
      const outcome = await step.run(`merge-${i}`, () => attemptMerge(pullId, { auto: true }));
      if (outcome.status === "waiting") continue;
      if (outcome.status === "blocked" && outcome.followUp) {
        await step.run("pick-next", async () => {
          const workspaceId = await workspaceOfPull(pullId);
          if (workspaceId) await pickNext(workspaceId);
        });
      }
      return outcome;
    }
    return { status: "gave up waiting" };
  },
);

async function workspaceOfPull(pullId: number) {
  const [row] = await db.select({ id: pullRequests.workspaceId }).from(pullRequests).where(eq(pullRequests.id, pullId));
  return row?.id;
}

/** With auto pickup on, brings in new GitHub issues and starts the next card. */
export const autoPickup = inngest.createFunction(
  { id: "auto-pickup", name: "Pick up new cards" },
  { cron: "*/5 * * * *" },
  async ({ step }) => {
    await step.run("recover", () => recoverStaleRuns());
    const ids = await step.run("workspaces", async () => {
      const rows = await db
        .select({ id: workspaces.id })
        .from(workspaces)
        .innerJoin(workspaceSettings, and(eq(workspaceSettings.workspaceId, workspaces.id), eq(workspaceSettings.autoRun, true)));
      return rows.map((row) => row.id);
    });
    for (const id of ids) {
      await step.run(`pick-${id}`, async () => {
        const [workspace] = await db.select().from(workspaces).where(eq(workspaces.id, id));
        const connection = workspace && (await getGitHubConnection(workspace.ownerId));
        if (!connection) return;
        await syncGitHubIssues(workspace, connection.accessToken).catch((error) => console.error("Auto sync failed", error));
        await pickNext(id);
      });
    }
  },
);

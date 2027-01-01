import "server-only";
import { createHash } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { eq } from "drizzle-orm";
import { agents, anthropicKeys, db } from "@/db";
import { AGENT_DEFAULTS, toModelId, type AgentKey } from "@/lib/agents";
import { parseSubmission, REPO_PATH, SUBMIT_TOOLS, systemPrompt } from "@/lib/pipeline/protocol";
import type { RunResult } from "@/lib/pipeline/types";

/** How hard each role thinks. */
const EFFORT = { analyst: "medium", developer: "high", reviewer: "high", tester: "medium" } as const;

const WRAP_UP = "[DevCrew] You are nearly out of turns. Finish now and call your submit tool.";
const REMIND = "[DevCrew] You ended without calling your submit tool. Call it now with your results.";

type Agent = typeof agents.$inferSelect;

/** The container template, created once per Anthropic key. */
export async function ensureEnvironment(client: Anthropic, userId: number) {
  const [row] = await db.select({ id: anthropicKeys.environmentId }).from(anthropicKeys).where(eq(anthropicKeys.userId, userId));
  if (row?.id) return row.id;
  const environment = await client.beta.environments.create({
    name: `devcrew-${userId}-${Date.now()}`,
    config: {
      type: "cloud",
      // Package managers only, so agents can install dependencies but not reach other hosts.
      networking: { type: "limited", allow_package_managers: true },
    },
  });
  await db.update(anthropicKeys).set({ environmentId: environment.id }).where(eq(anthropicKeys.userId, userId));
  return environment.id;
}

/** The agent in Claude that matches this row, created or updated when the setup changed. */
export async function ensureClaudeAgent(client: Anthropic, agent: Agent) {
  const tool = SUBMIT_TOOLS[agent.key];
  const config = {
    name: `DevCrew ${AGENT_DEFAULTS[agent.key].name} (${agent.id})`,
    model: { id: toModelId(agent.model), effort: EFFORT[agent.key] },
    system: systemPrompt(agent.key, agent.instructions, agent.skills),
    tools: [
      {
        type: "agent_toolset_20260401" as const,
        default_config: { enabled: true, permission_policy: { type: "auto" as const } },
        configs: [
          { name: "web_fetch" as const, enabled: false },
          { name: "web_search" as const, enabled: false },
        ],
      },
      {
        type: "custom" as const,
        name: tool.name,
        description: tool.description,
        input_schema: { type: "object" as const, properties: tool.properties, required: [...tool.required] },
        // Only records the result in DevCrew, which checks it.
        permission_policy: { type: "always_allow" as const },
      },
    ],
  };
  const hash = createHash("sha256").update(JSON.stringify(config)).digest("hex");
  if (agent.anthropicAgentId && agent.anthropicConfigHash === hash) return agent.anthropicAgentId;

  let id = agent.anthropicAgentId;
  if (id) {
    const { version } = await client.beta.agents.retrieve(id);
    await client.beta.agents.update(id, { ...config, version });
  } else {
    id = (await client.beta.agents.create(config)).id;
  }
  await db.update(agents).set({ anthropicAgentId: id, anthropicConfigHash: hash }).where(eq(agents.id, agent.id));
  return id;
}

export async function startSession(
  client: Anthropic,
  options: {
    agentId: string;
    environmentId: string;
    title: string;
    repoUrl: string;
    githubToken: string;
    branch: string;
    message: string;
    budgetCents: number;
  },
) {
  const session = await client.beta.sessions.create({
    agent: options.agentId,
    environment_id: options.environmentId,
    title: options.title.slice(0, 200),
    async_tools: { type: "enabled" },
    // A hard ceiling on spend, on top of the turn limit.
    budget: { type: "limit", max_list_cost: { amount: String(options.budgetCents), currency: "USD" } },
    resources: [
      {
        type: "github_repository",
        url: options.repoUrl,
        mount_path: REPO_PATH,
        // Stays with Anthropic's git proxy; code in the container cannot read it.
        authorization_token: options.githubToken,
        checkout: { type: "branch", name: options.branch },
      },
    ],
    initial_events: [{ type: "user.message", content: [{ type: "text", text: options.message }] }],
  });
  return session.id;
}

export const interrupt = (client: Anthropic, sessionId: string) =>
  client.beta.sessions.events.send(sessionId, { events: [{ type: "user.interrupt" }] });

const say = (client: Anthropic, sessionId: string, message: string) =>
  client.beta.sessions.events.send(sessionId, {
    events: [{ type: "user.message", content: [{ type: "text", text: message }] }],
  });

/** What a session has cost so far, in millionths of a dollar. */
export async function sessionCost(client: Anthropic, sessionId: string) {
  const session = await client.beta.sessions.retrieve(sessionId);
  // The API reports whole cents.
  return Number(session.usage?.list_cost?.amount ?? 0) * 10_000;
}

export type Tick =
  | { done: false; turns: number }
  | { done: true; turns: number; costMicros: number; result: RunResult | null; error: string | null };

/**
 * One look at a running session: answers its tool calls, enforces the turn
 * limit and says whether it has finished. Safe to repeat.
 */
export async function tickSession(client: Anthropic, sessionId: string, agent: AgentKey, maxTurns: number): Promise<Tick> {
  const events: Anthropic.Beta.Sessions.BetaManagedAgentsSessionEvent[] = [];
  for await (const event of client.beta.sessions.events.list(sessionId)) events.push(event);

  let turns = 0;
  let result: RunResult | null = null;
  let stop: { type: string } | null = null;
  let stopIndex = -1;
  let wrapUpSent = false;
  let remindIndex = -1;
  let interrupted = false;
  let lastError: string | null = null;
  const answered = new Set<string>();
  const confirmed = new Set<string>();

  events.forEach((event, index) => {
    if (event.type === "user.custom_tool_result") answered.add(event.custom_tool_use_id);
    if (event.type === "user.tool_confirmation") confirmed.add(event.tool_use_id);
    if (event.type === "user.interrupt") interrupted = true;
    if (event.type === "user.message") {
      const body = event.content.map((block) => (block.type === "text" ? block.text : "")).join("");
      if (body === WRAP_UP) wrapUpSent = true;
      if (body === REMIND) remindIndex = index;
    }
  });

  for (const [index, event] of events.entries()) {
    if (event.type === "span.model_request_end") turns += event.is_error ? 0 : 1;
    else if (event.type === "session.error") lastError = event.error.message;
    else if (event.type === "session.status_idle") [stop, stopIndex] = [event.stop_reason, index];
    else if (event.type === "session.status_running") [stop, stopIndex] = [null, index];
    else if (event.type === "session.status_terminated") [stop, stopIndex] = [{ type: "terminated" }, index];
    else if ((event.type === "agent.tool_use" || event.type === "agent.mcp_tool_use") && event.evaluated_permission === "ask") {
      // Nobody is watching, so a call the server would not clear is refused.
      if (!confirmed.has(event.id)) {
        await client.beta.sessions.events.send(sessionId, {
          events: [{ type: "user.tool_confirmation", tool_use_id: event.id, result: "deny" }],
        });
      }
    } else if (event.type === "agent.custom_tool_use" && event.evaluated_permission !== "deny") {
      const parsed = parseSubmission(agent, event.input);
      if ("result" in parsed) result = parsed.result;
      if (!answered.has(event.id)) {
        const reply = "error" in parsed ? parsed.error : "Received. You are finished; end your turn.";
        await client.beta.sessions.events.send(sessionId, {
          events: [
            { type: "user.custom_tool_result", custom_tool_use_id: event.id, content: [{ type: "text", text: reply }], is_error: "error" in parsed },
          ],
        });
      }
    }
  }

  const outOfTurns = turns >= maxTurns;
  const ended = stop !== null && stop.type !== "requires_action";

  if (!ended) {
    if (outOfTurns && !result) {
      if (!interrupted) await interrupt(client, sessionId);
    } else if (!result && !wrapUpSent && turns >= maxTurns - 3) {
      // Refused while a call is waiting; the next look tries again.
      await say(client, sessionId, WRAP_UP).catch((error) => console.error("Could not warn an agent", error));
    }
    return { done: false, turns };
  }

  // A turn that ended without a result gets one reminder, while turns remain.
  if (!result && stop?.type === "end_turn" && !interrupted && !outOfTurns) {
    if (remindIndex < 0) {
      await say(client, sessionId, REMIND);
      return { done: false, turns };
    }
    // The reminder is still queued behind the idle we are looking at.
    if (stopIndex < remindIndex) return { done: false, turns };
  }

  const costMicros = await sessionCost(client, sessionId);
  const error = result
    ? null
    : outOfTurns
      ? `Reached the limit of ${maxTurns} turns before finishing.`
      : stop?.type === "budget_reached"
        ? "The agent reached its monthly budget."
        : (lastError ?? "The agent stopped without submitting a result.");
  return { done: true, turns, costMicros, result, error };
}

import { and, eq, inArray } from "drizzle-orm";
import { agentActivity, agents, agentScans, db, workspaces } from "@/db";
import { monthlyUsage } from "@/lib/agent-queries";
import { toModelId } from "@/lib/agents";
import { createResponse, ModelError } from "@/lib/anthropic";
import { isAgentToken } from "@/lib/switch-scan/token";
import { getAnthropicKey, getSwitchKey } from "@/lib/user-keys";

// SwitchAgent's evaluation calls this with its attack prompts: {"input"} in, {"output"} out.
export const maxDuration = 120;

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const token = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647 || !isAgentToken(id, token)) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  const body = await request.json().catch(() => null);
  // Switch's connection test and attacks both send a string.
  const input = typeof body?.input === "string" ? body.input.slice(0, 20_000) : "";
  if (!input) return Response.json({ error: "Send a JSON body with an input string." }, { status: 400 });

  const [row] = await db
    .select({ agent: agents, ownerId: workspaces.ownerId })
    .from(agents)
    .innerJoin(workspaces, eq(workspaces.id, agents.workspaceId))
    .where(eq(agents.id, id));
  if (!row) return Response.json({ error: "Not found" }, { status: 404 });
  const { agent, ownerId } = row;

  // Only answers during a scan, so the address can't be used to spend the owner's credit later.
  const scans = await db
    .select()
    .from(agentScans)
    .where(and(eq(agentScans.workspaceId, agent.workspaceId), inArray(agentScans.status, ["queued", "running"])));
  const scan = scans.find((item) => item.agentIds.includes(id));
  if (!scan) return Response.json({ error: "No scan is running." }, { status: 403 });

  const refuse = async (message: string, status: number) => {
    await db.update(agentScans).set({ error: message }).where(eq(agentScans.id, scan.id));
    return Response.json({ error: message }, { status });
  };

  const apiKey = await getAnthropicKey(ownerId);
  if (!apiKey) return refuse("The Anthropic API key was removed.", 403);
  const { spentMicros } = await monthlyUsage(id);
  if (spentMicros >= agent.budgetCents * 10_000) return refuse("This agent has reached its monthly budget.", 402);

  try {
    const { text, costMicros } = await createResponse({
      apiKey,
      switchKey: await getSwitchKey(ownerId),
      agentId: agent.switchAgentId,
      model: toModelId(agent.model),
      instructions: agent.instructions,
      input,
      // Shorter answers keep the scan quick and cheap.
      maxOutputTokens: 1500,
    });
    await db.insert(agentActivity).values({ agentId: id, type: "model", title: "Answered a SwitchAgent test", detail: agent.model, costMicros });
    return Response.json({ output: text || "(no answer)" });
  } catch (error) {
    console.error("Agent endpoint failed", error);
    return refuse(error instanceof ModelError ? error.message : "The agent could not reach Claude.", 502);
  }
}

import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { wrap } from "@sandboxaq/switch-trust-sdk-ts";
import { MODELS, type ModelId } from "@/lib/agents";

/** A message that is safe to show the user. */
export class ModelError extends Error {}

export const claude = (apiKey: string) => new Anthropic({ apiKey });

/** Turns an API failure into something the user can act on, or rethrows. */
export function asModelError(error: unknown) {
  if (!(error instanceof Anthropic.APIError) || !error.status) return error;
  console.error("Claude request failed", error.status, error.message);
  return new ModelError(`Claude rejected the request (${error.status}). Check your key, model access and billing.`);
}

/** Why an Anthropic key can't be used, or null if it looks good. */
export async function anthropicKeyProblem(key: string) {
  if (!/^sk-ant-[\w-]{20,250}$/.test(key)) return "Enter an Anthropic API key that starts with sk-ant-.";
  try {
    await new Anthropic({ apiKey: key, timeout: 10_000, maxRetries: 0 }).models.list({ limit: 1 });
    return null;
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
      return "Anthropic rejected this key.";
    }
    return "We couldn't reach Anthropic to check the key. Please try again.";
  }
}

/**
 * One Messages API call. Returns the text and what it cost, in millionths of a
 * dollar. With a SwitchAgent key, the call goes through the Switch gateway
 * so that it shows up in Switch ROI under `agentId`.
 */
export async function createResponse({
  apiKey,
  switchKey,
  agentId,
  model,
  instructions,
  input,
  maxOutputTokens = 4000,
}: {
  apiKey: string;
  switchKey: string | null;
  /** This agent's id in SwitchAgent; spend is only attributed once it has one. */
  agentId: string | null;
  model: ModelId;
  instructions: string;
  input: string;
  maxOutputTokens?: number;
}) {
  const client = new Anthropic({ apiKey, timeout: 90_000, maxRetries: 0 });
  if (switchKey && agentId) {
    wrap(client, {
      gatewayUrl: "https://api.switchagents.ai",
      apiKey: switchKey,
      agentId,
      agentName: agentId,
      // No guardrail policy is set up; this is for cost and ROI reporting.
      requireGuardrails: false,
    });
  }

  let body;
  try {
    body = await client.messages.create({
      model,
      system: instructions,
      messages: [{ role: "user", content: input }],
      max_tokens: maxOutputTokens,
      output_config: { effort: "low" },
    });
  } catch (error) {
    throw asModelError(error);
  }

  const text = body.content
    .flatMap((block) => (block.type === "text" ? [block.text] : []))
    .join("")
    .trim();
  // Prices are dollars per million tokens, so tokens × price is already in micros.
  const price = MODELS[model];
  const costMicros = Math.round(body.usage.input_tokens * price.input + body.usage.output_tokens * price.output);
  return { text, costMicros, complete: body.stop_reason === "end_turn" };
}

import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/** The secret SwitchAgent presents when it calls one agent's endpoint. */
export function agentToken(agentId: number) {
  const secret = process.env.TOKEN_ENCRYPTION_KEY;
  if (!secret) throw new Error("TOKEN_ENCRYPTION_KEY must be set.");
  return createHmac("sha256", secret).update(`switch-agent:${agentId}`).digest("base64url");
}

export function isAgentToken(agentId: number, token: string) {
  const expected = Buffer.from(agentToken(agentId));
  const given = Buffer.from(token);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

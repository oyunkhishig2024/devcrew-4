import "server-only";
import { eq, inArray } from "drizzle-orm";
import { agents, anthropicKeys, db, switchKeys, workspaces } from "@/db";
import { decrypt, encrypt } from "@/lib/crypto";

export async function getAnthropicKey(userId: number) {
  const [row] = await db.select().from(anthropicKeys).where(eq(anthropicKeys.userId, userId));
  return row ? decrypt(row.encryptedKey) : null;
}

/** What the browser may know about the stored key. */
export async function getAnthropicKeyHint(userId: number) {
  const [row] = await db.select({ lastFour: anthropicKeys.lastFour }).from(anthropicKeys).where(eq(anthropicKeys.userId, userId));
  return row?.lastFour ?? null;
}

export async function saveAnthropicKey(userId: number, key: string) {
  // Environments and agents belong to one Claude account, so a new key starts afresh.
  if ((await getAnthropicKey(userId)) !== key) await forgetClaudeAgents(userId);
  const values = { encryptedKey: encrypt(key), lastFour: key.slice(-4), environmentId: null, updatedAt: new Date() };
  await db.insert(anthropicKeys).values({ userId, ...values }).onConflictDoUpdate({ target: anthropicKeys.userId, set: values });
}

export async function deleteAnthropicKey(userId: number) {
  await forgetClaudeAgents(userId);
  await db.delete(anthropicKeys).where(eq(anthropicKeys.userId, userId));
}

async function forgetClaudeAgents(userId: number) {
  const owned = await db.select({ id: workspaces.id }).from(workspaces).where(eq(workspaces.ownerId, userId));
  if (!owned.length) return;
  await db
    .update(agents)
    .set({ anthropicAgentId: null, anthropicConfigHash: null })
    .where(inArray(agents.workspaceId, owned.map((row) => row.id)));
}

export async function getSwitchKey(userId: number) {
  const [row] = await db.select().from(switchKeys).where(eq(switchKeys.userId, userId));
  return row ? decrypt(row.encryptedKey) : null;
}

export async function getSwitchKeyHint(userId: number) {
  const [row] = await db.select({ lastFour: switchKeys.lastFour }).from(switchKeys).where(eq(switchKeys.userId, userId));
  return row?.lastFour ?? null;
}

export async function saveSwitchKey(userId: number, key: string) {
  const values = { encryptedKey: encrypt(key), lastFour: key.slice(-4), updatedAt: new Date() };
  await db.insert(switchKeys).values({ userId, ...values }).onConflictDoUpdate({ target: switchKeys.userId, set: values });
}

export async function deleteSwitchKey(userId: number) {
  await db.delete(switchKeys).where(eq(switchKeys.userId, userId));
}

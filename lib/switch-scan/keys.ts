import "server-only";
import { eq } from "drizzle-orm";
import { agents, db } from "@/db";
import { ensureAgents } from "@/lib/agent-queries";
import { startScan } from "@/lib/switch-scan/service";

/** One scan of all the workspace's agents. Callers must check the user owns the workspace. */
export async function scanAllAgents(userId: number, workspaceId: number) {
  await ensureAgents(workspaceId);
  const rows = await db.select({ id: agents.id }).from(agents).where(eq(agents.workspaceId, workspaceId));
  return startScan(userId, workspaceId, rows.map((row) => row.id));
}

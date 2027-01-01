import "server-only";
import { eq } from "drizzle-orm";
import { db, workspaceSettings } from "@/db";

export async function getPipelineSettings(workspaceId: number) {
  const [row] = await db.select().from(workspaceSettings).where(eq(workspaceSettings.workspaceId, workspaceId));
  return { autoRun: row?.autoRun ?? false, autoMerge: row?.autoMerge ?? false };
}

export async function savePipelineSettings(workspaceId: number, settings: { autoRun: boolean; autoMerge: boolean }) {
  const values = { ...settings, updatedAt: new Date() };
  await db
    .insert(workspaceSettings)
    .values({ workspaceId, ...values })
    .onConflictDoUpdate({ target: workspaceSettings.workspaceId, set: values });
}

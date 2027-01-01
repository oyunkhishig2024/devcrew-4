import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { db, workspaces } from "@/db";

export function listWorkspaces(ownerId: number) {
  return db
    .select()
    .from(workspaces)
    .where(eq(workspaces.ownerId, ownerId))
    .orderBy(desc(workspaces.createdAt));
}

/** A workspace only if this user owns it. */
export async function getWorkspace(ownerId: number, id: number) {
  if (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647) return null;
  const [workspace] = await db
    .select()
    .from(workspaces)
    .where(and(eq(workspaces.id, id), eq(workspaces.ownerId, ownerId)));
  return workspace ?? null;
}

/** The workspace named in `?workspace=`, else the newest: the same choice the sidebar makes. */
export async function currentWorkspace(ownerId: number, requested: string | undefined) {
  const rows = await listWorkspaces(ownerId);
  return rows.find((row) => row.id === Number(requested)) ?? rows[0] ?? null;
}

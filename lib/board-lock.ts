import "server-only";
import { eq } from "drizzle-orm";
import { db, workspaces } from "@/db";

export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Runs one change at a time per workspace, so card positions stay consistent. */
export function withBoardLock<T>(workspaceId: number, change: (tx: Transaction) => Promise<T>) {
  return db.transaction(async (tx) => {
    await tx.select({ id: workspaces.id }).from(workspaces).where(eq(workspaces.id, workspaceId)).for("update");
    return change(tx);
  });
}

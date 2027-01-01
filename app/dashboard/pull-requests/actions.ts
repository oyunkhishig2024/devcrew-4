"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, pullRequests } from "@/db";
import { GitHubError } from "@/lib/github";
import { pickNext } from "@/lib/pipeline/engine";
import { attemptMerge } from "@/lib/pull-requests";
import { requireLocalUser } from "@/lib/session";
import { getWorkspace } from "@/lib/workspaces";

export type MergeState = { error?: string };

export async function mergePullRequestAction(workspaceId: number, pullId: number): Promise<MergeState> {
  const user = await requireLocalUser();
  if (!(await getWorkspace(user.id, workspaceId)) || !Number.isSafeInteger(pullId) || pullId <= 0 || pullId > 2147483647) {
    return { error: "Pull request not found. Reload the page." };
  }
  const [owned] = await db
    .select({ id: pullRequests.id })
    .from(pullRequests)
    .where(and(eq(pullRequests.id, pullId), eq(pullRequests.workspaceId, workspaceId)));
  if (!owned) return { error: "Pull request not found. Reload the page." };

  try {
    const outcome = await attemptMerge(pullId, { auto: false });
    if (outcome.status === "blocked" && outcome.followUp) await pickNext(workspaceId);
    revalidatePath("/dashboard/pull-requests");
    revalidatePath("/dashboard/board");
    return outcome.status === "merged" ? {} : { error: outcome.message };
  } catch (error) {
    if (!(error instanceof GitHubError)) console.error("Could not merge", error);
    return { error: "We couldn't reach GitHub to merge. Please try again." };
  }
}

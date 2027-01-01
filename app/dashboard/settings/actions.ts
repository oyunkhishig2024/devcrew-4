"use server";

import { revalidatePath } from "next/cache";
import { anthropicKeyProblem } from "@/lib/anthropic";
import { pickNext } from "@/lib/pipeline/engine";
import { savePipelineSettings } from "@/lib/pipeline/settings";
import { requireLocalUser } from "@/lib/session";
import { scanAllAgents } from "@/lib/switch-scan/keys";
import { deleteAnthropicKey, getSwitchKey, saveAnthropicKey } from "@/lib/user-keys";
import { getWorkspace } from "@/lib/workspaces";

export type KeyActionState = { error?: string; message?: string };

/** Stores the user's Anthropic key, then scans the agents if SwitchAgent is connected. */
export async function saveAnthropicKeyAction(workspaceId: number, value: string): Promise<KeyActionState> {
  const user = await requireLocalUser();
  if (!(await getWorkspace(user.id, workspaceId))) return { error: "Workspace not found. Reload the page." };
  const key = String(value ?? "").trim();
  const problem = await anthropicKeyProblem(key);
  if (problem) return { error: problem };

  await saveAnthropicKey(user.id, key);
  revalidatePath("/dashboard/settings");
  revalidatePath("/dashboard/ai-team");
  if (!(await getSwitchKey(user.id))) return { message: "Key saved. Your agents can now run cards." };
  const scan = await scanAllAgents(user.id, workspaceId);
  if (scan.error) return { error: `Key saved, but the scan did not start. ${scan.error}` };
  return { message: "Key saved. The SwitchAgent scan of your agents is running; see AI team." };
}

export async function removeAnthropicKeyAction(): Promise<KeyActionState> {
  const user = await requireLocalUser();
  await deleteAnthropicKey(user.id);
  revalidatePath("/dashboard/settings");
  return { message: "Key removed." };
}

export async function saveAutomationAction(workspaceId: number, autoRun: boolean, autoMerge: boolean): Promise<KeyActionState> {
  const user = await requireLocalUser();
  if (!(await getWorkspace(user.id, workspaceId))) return { error: "Workspace not found. Reload the page." };
  await savePipelineSettings(workspaceId, { autoRun: autoRun === true, autoMerge: autoMerge === true });
  await pickNext(workspaceId);
  revalidatePath("/dashboard/settings");
  return {};
}

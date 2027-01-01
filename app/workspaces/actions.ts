"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, workspaces } from "@/db";
import { GitHubError, disconnectGitHub, getGitHubConnection, getRepo } from "@/lib/github";
import { requireLocalUser } from "@/lib/session";
import { deleteObject, putObject } from "@/lib/storage";
import { MAX_ICON_BYTES, MAX_NAME_LENGTH, isPresetIcon } from "@/lib/workspace-icons";

export type WorkspaceFormState = { error?: string };

/** Identifies an image by its bytes, not by the name or type the browser sent. */
function detectImage(bytes: Buffer) {
  if (bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) {
    return { type: "image/png", extension: "png" };
  }
  if (bytes.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex"))) {
    return { type: "image/jpeg", extension: "jpg" };
  }
  if (bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WEBP") {
    return { type: "image/webp", extension: "webp" };
  }
  const head = bytes.toString("utf8", 0, 1024).replace(/^\uFEFF/, "").trimStart();
  if (head.startsWith("<") && head.includes("<svg")) {
    return { type: "image/svg+xml", extension: "svg" };
  }
  return null;
}

export async function createWorkspaceAction(
  _: WorkspaceFormState,
  formData: FormData,
): Promise<WorkspaceFormState> {
  const user = await requireLocalUser();
  const name = String(formData.get("name") ?? "").trim();
  const icon = String(formData.get("icon") ?? "");
  const repoId = String(formData.get("repoId") ?? "");
  const file = formData.get("iconFile");

  if (!name || name.length > MAX_NAME_LENGTH) {
    return { error: `Enter a workspace name of up to ${MAX_NAME_LENGTH} characters.` };
  }
  if (!isPresetIcon(icon)) return { error: "Choose an icon." };

  const connection = await getGitHubConnection(user.id);
  if (!connection) return { error: "Connect your GitHub account first." };
  if (!/^\d+$/.test(repoId)) return { error: "Select a repository." };

  // Look the repository up with the user's token; don't trust details from the browser.
  let repo;
  try {
    repo = await getRepo(connection.accessToken, repoId);
  } catch (error) {
    if (error instanceof GitHubError && error.status === 401) {
      return { error: "Your GitHub connection expired. Disconnect it and connect again." };
    }
    console.error("Failed to read repository", error);
    return { error: "We couldn't read that repository from GitHub. Please try again." };
  }
  if (!repo.canPush) return { error: "You need write access to that repository." };

  let iconKey: string | null = null;
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_ICON_BYTES) return { error: "The icon must be 512 KB or smaller." };
    const bytes = Buffer.from(await file.arrayBuffer());
    const image = detectImage(bytes);
    if (!image) return { error: "Upload an SVG, PNG, JPG or WebP image." };

    iconKey = `workspace-icons/${user.id}/${randomUUID()}.${image.extension}`;
    try {
      await putObject(iconKey, bytes, image.type);
    } catch (error) {
      console.error("Failed to upload icon", error);
      return { error: "We couldn't upload your icon. Try again, or pick a built-in one." };
    }
  }

  let id: number;
  try {
    const [created] = await db
      .insert(workspaces)
      .values({
        ownerId: user.id,
        name,
        icon,
        iconKey,
        repoId: repo.id,
        repoFullName: repo.fullName,
        repoUrl: repo.url,
        repoDefaultBranch: repo.defaultBranch,
      })
      .returning({ id: workspaces.id });
    id = created.id;
  } catch (error) {
    console.error("Failed to create workspace", error);
    if (iconKey) await deleteObject(iconKey).catch(() => {});
    return { error: "We couldn't create your workspace. Please try again." };
  }

  redirect(`/dashboard?workspace=${id}`);
}

export async function disconnectGitHubAction() {
  const user = await requireLocalUser();
  await disconnectGitHub(user.id);
  revalidatePath("/workspaces/new");
}

"use client";

import { startTransition, useActionState, useEffect, useState } from "react";
import { AlertCircleIcon, ArrowRightIcon } from "lucide-react";
import { createWorkspaceAction, type WorkspaceFormState } from "@/app/workspaces/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { IconPicker } from "@/components/workspace/icon-picker";
import { RepoPicker } from "@/components/workspace/repo-picker";
import { WorkspaceIcon } from "@/components/workspace/workspace-icon";
import type { GitHubRepo } from "@/lib/github";
import { MAX_ICON_BYTES, MAX_NAME_LENGTH, isPresetIcon, type PresetIcon } from "@/lib/workspace-icons";

// Keeps what was typed while the browser is away authorizing on GitHub.
const DRAFT_KEY = "devcrew:workspace-draft";

type Props = {
  repos: GitHubRepo[];
  connected: boolean;
  /** The server-rendered GitHub connection panel. */
  github: React.ReactNode;
};

export function CreateWorkspaceForm({ repos, connected, github }: Props) {
  const [state, action, pending] = useActionState<WorkspaceFormState, FormData>(createWorkspaceAction, {});
  const [name, setName] = useState("");
  const [icon, setIcon] = useState<PresetIcon>("rocket");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string>();
  const [preview, setPreview] = useState<string>();
  const [repoId, setRepoId] = useState("");
  // A server error is stale once the user changes something.
  const [edited, setEdited] = useState(false);

  useEffect(() => {
    try {
      const draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? "null");
      if (typeof draft?.name === "string") setName(draft.name);
      if (isPresetIcon(draft?.icon)) setIcon(draft.icon);
      sessionStorage.removeItem(DRAFT_KEY);
    } catch {
      // Storage can be unavailable; the form simply starts empty.
    }
  }, []);

  useEffect(() => {
    if (!file) return setPreview(undefined);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function chooseFile(next: File | null) {
    if (next && next.size > MAX_ICON_BYTES) {
      setFileError("That file is larger than 512 KB.");
      setFile(null);
      return;
    }
    setFileError(undefined);
    setFile(next);
  }

  // Submitting by hand stops React from clearing the file input after an error.
  function submit(event: React.FormEvent<HTMLFormElement>) {
    // "Disconnect" has its own formAction, which React handles.
    if ((event.nativeEvent as SubmitEvent).submitter?.hasAttribute("data-disconnect")) return;
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (!file) data.delete("iconFile");
    setEdited(false);
    startTransition(() => action(data));
  }

  const error = fileError ?? (edited ? undefined : state.error);

  return (
    <form
      onSubmit={submit}
      onChange={() => setEdited(true)}
      onClickCapture={(event) => {
        if ((event.target as HTMLElement).closest("[data-github-connect]")) {
          try {
            sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ name, icon }));
          } catch {}
        }
      }}
      className="flex flex-col gap-8"
    >
      <div className="flex items-end gap-3">
        <WorkspaceIcon icon={icon} src={preview} className="size-14 rounded-xl" />
        <div className="flex flex-1 flex-col gap-2">
          <Label htmlFor="name">Workspace name</Label>
          <Input
            id="name"
            name="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={MAX_NAME_LENGTH}
            placeholder="Acme web app"
            autoComplete="off"
            required
            className="h-10"
          />
        </div>
      </div>

      <IconPicker value={icon} fileName={file?.name} onSelect={setIcon} onFile={chooseFile} />

      <section className="flex flex-col gap-3">
        <div>
          <h2 className="text-sm font-medium">GitHub repository</h2>
          <p className="text-sm text-muted-foreground">Agents in this workspace work on this repository.</p>
        </div>
        {github}
        {connected && <RepoPicker repos={repos} value={repoId} onSelect={setRepoId} />}
        <input type="hidden" name="repoId" value={repoId} />
      </section>

      {error && (
        <div role="alert" className="flex gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
          {error}
        </div>
      )}

      <Button type="submit" disabled={pending || !name.trim() || !repoId} className="h-10">
        {pending && <Spinner />}
        {pending ? "Creating workspace…" : "Next"}
        {!pending && <ArrowRightIcon />}
      </Button>
    </form>
  );
}

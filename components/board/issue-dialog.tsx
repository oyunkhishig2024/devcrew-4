"use client";

import { useState, useTransition } from "react";
import { AlertCircleIcon, ExternalLinkIcon, Trash2Icon } from "lucide-react";
import { createIssueAction, deleteIssueAction, updateIssueAction, type BoardActionState } from "@/app/dashboard/board/actions";
import { TYPE_ICONS } from "@/components/board/type-icons";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import {
  ISSUE_PRIORITIES,
  ISSUE_STATUSES,
  ISSUE_TYPES,
  MAX_DESCRIPTION_LENGTH,
  MAX_LABELS,
  MAX_TITLE_LENGTH,
  PRIORITY_META,
  STATUS_META,
  TYPE_META,
  type BoardIssue,
  type IssueInput,
  type IssueStatus,
  type IssueType,
} from "@/lib/issues";
import { cn } from "@/lib/utils";

/** What the dialog is for: a new card, or the card being edited. */
export type DialogTarget = { type: IssueType; status?: IssueStatus; issue?: BoardIssue };

export function IssueDialog({
  workspaceId,
  target,
  onClose,
}: {
  workspaceId: number;
  target: DialogTarget | null;
  onClose: () => void;
}) {
  // Keeps the content in place while the dialog animates closed.
  const [shown, setShown] = useState(target);
  if (target && target !== shown) setShown(target);

  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto p-6 sm:max-w-lg">
        {shown && <IssueForm workspaceId={workspaceId} target={shown} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function IssueForm({
  workspaceId,
  target: { issue, ...target },
  onClose,
}: {
  workspaceId: number;
  target: DialogTarget;
  onClose: () => void;
}) {
  const fromGitHub = Boolean(issue?.githubNumber);
  const [type, setType] = useState<IssueType>(issue?.type ?? target.type);
  const [error, setError] = useState<string>();
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  const noun = TYPE_META[type].label.toLowerCase();

  function run(action: () => Promise<BoardActionState>) {
    setError(undefined);
    startTransition(async () => {
      try {
        const result = await action();
        if (result.error) setError(result.error);
        else onClose();
      } catch {
        setError("Something went wrong. Please try again.");
      }
    });
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const field = (name: string) => String(data.get(name) ?? "");
    const input: IssueInput = {
      type,
      title: field("title"),
      description: field("description"),
      status: field("status") as IssueStatus,
      priority: field("priority") as IssueInput["priority"],
      labels: field("labels").split(",").map((label) => label.trim()).filter(Boolean),
      dueDate: field("dueDate") || null,
    };
    run(() => (issue ? updateIssueAction(workspaceId, issue.id, input) : createIssueAction(workspaceId, input)));
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{issue ? `Edit ${fromGitHub ? `#${issue.githubNumber}` : `DC-${issue.id}`}` : `New ${noun}`}</DialogTitle>
        <DialogDescription>
          {fromGitHub
            ? "Title, description and labels come from GitHub. Edit them there."
            : issue
              ? "Change the details of this card."
              : "Describe the work so your AI team can pick it up."}
        </DialogDescription>
        {issue?.githubUrl && (
          <a
            href={issue.githubUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex w-fit items-center gap-1 text-sm font-medium text-brand underline-offset-4 hover:underline"
          >
            View on GitHub
            <ExternalLinkIcon aria-hidden className="size-3.5" />
          </a>
        )}
      </DialogHeader>

      <form onSubmit={submit} className="flex flex-col gap-4">
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">Type</legend>
          <div className="grid grid-cols-3 gap-2">
            {ISSUE_TYPES.map((option) => {
              const Icon = TYPE_ICONS[option];
              return (
                <label
                  key={option}
                  className={cn(
                    "flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border text-sm font-medium has-checked:border-(--tone) has-checked:bg-(--tone)/12 has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                    `tone-${TYPE_META[option].tone}`,
                  )}
                >
                  <input
                    type="radio"
                    name="type"
                    value={option}
                    checked={type === option}
                    onChange={() => setType(option)}
                    className="sr-only"
                  />
                  <Icon aria-hidden className="size-4 text-(--tone)" />
                  {TYPE_META[option].label}
                </label>
              );
            })}
          </div>
        </fieldset>

        <Field id="issue-title" label="Title">
          <Input
            id="issue-title"
            name="title"
            defaultValue={issue?.title}
            maxLength={MAX_TITLE_LENGTH}
            placeholder="Summarize the work"
            autoComplete="off"
            required
            readOnly={fromGitHub}
            className="h-10"
          />
        </Field>

        <Field id="issue-description" label="Description">
          <Textarea
            id="issue-description"
            name="description"
            defaultValue={issue?.description}
            maxLength={fromGitHub ? undefined : MAX_DESCRIPTION_LENGTH}
            placeholder={type === "bug" ? "Steps to reproduce, expected and actual result" : "Context and acceptance criteria"}
            readOnly={fromGitHub}
            className="max-h-64 min-h-24"
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="issue-priority" label="Priority">
            <Select id="issue-priority" name="priority" defaultValue={issue?.priority ?? "medium"}>
              {ISSUE_PRIORITIES.map((value) => (
                <NativeSelectOption key={value} value={value}>{PRIORITY_META[value].label}</NativeSelectOption>
              ))}
            </Select>
          </Field>
          <Field id="issue-status" label="Status">
            <Select id="issue-status" name="status" defaultValue={issue?.status ?? target.status ?? "todo"}>
              {ISSUE_STATUSES.map((value) => (
                <NativeSelectOption key={value} value={value}>{STATUS_META[value].label}</NativeSelectOption>
              ))}
            </Select>
          </Field>
          <Field id="issue-due" label="Due date" className="sm:col-span-2">
            <Input id="issue-due" name="dueDate" type="date" defaultValue={issue?.dueDate ?? ""} className="h-10" />
          </Field>
        </div>

        <Field id="issue-labels" label="Labels">
          <Input
            id="issue-labels"
            name="labels"
            defaultValue={issue?.labels.join(", ")}
            placeholder={`Up to ${MAX_LABELS}, separated by commas`}
            autoComplete="off"
            readOnly={fromGitHub}
            className="h-10"
          />
        </Field>

        {error && (
          <div role="alert" className="flex gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-2">
          {issue && (
            <Button
              type="button"
              variant="destructive"
              className="h-10"
              disabled={pending}
              onClick={() => (confirming ? run(() => deleteIssueAction(workspaceId, issue.id)) : setConfirming(true))}
            >
              <Trash2Icon />
              {confirming ? "Confirm delete" : "Delete"}
            </Button>
          )}
          <Button type="button" variant="outline" className="ml-auto h-10" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" className="h-10" disabled={pending}>
            {pending && <Spinner />}
            {issue ? "Save changes" : `Create ${noun}`}
          </Button>
        </div>
      </form>
    </>
  );
}

function Field({
  id,
  label,
  className,
  children,
}: {
  id: string;
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

function Select(props: React.ComponentProps<typeof NativeSelect>) {
  return <NativeSelect className="w-full [&_select]:h-10" {...props} />;
}

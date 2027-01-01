"use client";

import { useState, useTransition } from "react";
import { GitMergeIcon } from "lucide-react";
import { mergePullRequestAction } from "@/app/dashboard/pull-requests/actions";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

export function MergeButton({ workspaceId, pullId, number }: { workspaceId: number; pullId: number; number: number }) {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        className="h-10"
        variant="outline"
        disabled={pending}
        aria-label={`Merge pull request #${number}`}
        onClick={() => {
          setError(undefined);
          startTransition(async () => {
            try {
              setError((await mergePullRequestAction(workspaceId, pullId)).error);
            } catch {
              setError("We couldn't merge it. Please try again.");
            }
          });
        }}
      >
        {pending ? <Spinner /> : <GitMergeIcon />}
        Merge
      </Button>
      {error && <p role="alert" className="max-w-xs text-right text-xs text-destructive">{error}</p>}
    </div>
  );
}

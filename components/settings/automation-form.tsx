"use client";

import { useState, useTransition } from "react";
import { saveAutomationAction } from "@/app/dashboard/settings/actions";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

const OPTIONS = [
  {
    key: "autoRun",
    title: "Auto pickup",
    off: "Off: you press Run on a card to hand it to the Analyst.",
    on: "On: the Analyst takes the top To do card whenever no agent is working, including new GitHub issues. If other people can open issues on this repository, their text reaches your agents.",
  },
  {
    key: "autoMerge",
    title: "Auto merge",
    off: "Off: you merge pull requests yourself.",
    on: "On: a pull request the Tester passed is merged once it has no conflicts and its checks pass. Nobody reads the code first.",
  },
] as const;

export function AutomationForm({ workspaceId, settings }: { workspaceId: number; settings: { autoRun: boolean; autoMerge: boolean } }) {
  const [values, setValues] = useState(settings);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function save(next: typeof values) {
    const previous = values;
    setValues(next);
    setError(undefined);
    startTransition(async () => {
      try {
        const result = await saveAutomationAction(workspaceId, next.autoRun, next.autoMerge);
        if (result.error) {
          setValues(previous);
          setError(result.error);
        }
      } catch {
        setValues(previous);
        setError("We couldn't save that. Please try again.");
      }
    });
  }

  return (
    <div className="flex max-w-lg flex-col gap-3">
      {OPTIONS.map((option) => (
        <div key={option.key} className="flex items-start justify-between gap-4 rounded-xl border p-3">
          <div className="flex flex-col gap-1">
            <Label htmlFor={option.key}>{option.title}</Label>
            <p className="text-xs text-muted-foreground">{values[option.key] ? option.on : option.off}</p>
          </div>
          <Switch id={option.key} checked={values[option.key]} disabled={pending} onCheckedChange={(checked) => save({ ...values, [option.key]: checked })} />
        </div>
      ))}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}

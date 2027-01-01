"use client";

import { useState, useTransition } from "react";
import { ShieldCheckIcon } from "lucide-react";
import { scanAgentAction } from "@/app/dashboard/ai-team/actions";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { AgentView } from "@/lib/agents";

export function ScanButton({ workspaceId, agent, disabled, label = "SwitchAgent Scan" }: { workspaceId: number; agent: AgentView; disabled?: boolean; label?: string }) {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const busy = pending || agent.scanning;
  const message = error ?? (busy ? undefined : agent.scanError);

  function scan() {
    setError(undefined);
    startTransition(async () => {
      try {
        setError((await scanAgentAction(workspaceId, agent.id)).error);
      } catch {
        setError("Something went wrong. Please try again.");
      }
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <Button type="button" variant="outline" className="h-10" disabled={busy || disabled} onClick={scan}>
        {busy ? <Spinner /> : <ShieldCheckIcon />}
        {busy ? "Scanning…" : label}
      </Button>
      {message && <p role="alert" className="text-xs text-destructive">{message}</p>}
    </div>
  );
}

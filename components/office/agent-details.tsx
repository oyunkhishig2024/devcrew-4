"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { OFFICE_STATUS } from "@/components/office/status";
import { PopoverDescription, PopoverTitle } from "@/components/ui/popover";
import { AGENT_DEFAULTS, formatUsd, MODELS } from "@/lib/agents";
import type { OfficeAgent } from "@/lib/office/types";
import { cn } from "@/lib/utils";

function duration(since: string, now: number) {
  const seconds = Math.max(0, Math.floor((now - Date.parse(since)) / 1000));
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
  return `${Math.floor(seconds / 86400)}d`;
}

/** What the hover card says about one agent. Only rendered while it is open. */
export function AgentDetails({ workspaceId, agent }: { workspaceId: number; agent: OfficeAgent }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const { task, lastActivity, status } = agent;
  const working = status === "working";

  return (
    <>
      <div className="flex items-center gap-2.5">
        <AgentAvatar agent={agent.key} className="size-10 rounded-xl" />
        <div className="min-w-0">
          <PopoverTitle>{AGENT_DEFAULTS[agent.key].name} agent</PopoverTitle>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className={cn("size-2 rounded-full", OFFICE_STATUS[status].dot)} />
            {OFFICE_STATUS[status].label}
          </p>
        </div>
      </div>
      <PopoverDescription className="text-xs">{agent.description}</PopoverDescription>

      <div className="flex flex-col gap-1.5 rounded-lg bg-muted p-2.5">
        <p className="text-xs font-medium text-muted-foreground">{working ? "Working on" : task ? "Up next" : "Current task"}</p>
        {task ? (
          <>
            <Link href={`/dashboard/board?workspace=${workspaceId}`} className="line-clamp-2 text-sm font-medium hover:underline">
              <span className="font-mono text-xs">DC-{task.issueId}</span> · {task.title}
            </Link>
            {task.startedAt && (
              <>
                <div
                  role="progressbar"
                  aria-label="Turns used"
                  aria-valuenow={task.turns}
                  aria-valuemax={task.maxTurns}
                  className="h-1.5 overflow-hidden rounded-full bg-background"
                >
                  <div className="h-full bg-emerald-500 transition-[width] duration-500" style={{ width: `${Math.min(100, (task.turns / task.maxTurns) * 100)}%` }} />
                </div>
                <p className="text-xs text-muted-foreground tabular-nums">
                  Turn {task.turns} of {task.maxTurns} · {duration(task.startedAt, now)}
                </p>
              </>
            )}
            {agent.waiting > 0 && <p className="text-xs text-muted-foreground">+{agent.waiting} more queued</p>}
          </>
        ) : (
          <p className="text-sm">Nothing assigned right now</p>
        )}
      </div>

      {lastActivity && (
        <div className="text-xs">
          <p className="font-medium text-muted-foreground">Latest activity · {duration(lastActivity.at, now)} ago</p>
          <p className="line-clamp-1">{lastActivity.title}</p>
          {lastActivity.detail && <p className="line-clamp-2 text-muted-foreground">{lastActivity.detail}</p>}
        </div>
      )}

      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 border-t pt-2 text-xs">
        <dt className="text-muted-foreground">Model</dt>
        <dd className="text-right">{MODELS[agent.model].label.split(" · ")[0]}</dd>
        <dt className="text-muted-foreground">Spent this month</dt>
        <dd className="text-right tabular-nums">
          {formatUsd(agent.spentMicros / 1_000_000)} of {formatUsd(agent.budgetCents / 100)}
        </dd>
      </dl>
    </>
  );
}

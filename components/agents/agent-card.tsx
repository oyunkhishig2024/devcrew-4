import { ActivityIcon, Settings2Icon, ShieldCheckIcon } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { ScanButton } from "@/components/agents/scan-button";
import { ToolChips } from "@/components/agents/tool-chips";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { AGENT_DEFAULTS, formatUsd, STATUS_LABELS, type AgentStatus, type AgentView } from "@/lib/agents";
import { cn } from "@/lib/utils";

const DOTS: Record<AgentStatus, string> = {
  working: "bg-success animate-pulse",
  idle: "bg-success",
  paused: "bg-muted-foreground",
  over_budget: "bg-destructive",
};

export function StatusPill({ status }: { status: AgentStatus }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border bg-card px-2 py-0.5 text-xs font-medium">
      <span aria-hidden className={cn("size-1.5 rounded-full", DOTS[status])} />
      {STATUS_LABELS[status]}
    </span>
  );
}

export function BudgetBar({ spentMicros, budgetCents, label }: { spentMicros: number; budgetCents: number; label: string }) {
  const spent = spentMicros / 1_000_000;
  const budget = budgetCents / 100;
  const percent = budget > 0 ? Math.min(100, (spent / budget) * 100) : 0;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex justify-between gap-2 text-xs">
        <span className="text-muted-foreground">
          {formatUsd(spent)} of {formatUsd(budget)}
        </span>
        <span className="font-medium tabular-nums">{Math.round(percent)}%</span>
      </div>
      <Progress
        value={percent}
        aria-label={label}
        className="**:data-[slot=progress-indicator]:bg-(--tone) **:data-[slot=progress-track]:h-2"
      />
    </div>
  );
}

export function AgentCard({
  workspaceId,
  agent,
  onConfigure,
  onActivity,
}: {
  workspaceId: number;
  agent: AgentView;
  onConfigure: () => void;
  onActivity: () => void;
}) {
  const { name, tone } = AGENT_DEFAULTS[agent.key];
  return (
    <li className={cn("flex min-w-0 flex-col gap-4 rounded-2xl border bg-card bg-linear-to-b from-(--tone)/8 to-transparent p-5", `tone-${tone}`)}>
      <div className="flex items-start gap-3">
        <AgentAvatar agent={agent.key} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">{name}</h3>
            <StatusPill status={agent.status} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{agent.description}</p>
        </div>
      </div>
      <BudgetBar spentMicros={agent.spentMicros} budgetCents={agent.budgetCents} label={`${name} budget used`} />
      <ToolChips />
      <div className="flex flex-col gap-2">
        <p className="flex items-center gap-1.5 text-sm">
          <ShieldCheckIcon aria-hidden className="size-4 text-success" />
          Switch trust <span className="font-semibold tabular-nums">{agent.trustScore ?? "–"}</span>
        </p>
        {agent.trustStale && <p className="text-xs font-medium">Changed since the last scan.</p>}
        {agent.roiInteractions !== null && (
          <p className="text-xs text-muted-foreground">Switch ROI: {agent.roiInteractions} interactions recorded</p>
        )}
        <ScanButton workspaceId={workspaceId} agent={agent} />
      </div>
      <div className="mt-auto grid grid-cols-2 gap-2">
        <Button className="h-10" variant="outline" onClick={onConfigure} aria-label={`Configure ${name}`}>
          <Settings2Icon />
          Configure
        </Button>
        <Button className="h-10" variant="outline" onClick={onActivity} aria-label={`View ${name} activity`}>
          <ActivityIcon />
          View activity
        </Button>
      </div>
    </li>
  );
}

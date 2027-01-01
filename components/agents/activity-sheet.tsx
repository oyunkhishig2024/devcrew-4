import { BotIcon, Settings2Icon, ShieldCheckIcon, SparklesIcon, SquareKanbanIcon, type LucideIcon } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { IconTile } from "@/components/dashboard/icon-tile";
import type { Tone } from "@/components/dashboard/nav";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { AGENT_DEFAULTS, formatTime, formatUsd, type ActivityItem, type AgentView } from "@/lib/agents";

const KINDS: Record<ActivityItem["type"], { icon: LucideIcon; tone: Tone }> = {
  config: { icon: Settings2Icon, tone: "violet" },
  scan: { icon: ShieldCheckIcon, tone: "emerald" },
  model: { icon: SparklesIcon, tone: "amber" },
  run: { icon: SparklesIcon, tone: "sky" },
  card: { icon: SquareKanbanIcon, tone: "sky" },
};

export function ActivitySheet({ agent, open, onClose }: { agent?: AgentView; open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent className="data-[side=right]:w-full data-[side=right]:sm:max-w-md">
        {agent && (
          <>
            <SheetHeader className="flex-row items-center gap-3 border-b pr-12">
              <AgentAvatar agent={agent.key} className="size-11 rounded-xl" />
              <div>
                <SheetTitle>{AGENT_DEFAULTS[agent.key].name} activity</SheetTitle>
                <SheetDescription>Latest events for this agent.</SheetDescription>
              </div>
            </SheetHeader>
            {agent.activity.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-6 py-16 text-center text-muted-foreground">
                <BotIcon className="size-8" />
                <p>No activity yet. Configuration changes, scans and assigned cards show up here.</p>
              </div>
            ) : (
              <ul className="min-h-0 flex-1 divide-y overflow-y-auto px-4">
                {agent.activity.map((item) => (
                  <li key={item.id} className="flex gap-3 py-3">
                    <IconTile {...KINDS[item.type]} className="size-8 rounded-lg" />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{item.title}</p>
                      <p className="break-words text-muted-foreground">{item.detail}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {formatTime(item.at)}
                        {item.costMicros > 0 && ` · ${formatUsd(item.costMicros / 1_000_000)}`}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

"use client";

/* eslint-disable @next/next/no-img-element -- the artwork must keep its own pixel grid */
import { AgentDetails } from "@/components/office/agent-details";
import { OfficeCharacter } from "@/components/office/office-character";
import { OFFICE_STATUS } from "@/components/office/status";
import { useOfficeAgents, type Connection } from "@/components/office/use-office-agents";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { AGENT_DEFAULTS } from "@/lib/agents";
import type { OfficeAgent, OfficeScene, OfficeStatus } from "@/lib/office/types";
import { cn } from "@/lib/utils";

const CONNECTION: Record<Connection, { label: string; dot: string }> = {
  live: { label: "Live", dot: "bg-emerald-500 motion-safe:animate-pulse" },
  reconnecting: { label: "Reconnecting…", dot: "bg-amber-500" },
  "signed-out": { label: "Signed out. Reload to continue.", dot: "bg-red-500" },
};

function TypingDots() {
  return (
    <span aria-hidden className="flex gap-0.5">
      {[0, 150, 300].map((delay) => (
        <span key={delay} className="size-1 rounded-full bg-current motion-safe:animate-bounce" style={{ animationDelay: `${delay}ms` }} />
      ))}
    </span>
  );
}

/**
 * The office with each agent at their desk. Everything is placed as a percentage
 * of the artwork, so positions hold at any screen size.
 */
export function LiveOffice({
  workspaceId,
  scene,
  initialAgents,
}: {
  workspaceId: number;
  scene: OfficeScene;
  initialAgents: OfficeAgent[];
}) {
  const { agents, connection } = useOfficeAgents(workspaceId, initialAgents);
  const percent = (value: number, of: number) => `${(value / of) * 100}%`;
  const counts = (Object.keys(OFFICE_STATUS) as OfficeStatus[])
    .map((status) => ({ status, count: agents.filter((agent) => agent.status === status).length }))
    .filter((item) => item.count > 0);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <p role="status" className="flex items-center gap-1.5 font-medium">
          <span className={cn("size-2 rounded-full", CONNECTION[connection].dot)} />
          {CONNECTION[connection].label}
        </p>
        <ul className="flex flex-wrap gap-x-3">
          {counts.map(({ status, count }) => (
            <li key={status} className="flex items-center gap-1.5">
              <span className={cn("size-2 rounded-full", OFFICE_STATUS[status].dot)} />
              {count} {OFFICE_STATUS[status].label.toLowerCase()}
            </li>
          ))}
        </ul>
      </div>

      <div className="@container relative isolate w-full overflow-hidden rounded-xl" style={{ aspectRatio: `${scene.width} / ${scene.height}` }}>
        <img src={scene.background} alt="Office with the AI agents at their desks" className="absolute inset-0 size-full select-none" draggable={false} />

        {scene.seats.map((seat) => {
          const agent = agents.find((item) => item.key === seat.agent);
          if (!agent) return null;
          const { name } = AGENT_DEFAULTS[agent.key];
          const { label, dot } = OFFICE_STATUS[agent.status];
          const working = agent.status === "working";

          return (
            <Popover key={seat.agent}>
              <PopoverTrigger
                openOnHover
                delay={100}
                closeDelay={150}
                aria-label={`${name} agent: ${label}${agent.task ? `, DC-${agent.task.issueId} ${agent.task.title}` : ""}`}
                className="group absolute cursor-pointer rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
                style={{
                  left: percent(seat.x, scene.width),
                  top: percent(seat.y, scene.height),
                  width: percent(seat.width, scene.width),
                  height: percent(seat.height, scene.height),
                  zIndex: seat.zIndex,
                }}
              >
                <OfficeCharacter
                  frames={seat.frames}
                  typing={working}
                  className="transition-[filter] group-hover:drop-shadow-[0_0_8px_white] group-data-popup-open:drop-shadow-[0_0_8px_white]"
                />
                {/* Centred on the head, which sits left of the middle of the artwork. */}
                <span className="absolute bottom-full left-[42%] flex -translate-x-1/2 flex-col items-center transition-transform group-hover:-translate-y-0.5">
                  <span className="flex items-center gap-1 rounded-full border bg-popover/95 px-1.5 py-0.5 text-[10px] leading-tight font-medium whitespace-nowrap text-popover-foreground shadow-md @2xl:gap-1.5 @2xl:px-2.5 @2xl:py-1 @2xl:text-xs">
                    <span className="relative flex size-2">
                      {working && <span className={cn("absolute inset-0 rounded-full opacity-75 motion-safe:animate-ping", dot)} />}
                      <span className={cn("relative size-2 rounded-full", dot)} />
                    </span>
                    <span className="hidden @2xl:inline">{name} ·</span>
                    {label}
                    {working && <TypingDots />}
                  </span>
                  <span aria-hidden className="-mt-1 size-2 rotate-45 border-r border-b bg-popover" />
                </span>
              </PopoverTrigger>
              <PopoverContent side="right" align="center" className="w-72 gap-3 p-3">
                <AgentDetails workspaceId={workspaceId} agent={agent} />
              </PopoverContent>
            </Popover>
          );
        })}
      </div>
    </div>
  );
}

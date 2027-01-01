import {
  CheckCircle2Icon,
  CircleXIcon,
  GitMergeIcon,
  GitPullRequestArrowIcon,
  GitPullRequestClosedIcon,
  PlayIcon,
  Settings2Icon,
  ShieldCheckIcon,
  SparklesIcon,
  SquareKanbanIcon,
  type LucideIcon,
} from "lucide-react";
import { IconTile } from "@/components/dashboard/icon-tile";
import type { Tone } from "@/components/dashboard/nav";
import type { ActivityEvent } from "@/lib/activity";
import { formatTime, formatUsd } from "@/lib/agents";

const KINDS: Record<ActivityEvent["kind"], { icon: LucideIcon; tone: Tone }> = {
  card: { icon: SquareKanbanIcon, tone: "violet" },
  started: { icon: PlayIcon, tone: "sky" },
  finished: { icon: CheckCircle2Icon, tone: "emerald" },
  failed: { icon: CircleXIcon, tone: "rose" },
  opened: { icon: GitPullRequestArrowIcon, tone: "emerald" },
  merged: { icon: GitMergeIcon, tone: "violet" },
  closed: { icon: GitPullRequestClosedIcon, tone: "rose" },
  config: { icon: Settings2Icon, tone: "violet" },
  scan: { icon: ShieldCheckIcon, tone: "emerald" },
  model: { icon: SparklesIcon, tone: "amber" },
};

/** Server-rendered only: the relative times are worked out once per request. */
export function ActivityList({ events }: { events: ActivityEvent[] }) {
  return (
    <ul className="divide-y">
      {events.map((event) => (
        <li key={event.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
          <IconTile {...KINDS[event.kind]} className="size-8 rounded-lg" />
          <div className="min-w-0 flex-1">
            <p className="text-sm break-words">
              <span className="font-medium">{event.actor}</span>{" "}
              <span className="text-muted-foreground">{event.action}</span>
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {event.detail}
              {event.costMicros > 0 && ` · ${formatUsd(event.costMicros / 1_000_000)}`}
            </p>
          </div>
          <time
            dateTime={event.at.toISOString()}
            title={formatTime(event.at.toISOString())}
            className="shrink-0 text-xs text-muted-foreground"
          >
            {timeAgo(event.at)}
          </time>
        </li>
      ))}
    </ul>
  );
}

const relative = new Intl.RelativeTimeFormat("en-US", { numeric: "auto" });

function timeAgo(date: Date) {
  const minutes = Math.floor((Date.now() - date.getTime()) / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return relative.format(-minutes, "minute");
  if (minutes < 60 * 24) return relative.format(-Math.floor(minutes / 60), "hour");
  if (minutes < 60 * 24 * 30) return relative.format(-Math.floor(minutes / (60 * 24)), "day");
  return formatTime(date.toISOString());
}

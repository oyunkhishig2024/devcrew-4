import Link from "next/link";
import {
  ActivityIcon,
  CalendarClockIcon,
  GitPullRequestArrowIcon,
  ListTodoIcon,
  LoaderIcon,
  type LucideIcon,
} from "lucide-react";
import { ActivityList } from "@/components/dashboard/activity-list";
import { IconTile } from "@/components/dashboard/icon-tile";
import type { Tone } from "@/components/dashboard/nav";
import { Panel, PanelEmpty } from "@/components/dashboard/panel";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import type { ActivityEvent } from "@/lib/activity";
import { PRIORITY_META } from "@/lib/issues";
import type { getOverview } from "@/lib/overview";
import { cn } from "@/lib/utils";

const priorityVariant = { urgent: "destructive", high: "destructive", medium: "secondary", low: "outline" } as const;

export function Overview({
  workspaceId,
  data,
  activity,
  office,
}: {
  workspaceId: number;
  data: Awaited<ReturnType<typeof getOverview>>;
  activity: ActivityEvent[];
  office: React.ReactNode;
}) {
  const stats: { label: string; value: number; hint: string; icon: LucideIcon; tone: Tone }[] = [
    {
      label: "Open tasks",
      value: data.openTasks,
      hint: `${data.addedThisWeek} added this week`,
      icon: ListTodoIcon,
      tone: "violet",
    },
    {
      label: "In progress",
      value: data.inProgress,
      hint: `${data.agentsWorking} ${data.agentsWorking === 1 ? "agent" : "agents"} working`,
      icon: LoaderIcon,
      tone: "sky",
    },
    {
      label: "PR ready",
      value: data.openPulls,
      hint: data.openPulls ? "Waiting for your review" : "Nothing to review",
      icon: GitPullRequestArrowIcon,
      tone: "emerald",
    },
  ];

  return (
    <>
      <h1 className="sr-only">Overview</h1>

      <ul className="grid gap-4 sm:grid-cols-3">
        {stats.map((stat) => (
          <li
            key={stat.label}
            className={cn(
              "flex items-start justify-between gap-3 rounded-2xl border bg-card bg-linear-to-br from-(--tone)/12 to-transparent p-5",
              `tone-${stat.tone}`,
            )}
          >
            <div className="flex flex-col gap-1">
              <span className="text-sm text-muted-foreground">{stat.label}</span>
              <span className="text-3xl font-semibold tracking-tight">{stat.value}</span>
              <span className="text-xs text-muted-foreground">{stat.hint}</span>
            </div>
            <IconTile icon={stat.icon} tone={stat.tone} className="size-11" />
          </li>
        ))}
      </ul>

      {office}

      <Panel title="Upcoming tasks" icon={CalendarClockIcon} tone="amber">
        {data.upcoming.length === 0 ? (
          <PanelEmpty title="No upcoming tasks" description="Cards in To do on the board show up here." />
        ) : (
          <ul className="divide-y">
            {data.upcoming.map((task) => (
              <li key={task.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{task.title}</p>
                  <p className="text-xs text-muted-foreground">
                    <span className="font-mono">DC-{task.id}</span> · {task.assignee ?? "Unassigned"}
                  </p>
                </div>
                <Badge variant={priorityVariant[task.priority]}>{PRIORITY_META[task.priority].label}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel
        title="Recent activity"
        icon={ActivityIcon}
        tone="rose"
        action={
          activity.length > 0 && (
            <Link href={`/dashboard/activity?workspace=${workspaceId}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
              View all
            </Link>
          )
        }
      >
        {activity.length === 0 ? (
          <PanelEmpty title="No activity yet" description="New cards, agent runs and pull requests show up here." />
        ) : (
          <ActivityList events={activity} />
        )}
      </Panel>
    </>
  );
}

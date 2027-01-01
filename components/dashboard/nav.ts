import {
  ActivityIcon,
  BotIcon,
  GitPullRequestIcon,
  LayoutDashboardIcon,
  SquareKanbanIcon,
} from "lucide-react";

export type Tone = "violet" | "sky" | "emerald" | "amber" | "rose";

export const NAV_ITEMS: { title: string; href: string; icon: typeof ActivityIcon; tone: Tone }[] = [
  { title: "Overview", href: "/dashboard", icon: LayoutDashboardIcon, tone: "violet" },
  { title: "Board", href: "/dashboard/board", icon: SquareKanbanIcon, tone: "sky" },
  { title: "AI team", href: "/dashboard/ai-team", icon: BotIcon, tone: "emerald" },
  { title: "Pull requests", href: "/dashboard/pull-requests", icon: GitPullRequestIcon, tone: "amber" },
  { title: "Activity", href: "/dashboard/activity", icon: ActivityIcon, tone: "rose" },
];

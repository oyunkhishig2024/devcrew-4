"use client";

import { usePathname } from "next/navigation";
import { BellIcon, ExternalLinkIcon, SettingsIcon } from "lucide-react";
import { AccountMenuItems } from "@/components/dashboard/account-menu";
import { IconTile } from "@/components/dashboard/icon-tile";
import { NAV_ITEMS } from "@/components/dashboard/nav";
import type { UserSummary, WorkspaceSummary } from "@/components/dashboard/types";
import { useActiveWorkspace } from "@/components/dashboard/use-active-workspace";
import { UserAvatar } from "@/components/dashboard/user-avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";

export function DashboardHeader({
  user,
  workspaces,
}: {
  user: UserSummary;
  workspaces: WorkspaceSummary[];
}) {
  const pathname = usePathname();
  const { active, href } = useActiveWorkspace(workspaces);
  const current = NAV_ITEMS.find((item) => item.href === pathname);

  return (
    <header className="sticky top-0 z-10 flex h-16 shrink-0 items-center gap-2 border-b bg-card/80 px-4 backdrop-blur">
      <SidebarTrigger />
      <Separator orientation="vertical" className="h-4 data-vertical:self-center" />
      <IconTile
        icon={current?.icon ?? SettingsIcon}
        tone={current?.tone ?? "violet"}
        className="size-7 rounded-lg"
      />
      <span className="truncate text-sm font-semibold">{current?.title ?? "Settings"}</span>

      <div className="ml-auto flex items-center gap-1">
        <a
          href={active.repoUrl}
          target="_blank"
          rel="noreferrer"
          aria-label={`Open ${active.repoFullName} on GitHub`}
          title={`Open ${active.repoFullName} on GitHub`}
          className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "rounded-full bg-(--tone)/12 text-(--tone) tone-sky")}
        >
          <ExternalLinkIcon />
        </a>

        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label="Notifications"
            render={<Button variant="ghost" size="icon" className="rounded-full bg-(--tone)/12 text-(--tone) tone-amber" />}
          >
            <BellIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Notifications</DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <p className="px-1.5 py-6 text-center text-sm text-muted-foreground">
              You&apos;re all caught up.
            </p>
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label="Your profile"
            render={<Button variant="ghost" size="icon" className="rounded-full" />}
          >
            <UserAvatar user={user} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <AccountMenuItems user={user} href={href} />
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}

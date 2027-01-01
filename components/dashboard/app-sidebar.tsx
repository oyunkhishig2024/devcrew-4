"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CheckIcon, ChevronsUpDownIcon, PlusIcon, UsersRoundIcon } from "lucide-react";
import { AccountMenuItems } from "@/components/dashboard/account-menu";
import { IconTile } from "@/components/dashboard/icon-tile";
import { NAV_ITEMS } from "@/components/dashboard/nav";
import type { UserSummary, WorkspaceSummary } from "@/components/dashboard/types";
import { useActiveWorkspace } from "@/components/dashboard/use-active-workspace";
import { UserAvatar } from "@/components/dashboard/user-avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { WorkspaceIcon } from "@/components/workspace/workspace-icon";

export function AppSidebar({
  user,
  workspaces,
}: {
  user: UserSummary;
  workspaces: WorkspaceSummary[];
}) {
  const pathname = usePathname();
  const { active, href } = useActiveWorkspace(workspaces);
  const { isMobile, setOpenMobile } = useSidebar();
  // The mobile sidebar is a sheet, so close it once the user picks something.
  const close = () => setOpenMobile(false);

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu className="gap-2">
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              aria-label="DevCrew home"
              onClick={close}
              render={<Link href={href("/dashboard")} />}
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-(--tone) to-(--tone-end) text-on-tone shadow-md shadow-(color:--tone)/30 tone-violet">
                <UsersRoundIcon />
              </span>
              <span className="text-lg font-semibold tracking-tight">DevCrew</span>
            </SidebarMenuButton>
          </SidebarMenuItem>

          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label={`Workspace: ${active.name}`}
                title={active.name}
                render={
                  <SidebarMenuButton
                    size="lg"
                    className="border bg-card shadow-xs group-data-[collapsible=icon]:border-0"
                  />
                }
              >
                <WorkspaceIcon icon={active.icon} src={active.iconSrc} className="size-8" />
                <span className="grid min-w-0 flex-1 leading-tight">
                  <span className="truncate font-medium">{active.name}</span>
                  <span className="truncate font-mono text-xs text-muted-foreground">
                    {active.repoFullName}
                  </span>
                </span>
                <ChevronsUpDownIcon className="ml-auto" />
              </DropdownMenuTrigger>
              <DropdownMenuContent
                side={isMobile ? "bottom" : "right"}
                className="w-60"
              >
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
                  {workspaces.map((workspace) => (
                    <DropdownMenuItem
                      key={workspace.id}
                      onClick={close}
                      render={<Link href={`${pathname}?workspace=${workspace.id}`} />}
                    >
                      <WorkspaceIcon
                        icon={workspace.icon}
                        src={workspace.iconSrc}
                        className="size-6 rounded-md"
                      />
                      <span className="truncate">{workspace.name}</span>
                      {workspace.id === active.id && <CheckIcon className="ml-auto" />}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={close} render={<Link href="/workspaces/new" />}>
                  <PlusIcon />
                  Create new workspace
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <nav aria-label="Dashboard">
              <SidebarMenu className="gap-1.5">
                {NAV_ITEMS.map((item) => (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      tooltip={item.title}
                      isActive={pathname === item.href}
                      aria-current={pathname === item.href ? "page" : undefined}
                      onClick={close}
                      render={<Link href={href(item.href)} />}
                      className={`h-10 rounded-xl font-medium group-data-[collapsible=icon]:p-1! data-active:bg-(--tone)/12 data-active:font-semibold tone-${item.tone}`}
                    >
                      <IconTile icon={item.icon} tone={item.tone} className="size-6 rounded-lg" />
                      <span>{item.title}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </nav>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label="Account and settings"
                title={user.name || user.email}
                render={<SidebarMenuButton size="lg" />}
              >
                <UserAvatar user={user} />
                <span className="grid min-w-0 flex-1 leading-tight">
                  <span className="truncate font-medium">{user.name || user.email}</span>
                  <span className="truncate text-xs text-muted-foreground">{user.email}</span>
                </span>
                <ChevronsUpDownIcon className="ml-auto" />
              </DropdownMenuTrigger>
              <DropdownMenuContent side={isMobile ? "top" : "right"} align="end" className="w-60">
                <AccountMenuItems user={user} href={href} onNavigate={close} />
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

"use client";

import Link from "next/link";
import { useTransition } from "react";
import { FolderCogIcon, LogOutIcon, UserRoundCogIcon } from "lucide-react";
import { signOutAction } from "@/app/(auth)/actions";
import { IconTile } from "@/components/dashboard/icon-tile";
import type { UserSummary } from "@/components/dashboard/types";
import { UserAvatar } from "@/components/dashboard/user-avatar";
import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";

/** Shared by the sidebar footer and the header avatar menus. */
export function AccountMenuItems({
  user,
  href,
  onNavigate,
}: {
  user: UserSummary;
  href: (path: string) => string;
  onNavigate?: () => void;
}) {
  const [pending, startTransition] = useTransition();

  return (
    <>
      <DropdownMenuGroup>
        <DropdownMenuLabel className="flex items-center gap-2 py-1.5">
          <UserAvatar user={user} />
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium text-foreground">
              {user.name || user.email}
            </span>
            <span className="block truncate font-normal">{user.email}</span>
          </span>
        </DropdownMenuLabel>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuItem onClick={onNavigate} render={<Link href={href("/dashboard/settings")} />}>
        <IconTile icon={UserRoundCogIcon} tone="violet" className="size-6 rounded-md" />
        Account settings
      </DropdownMenuItem>
      <DropdownMenuItem
        onClick={onNavigate}
        render={<Link href={`${href("/dashboard/settings")}#workspace`} />}
      >
        <IconTile icon={FolderCogIcon} tone="sky" className="size-6 rounded-md" />
        Workspace settings
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        variant="destructive"
        disabled={pending}
        onClick={() => startTransition(() => signOutAction())}
      >
        <LogOutIcon />
        Sign out
      </DropdownMenuItem>
    </>
  );
}

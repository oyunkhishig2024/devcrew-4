import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRightIcon, PlusIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { WorkspaceIcon } from "@/components/workspace/workspace-icon";
import { requireLocalUser } from "@/lib/session";
import { listWorkspaces } from "@/lib/workspaces";

export const metadata: Metadata = { title: "Workspaces · DevCrew" };

export default async function WorkspacesPage() {
  const user = await requireLocalUser();
  const workspaces = await listWorkspaces(user.id);
  if (workspaces.length === 0) redirect("/workspaces/new");

  return (
    <div className="flex w-full max-w-lg flex-col gap-6 rounded-xl border bg-card p-6 sm:p-8">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">Choose a workspace</h1>
        <p className="text-sm text-muted-foreground">Pick where you want to work.</p>
      </div>

      <form action="/dashboard" className="flex flex-col gap-4">
        <fieldset className="flex flex-col gap-2">
          <legend className="sr-only">Workspace</legend>
          {workspaces.map((workspace, index) => (
            <label
              key={workspace.id}
              className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 hover:bg-muted has-checked:border-brand has-checked:bg-brand-muted has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
            >
              <input
                type="radio"
                name="workspace"
                value={workspace.id}
                defaultChecked={index === 0}
                className="sr-only"
              />
              <WorkspaceIcon
                icon={workspace.icon}
                src={workspace.iconKey ? `/api/workspaces/${workspace.id}/icon` : undefined}
              />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{workspace.name}</span>
                <span className="block truncate font-mono text-xs text-muted-foreground">
                  {workspace.repoFullName}
                </span>
              </span>
            </label>
          ))}
        </fieldset>
        <Button type="submit" className="h-10">
          Next
          <ArrowRightIcon />
        </Button>
      </form>

      <Link href="/workspaces/new" className={buttonVariants({ variant: "ghost" })}>
        <PlusIcon />
        Create new workspace
      </Link>
    </div>
  );
}

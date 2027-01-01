import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActivityIcon } from "lucide-react";
import { ActivityList } from "@/components/dashboard/activity-list";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { listActivity } from "@/lib/activity";
import { getGitHubConnection } from "@/lib/github";
import { syncPullRequests } from "@/lib/pull-requests";
import { requireLocalUser } from "@/lib/session";
import { currentWorkspace } from "@/lib/workspaces";

export const metadata: Metadata = { title: "Activity · DevCrew" };

const LIMIT = 100;

export default async function ActivityPage({
  searchParams,
}: {
  searchParams: Promise<{ workspace?: string }>;
}) {
  const user = await requireLocalUser();
  const workspace = await currentWorkspace(user.id, (await searchParams).workspace);
  if (!workspace) redirect("/workspaces/new");

  const connection = await getGitHubConnection(user.id);
  if (connection) await syncPullRequests(workspace, connection.accessToken);
  const events = await listActivity(workspace.id, LIMIT);

  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Activity</h1>
        <p className="text-sm text-muted-foreground">
          The latest {LIMIT} events in {workspace.name}.
        </p>
      </div>
      {events.length === 0 ? (
        <Empty className="border bg-card py-16">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ActivityIcon />
            </EmptyMedia>
            <EmptyTitle>No activity yet</EmptyTitle>
            <EmptyDescription>New cards, agent runs and pull requests show up here.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="rounded-2xl border bg-card p-6">
          <ActivityList events={events} />
        </div>
      )}
    </>
  );
}

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Overview } from "@/components/dashboard/overview";
import { OfficePanel } from "@/components/office/office-panel";
import { listActivity } from "@/lib/activity";
import { getGitHubConnection } from "@/lib/github";
import { getOverview } from "@/lib/overview";
import { syncPullRequests } from "@/lib/pull-requests";
import { requireLocalUser } from "@/lib/session";
import { currentWorkspace } from "@/lib/workspaces";

export const metadata: Metadata = { title: "Dashboard · DevCrew" };

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ workspace?: string }>;
}) {
  const user = await requireLocalUser();
  const workspace = await currentWorkspace(user.id, (await searchParams).workspace);
  if (!workspace) redirect("/workspaces/new");

  // Pick up merges and closes made on GitHub before counting.
  const connection = await getGitHubConnection(user.id);
  if (connection) await syncPullRequests(workspace, connection.accessToken);

  const [data, activity] = await Promise.all([getOverview(workspace.id), listActivity(workspace.id, 5)]);
  return (
    <Overview
      workspaceId={workspace.id}
      data={data}
      activity={activity}
      office={<OfficePanel workspaceId={workspace.id} />}
    />
  );
}

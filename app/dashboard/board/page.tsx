import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Board } from "@/components/board/board";
import { listIssues } from "@/lib/issue-queries";
import { requireLocalUser } from "@/lib/session";
import { listWorkspaces } from "@/lib/workspaces";

export const metadata: Metadata = { title: "Board · DevCrew" };

export default async function BoardPage({
  searchParams,
}: {
  searchParams: Promise<{ workspace?: string }>;
}) {
  const user = await requireLocalUser();
  const requested = Number((await searchParams).workspace);
  // The same choice the sidebar makes: the requested workspace, else the newest.
  const rows = await listWorkspaces(user.id);
  const workspace = rows.find((row) => row.id === requested) ?? rows[0];
  if (!workspace) redirect("/workspaces/new");

  return (
    <Board
      // Switching workspace starts the board afresh.
      key={workspace.id}
      workspaceId={workspace.id}
      workspaceName={workspace.name}
      repoFullName={workspace.repoFullName}
      issues={await listIssues(workspace.id)}
    />
  );
}

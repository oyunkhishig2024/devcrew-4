import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MergeButton } from "@/components/pull-requests/merge-button";
import { Badge } from "@/components/ui/badge";
import { formatTime } from "@/lib/agents";
import { getGitHubConnection } from "@/lib/github";
import { listPullRequests, syncPullRequests } from "@/lib/pull-requests";
import { requireLocalUser } from "@/lib/session";
import { listWorkspaces } from "@/lib/workspaces";

export const metadata: Metadata = { title: "Pull requests · DevCrew" };

const STATES = { open: "Open", merged: "Merged", closed: "Closed" } as const;

export default async function PullRequestsPage({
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

  const connection = await getGitHubConnection(user.id);
  if (connection) await syncPullRequests(workspace, connection.accessToken);
  const pulls = await listPullRequests(workspace.id);

  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Pull requests</h1>
        <p className="text-sm text-muted-foreground">Work your agents finished in {workspace.name}.</p>
      </div>
      {pulls.length === 0 ? (
        <p className="rounded-xl border border-dashed bg-card p-4 text-sm text-muted-foreground">
          No pull requests yet. Run a card on the board; one appears here when the Tester passes it.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {pulls.map((pull) => (
            <li key={pull.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card p-4">
              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={pull.state === "open" ? "default" : "secondary"}>{STATES[pull.state]}</Badge>
                  <a href={pull.url} target="_blank" rel="noreferrer" className="text-sm font-medium break-words hover:underline">
                    #{pull.number} {pull.title}
                  </a>
                </div>
                <p className="font-mono text-xs break-all text-muted-foreground">
                  {pull.branch} → {pull.baseBranch}
                </p>
                <p className="text-xs text-muted-foreground">
                  {pull.mergedAt ? `Merged ${formatTime(pull.mergedAt.toISOString())}` : `Opened ${formatTime(pull.createdAt.toISOString())}`}
                </p>
                {pull.state === "open" && pull.mergeError && <p className="text-xs text-destructive">{pull.mergeError}</p>}
              </div>
              {pull.state === "open" && <MergeButton workspaceId={workspace.id} pullId={pull.id} number={pull.number} />}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

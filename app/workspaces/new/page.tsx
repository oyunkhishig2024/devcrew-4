import type { Metadata } from "next";
import Link from "next/link";
import { disconnectGitHubAction } from "@/app/workspaces/actions";
import { CreateWorkspaceForm } from "@/components/workspace/create-workspace-form";
import { GitHubConnectionPanel } from "@/components/workspace/github-connection";
import { GitHubError, getGitHubConnection, isGitHubConfigured, listRepos, type GitHubRepo } from "@/lib/github";
import { requireLocalUser } from "@/lib/session";
import { listWorkspaces } from "@/lib/workspaces";

export const metadata: Metadata = { title: "Create workspace · DevCrew" };

const messages: Record<string, string> = {
  failed: "GitHub wasn't connected. Please try again and approve repository access.",
};

export default async function NewWorkspacePage({
  searchParams,
}: {
  searchParams: Promise<{ github?: string }>;
}) {
  const user = await requireLocalUser();
  const { github } = await searchParams;
  const configured = isGitHubConfigured();
  const [existing, connection] = await Promise.all([
    listWorkspaces(user.id),
    configured ? getGitHubConnection(user.id) : null,
  ]);

  let repos: GitHubRepo[] = [];
  let expired = false;
  let loadError: string | undefined;
  if (connection) {
    try {
      repos = await listRepos(connection.accessToken);
    } catch (error) {
      console.error("Failed to list repositories", error);
      expired = error instanceof GitHubError && error.status === 401;
      if (!expired) loadError = "We couldn't load your repositories. Reload the page to try again.";
    }
  }
  const message = loadError ?? (github && !connection ? messages[github] : undefined);

  return (
    <div className="flex w-full max-w-lg flex-col gap-6 rounded-xl border bg-card p-6 sm:p-8">
      <div className="flex flex-col gap-1.5">
        {existing.length > 0 && (
          <Link href="/workspaces" className="text-sm text-muted-foreground hover:text-foreground">
            ← Back to workspaces
          </Link>
        )}
        <h1 className="text-2xl font-semibold tracking-tight">Create new workspace</h1>
        <p className="text-sm text-muted-foreground">Name it, give it an icon and link a repository.</p>
      </div>

      {message && (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {message}
        </p>
      )}

      <CreateWorkspaceForm
        repos={repos}
        connected={Boolean(connection) && !expired && !loadError}
        github={
          <GitHubConnectionPanel
            configured={configured}
            account={connection ? { login: connection.login } : null}
            expired={expired}
            disconnect={disconnectGitHubAction}
          />
        }
      />
    </div>
  );
}

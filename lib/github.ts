import "server-only";
import { eq } from "drizzle-orm";
import { db, githubConnections } from "@/db";
import { APP_URL } from "@/lib/auth-service";
import { decrypt, encrypt } from "@/lib/crypto";

export const GITHUB_STATE_COOKIE = "devcrew_github_state";

// `repo` lets agents read and push to private and public repositories.
const SCOPE = "repo";
const MAX_REPO_PAGES = 5;
const MAX_ISSUE_PAGES = 10;

export type GitHubRepo = {
  id: string;
  fullName: string;
  url: string;
  defaultBranch: string;
  private: boolean;
  canPush: boolean;
};

export function isGitHubConfigured() {
  return Boolean(
    process.env.GITHUB_CLIENT_ID &&
      process.env.GITHUB_CLIENT_SECRET &&
      process.env.TOKEN_ENCRYPTION_KEY,
  );
}

const redirectUri = () => `${APP_URL}/api/github/callback`;

export function authorizeUrl(state: string) {
  const query = new URLSearchParams({
    client_id: process.env.GITHUB_CLIENT_ID!,
    redirect_uri: redirectUri(),
    scope: SCOPE,
    state,
  });
  return `https://github.com/login/oauth/authorize?${query}`;
}

export class GitHubError extends Error {
  constructor(public status: number) {
    super(`GitHub request failed with status ${status}`);
  }
}

async function githubFetch(path: string, token: string, init?: { method: string; body: unknown }) {
  const response = await fetch(`https://api.github.com${path}`, {
    cache: "no-store",
    method: init?.method,
    body: init ? JSON.stringify(init.body) : undefined,
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${token}`,
      "x-github-api-version": "2022-11-28",
    },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new GitHubError(response.status);
  return response;
}

/** Exchanges the OAuth code and saves the connected account for this user. */
export async function connectGitHub(userId: number, code: string) {
  const response = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    cache: "no-store",
    headers: { accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({
      client_id: process.env.GITHUB_CLIENT_ID,
      client_secret: process.env.GITHUB_CLIENT_SECRET,
      redirect_uri: redirectUri(),
      code,
    }),
  });
  const data: { access_token?: string; scope?: string } = await response.json();
  if (!data.access_token) throw new Error("GitHub did not return an access token.");
  if (!data.scope?.split(",").includes(SCOPE)) throw new Error("Repository access was not granted.");

  const account: { id: number; login: string; avatar_url: string } = await (
    await githubFetch("/user", data.access_token)
  ).json();
  const values = {
    userId,
    githubUserId: String(account.id),
    login: account.login,
    avatarUrl: account.avatar_url,
    accessToken: encrypt(data.access_token),
    updatedAt: new Date(),
  };
  await db
    .insert(githubConnections)
    .values(values)
    .onConflictDoUpdate({ target: githubConnections.userId, set: values });
}

export async function getGitHubConnection(userId: number) {
  const [connection] = await db
    .select()
    .from(githubConnections)
    .where(eq(githubConnections.userId, userId));
  return connection ?? null;
}

/** Removes the stored token and asks GitHub to revoke the app's access. */
export async function disconnectGitHub(userId: number) {
  const connection = await getGitHubConnection(userId);
  if (!connection) return;

  const id = process.env.GITHUB_CLIENT_ID;
  const secret = process.env.GITHUB_CLIENT_SECRET;
  try {
    await fetch(`https://api.github.com/applications/${id}/grant`, {
      method: "DELETE",
      headers: {
        accept: "application/vnd.github+json",
        authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
      },
      body: JSON.stringify({ access_token: decrypt(connection.accessToken) }),
    });
  } catch (error) {
    console.error("Failed to revoke GitHub access", error);
  }
  await db.delete(githubConnections).where(eq(githubConnections.userId, userId));
}

type ApiRepo = {
  id: number;
  full_name: string;
  html_url: string;
  default_branch: string;
  private: boolean;
  archived: boolean;
  disabled: boolean;
  permissions?: { push?: boolean };
};

const toRepo = (repo: ApiRepo): GitHubRepo => ({
  id: String(repo.id),
  fullName: repo.full_name,
  url: repo.html_url,
  defaultBranch: repo.default_branch,
  private: repo.private,
  canPush: Boolean(repo.permissions?.push) && !repo.archived && !repo.disabled,
});

/** Repositories agents could push to, most recently pushed first. */
export async function listRepos(encryptedToken: string) {
  const token = decrypt(encryptedToken);
  const repos: GitHubRepo[] = [];
  for (let page = 1; page <= MAX_REPO_PAGES; page++) {
    const response = await githubFetch(`/user/repos?sort=pushed&per_page=100&page=${page}`, token);
    const batch: ApiRepo[] = await response.json();
    repos.push(...batch.map(toRepo).filter((repo) => repo.canPush));
    if (batch.length < 100) break;
  }
  return repos;
}

export async function getRepo(encryptedToken: string, repoId: string) {
  const response = await githubFetch(`/repositories/${repoId}`, decrypt(encryptedToken));
  return toRepo(await response.json());
}

export type GitHubIssue = {
  number: number;
  title: string;
  body: string;
  url: string;
  state: "open" | "closed";
  labels: string[];
};

type ApiIssue = {
  number: number;
  title: string;
  body: string | null;
  html_url: string;
  state: "open" | "closed";
  labels: (string | { name?: string })[];
  pull_request?: unknown;
};

/** Open and closed issues, newest first. `complete` is false if there were too many to read. */
export async function listRepoIssues(encryptedToken: string, repoId: string) {
  const token = decrypt(encryptedToken);
  const issues = new Map<number, GitHubIssue>();
  for (let page = 1; page <= MAX_ISSUE_PAGES; page++) {
    const response = await githubFetch(`/repositories/${repoId}/issues?state=all&per_page=100&page=${page}`, token);
    const batch: ApiIssue[] = await response.json();
    for (const issue of batch) {
      // GitHub lists pull requests as issues too.
      if (issue.pull_request) continue;
      issues.set(issue.number, {
        number: issue.number,
        title: issue.title,
        body: issue.body ?? "",
        url: issue.html_url,
        state: issue.state,
        labels: issue.labels.map((label) => (typeof label === "string" ? label : (label.name ?? ""))).filter(Boolean),
      });
    }
    if (batch.length < 100) return { issues: [...issues.values()], complete: true };
  }
  return { issues: [...issues.values()], complete: false };
}

const githubJson = async <T>(path: string, token: string, init?: { method: string; body: unknown }) =>
  (await (await githubFetch(path, token, init)).json()) as T;

const ref = (name: string) => name.split("/").map(encodeURIComponent).join("/");

/** How far `head` is ahead of `base`, its tip commit and the files it changes. Null if either is missing. */
export async function compareBranches(encryptedToken: string, repoId: string, base: string, head: string) {
  const token = decrypt(encryptedToken);
  try {
    const data = await githubJson<{ ahead_by: number; files?: { filename: string }[]; merge_base_commit: { sha: string } }>(
      `/repositories/${repoId}/compare/${ref(base)}...${ref(head)}`,
      token,
    );
    const tip = await githubJson<{ sha: string }>(`/repositories/${repoId}/commits/${ref(head)}`, token);
    return {
      aheadBy: data.ahead_by,
      headSha: tip.sha,
      mergeBase: data.merge_base_commit.sha,
      files: (data.files ?? []).map((file) => file.filename),
    };
  } catch (error) {
    if (error instanceof GitHubError && error.status === 404) return null;
    throw error;
  }
}

export type PullRequestState = {
  number: number;
  url: string;
  state: "open" | "closed";
  merged: boolean;
  /** Null while GitHub is still working it out. */
  mergeable: boolean | null;
  headSha: string;
};

type ApiPull = { number: number; html_url: string; state: "open" | "closed"; merged?: boolean; mergeable?: boolean | null; head: { sha: string } };

const toPull = (pull: ApiPull): PullRequestState => ({
  number: pull.number,
  url: pull.html_url,
  state: pull.state,
  merged: Boolean(pull.merged),
  mergeable: pull.mergeable ?? null,
  headSha: pull.head.sha,
});

export async function getPullRequest(encryptedToken: string, repoId: string, number: number) {
  return toPull(await githubJson<ApiPull>(`/repositories/${repoId}/pulls/${number}`, decrypt(encryptedToken)));
}

/** Opens a pull request, or returns the open one the branch already has. */
export async function createPullRequest(
  encryptedToken: string,
  repo: { id: string; fullName: string },
  input: { head: string; base: string; title: string; body: string },
) {
  const token = decrypt(encryptedToken);
  try {
    return toPull(await githubJson<ApiPull>(`/repositories/${repo.id}/pulls`, token, { method: "POST", body: input }));
  } catch (error) {
    if (!(error instanceof GitHubError) || error.status !== 422) throw error;
    const owner = repo.fullName.split("/")[0];
    const open = await githubJson<ApiPull[]>(
      `/repositories/${repo.id}/pulls?state=open&head=${encodeURIComponent(`${owner}:${input.head}`)}`,
      token,
    );
    if (!open[0]) throw error;
    return toPull(open[0]);
  }
}

/** Merges only if the branch is still at `sha`. */
export async function mergeGitHubPullRequest(encryptedToken: string, repoId: string, number: number, sha: string) {
  await githubFetch(`/repositories/${repoId}/pulls/${number}/merge`, decrypt(encryptedToken), { method: "PUT", body: { sha } });
}

/** CI results for one commit, from check runs and older commit statuses. */
export async function commitChecks(encryptedToken: string, repoId: string, sha: string) {
  const token = decrypt(encryptedToken);
  const { check_runs } = await githubJson<{
    check_runs: { name: string; status: string; conclusion: string | null; html_url: string; output?: { title?: string | null; summary?: string | null } }[];
  }>(`/repositories/${repoId}/commits/${sha}/check-runs?per_page=100`, token);
  const { statuses } = await githubJson<{ statuses: { context: string; state: string; description: string | null; target_url: string | null }[] }>(
    `/repositories/${repoId}/commits/${sha}/status?per_page=100`,
    token,
  );

  const bad = ["failure", "timed_out", "cancelled", "action_required", "startup_failure"];
  const pending = check_runs.some((run) => run.status !== "completed") || statuses.some((status) => status.state === "pending");
  const failures = [
    ...check_runs
      .filter((run) => bad.includes(run.conclusion ?? ""))
      .map((run) => `${run.name}: ${run.conclusion}. ${run.output?.title ?? ""} ${run.output?.summary?.slice(0, 300) ?? ""} ${run.html_url}`),
    ...statuses
      .filter((status) => status.state === "failure" || status.state === "error")
      .map((status) => `${status.context}: ${status.state}. ${status.description ?? ""} ${status.target_url ?? ""}`),
  ];
  return { pending, failures };
}

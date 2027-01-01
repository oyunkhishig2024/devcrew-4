import { sql } from "drizzle-orm";
import { boolean, date, index, integer, jsonb, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import type { AgentKey, SwitchFinding, TrustCheck } from "../lib/agents";
import type { RunResult, RunStatus, RunTask } from "../lib/pipeline/types";
import type { IssuePriority, IssueStatus, IssueType } from "../lib/issues";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: text("name"),
  email: text("email").notNull().unique(),
  // ID of the user in the auth service.
  authId: text("auth_id").unique(),
  image: text("image"),
  emailVerified: boolean("email_verified").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  lastSignInAt: timestamp("last_sign_in_at"),
});

export const posts = pgTable("posts", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  content: text("content"),
  authorId: serial("author_id").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/** The GitHub account a user has connected. One per user. */
export const githubConnections = pgTable("github_connections", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
  githubUserId: text("github_user_id").notNull(),
  login: text("login").notNull(),
  avatarUrl: text("avatar_url"),
  // Encrypted with lib/crypto.ts. Never send to the browser.
  accessToken: text("access_token").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

/** A workspace has exactly one GitHub repository, which agents work on. */
export const workspaces = pgTable(
  "workspaces",
  {
    id: serial("id").primaryKey(),
    ownerId: integer("owner_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    // A preset key from lib/workspace-icons.ts, ignored when iconKey is set.
    icon: text("icon").notNull(),
    // Object storage key of an uploaded icon.
    iconKey: text("icon_key"),
    repoId: text("repo_id").notNull(),
    repoFullName: text("repo_full_name").notNull(),
    repoUrl: text("repo_url").notNull(),
    repoDefaultBranch: text("repo_default_branch").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [index("workspaces_owner_id_idx").on(table.ownerId)],
);

/** A card on a workspace's Kanban board. Allowed values live in lib/issues.ts. */
export const issues = pgTable(
  "issues",
  {
    id: serial("id").primaryKey(),
    workspaceId: integer("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
    type: text("type").$type<IssueType>().notNull(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    status: text("status").$type<IssueStatus>().notNull(),
    priority: text("priority").$type<IssuePriority>().notNull(),
    assignee: text("assignee"),
    labels: text("labels").array().notNull().default([]),
    dueDate: date("due_date", { mode: "string" }),
    // Order within a status column, starting at 0.
    position: integer("position").notNull(),
    // Set for cards copied from GitHub, which owns their title, description and labels.
    githubNumber: integer("github_number"),
    githubUrl: text("github_url"),
    githubState: text("github_state").$type<"open" | "closed">(),
    // A deleted GitHub card is only hidden, so the next sync doesn't bring it back.
    hidden: boolean("hidden").notNull().default(false),
    // The branch agents work on for this card.
    branch: text("branch"),
    // What the pipeline last needs the user to know, such as why it stopped.
    agentNote: text("agent_note"),
    // How many failed merges led to this card. Auto pickup stops at 2.
    followUpDepth: integer("follow_up_depth").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("issues_workspace_id_idx").on(table.workspaceId),
    uniqueIndex("issues_workspace_github_number_idx").on(table.workspaceId, table.githubNumber),
  ],
);

/** A workspace's AI agent. Defaults live in lib/agents.ts. */
export const agents = pgTable(
  "agents",
  {
    id: serial("id").primaryKey(),
    workspaceId: integer("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
    key: text("key").$type<AgentKey>().notNull(),
    description: text("description").notNull(),
    instructions: text("instructions").notNull(),
    skills: text("skills").array().notNull(),
    model: text("model").notNull(),
    budgetCents: integer("budget_cents").notNull(),
    // Model requests allowed per task. Null uses the default for the role.
    maxTurns: integer("max_turns"),
    // This agent in the user's Claude account, and a hash of what it was created from.
    anthropicAgentId: text("anthropic_agent_id"),
    anthropicConfigHash: text("anthropic_config_hash"),
    enabled: boolean("enabled").notNull().default(true),
    trustScore: integer("trust_score").notNull(),
    trustChecks: jsonb("trust_checks").$type<TrustCheck[]>().notNull(),
    trustScannedAt: timestamp("trust_scanned_at").defaultNow().notNull(),
    configUpdatedAt: timestamp("config_updated_at").defaultNow().notNull(),
    // Set by a SwitchAgent code scan. Null until the first one succeeds.
    switchScore: integer("switch_score"),
    switchFindings: jsonb("switch_findings").$type<SwitchFinding[]>(),
    switchScannedAt: timestamp("switch_scanned_at"),
    // This agent's id in the user's SwitchAgent workspace, and its assigned evaluation.
    switchAgentId: text("switch_agent_id"),
    switchEvaluationId: text("switch_evaluation_id"),
    switchCostMicros: integer("switch_cost_micros"),
  },
  (table) => [uniqueIndex("agents_workspace_key_idx").on(table.workspaceId, table.key)],
);

/** Something an agent did. Spending is the sum of `costMicros` (millionths of a dollar). */
export const agentActivity = pgTable(
  "agent_activity",
  {
    id: serial("id").primaryKey(),
    agentId: integer("agent_id").notNull().references(() => agents.id, { onDelete: "cascade" }),
    type: text("type").$type<"config" | "scan" | "model" | "run">().notNull(),
    title: text("title").notNull(),
    detail: text("detail").notNull().default(""),
    costMicros: integer("cost_micros").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("agent_activity_agent_id_idx").on(table.agentId, table.createdAt)],
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Post = typeof posts.$inferSelect;
export type NewPost = typeof posts.$inferInsert;
export type GitHubConnection = typeof githubConnections.$inferSelect;
export type Workspace = typeof workspaces.$inferSelect;

/** The Anthropic key a user added. Encrypted with lib/crypto.ts; never sent to the browser. */
export const anthropicKeys = pgTable("anthropic_keys", {
  // The Managed Agents environment created with this key.
  environmentId: text("environment_id"),
  userId: integer("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  encryptedKey: text("encrypted_key").notNull(),
  lastFour: text("last_four").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

/** One SwitchAgent code scan, run as a CloudHike background job. */
export const agentScans = pgTable(
  "agent_scans",
  {
    id: serial("id").primaryKey(),
    workspaceId: integer("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    agentIds: integer("agent_ids").array().notNull(),
    status: text("status").$type<"queued" | "running" | "succeeded" | "failed">().notNull().default("queued"),
    jobId: text("job_id"),
    // The Switch evaluation run, once it has been triggered.
    runId: text("run_id"),
    // SHA-256 of the one-time token the job must present.
    tokenHash: text("token_hash").notNull(),
    error: text("error"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    finishedAt: timestamp("finished_at"),
  },
  (table) => [index("agent_scans_workspace_id_idx").on(table.workspaceId, table.createdAt)],
);

/** The SwitchAgent key a user connected. Encrypted with lib/crypto.ts; never sent to the browser. */
export const switchKeys = pgTable("switch_keys", {
  userId: integer("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  encryptedKey: text("encrypted_key").notNull(),
  lastFour: text("last_four").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

/** How a workspace's pipeline behaves. A missing row means both are off. */
export const workspaceSettings = pgTable("workspace_settings", {
  workspaceId: integer("workspace_id").primaryKey().references(() => workspaces.id, { onDelete: "cascade" }),
  autoRun: boolean("auto_run").notNull().default(false),
  autoMerge: boolean("auto_merge").notNull().default(false),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

/** One agent working on one card: a single Claude Managed Agents session. */
export const agentRuns = pgTable(
  "agent_runs",
  {
    id: serial("id").primaryKey(),
    workspaceId: integer("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
    issueId: integer("issue_id").notNull().references(() => issues.id, { onDelete: "cascade" }),
    agentKey: text("agent_key").$type<AgentKey>().notNull(),
    status: text("status").$type<RunStatus>().notNull().default("queued"),
    task: jsonb("task").$type<RunTask>().notNull(),
    result: jsonb("result").$type<RunResult>(),
    error: text("error"),
    sessionId: text("session_id"),
    turns: integer("turns").notNull().default(0),
    maxTurns: integer("max_turns").notNull(),
    costMicros: integer("cost_micros").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    startedAt: timestamp("started_at"),
    finishedAt: timestamp("finished_at"),
  },
  (table) => [
    index("agent_runs_workspace_id_idx").on(table.workspaceId, table.createdAt),
    // One agent at a time per card.
    uniqueIndex("agent_runs_active_issue_idx").on(table.issueId).where(sql`${table.status} in ('queued', 'running')`),
  ],
);

/** A pull request the pipeline opened. */
export const pullRequests = pgTable(
  "pull_requests",
  {
    id: serial("id").primaryKey(),
    workspaceId: integer("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
    issueId: integer("issue_id").references(() => issues.id, { onDelete: "set null" }),
    number: integer("number").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    url: text("url").notNull(),
    branch: text("branch").notNull(),
    baseBranch: text("base_branch").notNull(),
    // The commit the Tester passed. Auto merge only merges this one.
    headSha: text("head_sha").notNull(),
    state: text("state").$type<"open" | "merged" | "closed">().notNull().default("open"),
    mergeError: text("merge_error"),
    // The To do card created for a conflict or failed build.
    followUpIssueId: integer("follow_up_issue_id").references(() => issues.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
    mergedAt: timestamp("merged_at"),
  },
  (table) => [uniqueIndex("pull_requests_workspace_number_idx").on(table.workspaceId, table.number)],
);

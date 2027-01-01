-- Agent pipeline on Claude. Adds tables and columns, and moves agents to Claude models.
-- The old openai_keys table is no longer read. Drop it yourself when you are sure:
--   DROP TABLE openai_keys;
BEGIN;

CREATE TABLE IF NOT EXISTS anthropic_keys (
  user_id integer PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  environment_id text,
  encrypted_key text NOT NULL,
  last_four text NOT NULL,
  updated_at timestamp NOT NULL DEFAULT now()
);

ALTER TABLE issues ADD COLUMN IF NOT EXISTS branch text;
ALTER TABLE issues ADD COLUMN IF NOT EXISTS agent_note text;
ALTER TABLE issues ADD COLUMN IF NOT EXISTS follow_up_depth integer NOT NULL DEFAULT 0;

ALTER TABLE agents ADD COLUMN IF NOT EXISTS max_turns integer;
ALTER TABLE agents ADD COLUMN IF NOT EXISTS anthropic_agent_id text;
ALTER TABLE agents ADD COLUMN IF NOT EXISTS anthropic_config_hash text;

CREATE TABLE IF NOT EXISTS workspace_settings (
  workspace_id integer PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
  auto_run boolean NOT NULL DEFAULT false,
  auto_merge boolean NOT NULL DEFAULT false,
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS agent_runs (
  id serial PRIMARY KEY,
  workspace_id integer NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  issue_id integer NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
  agent_key text NOT NULL,
  status text NOT NULL DEFAULT 'queued',
  task jsonb NOT NULL,
  result jsonb,
  error text,
  session_id text,
  turns integer NOT NULL DEFAULT 0,
  max_turns integer NOT NULL,
  cost_micros integer NOT NULL DEFAULT 0,
  created_at timestamp NOT NULL DEFAULT now(),
  started_at timestamp,
  finished_at timestamp
);
CREATE INDEX IF NOT EXISTS agent_runs_workspace_id_idx ON agent_runs (workspace_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS agent_runs_active_issue_idx ON agent_runs (issue_id) WHERE status IN ('queued', 'running');

CREATE TABLE IF NOT EXISTS pull_requests (
  id serial PRIMARY KEY,
  workspace_id integer NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  issue_id integer REFERENCES issues(id) ON DELETE SET NULL,
  number integer NOT NULL,
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  url text NOT NULL,
  branch text NOT NULL,
  base_branch text NOT NULL,
  head_sha text NOT NULL,
  state text NOT NULL DEFAULT 'open',
  merge_error text,
  follow_up_issue_id integer REFERENCES issues(id) ON DELETE SET NULL,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now(),
  merged_at timestamp
);
CREATE UNIQUE INDEX IF NOT EXISTS pull_requests_workspace_number_idx ON pull_requests (workspace_id, number);

-- Saved agents still name GPT models and OpenAI activity.
UPDATE agents SET model = 'claude-opus-5-6' WHERE model LIKE 'gpt-%';
UPDATE agent_activity SET type = 'model' WHERE type = 'openai';

COMMIT;

-- Additive only: two new tables and three nullable columns.
CREATE TABLE IF NOT EXISTS openai_keys (
  user_id integer PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  encrypted_key text NOT NULL,
  last_four text NOT NULL,
  updated_at timestamp NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS agent_scans (
  id serial PRIMARY KEY,
  workspace_id integer NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  agent_ids integer[] NOT NULL,
  status text NOT NULL DEFAULT 'queued',
  job_id text,
  token_hash text NOT NULL,
  error text,
  created_at timestamp NOT NULL DEFAULT now(),
  finished_at timestamp
);
CREATE INDEX IF NOT EXISTS agent_scans_workspace_id_idx ON agent_scans (workspace_id, created_at);
ALTER TABLE agents ADD COLUMN IF NOT EXISTS switch_score integer;
ALTER TABLE agents ADD COLUMN IF NOT EXISTS switch_findings jsonb;
ALTER TABLE agents ADD COLUMN IF NOT EXISTS switch_scanned_at timestamp;
CREATE TABLE IF NOT EXISTS switch_keys (
  user_id integer PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  encrypted_key text NOT NULL,
  last_four text NOT NULL,
  updated_at timestamp NOT NULL DEFAULT now()
);
ALTER TABLE agents ADD COLUMN IF NOT EXISTS switch_agent_id text;
ALTER TABLE agents ADD COLUMN IF NOT EXISTS switch_evaluation_id text;
ALTER TABLE agents ADD COLUMN IF NOT EXISTS switch_cost_micros integer;
ALTER TABLE agent_scans ADD COLUMN IF NOT EXISTS run_id text;

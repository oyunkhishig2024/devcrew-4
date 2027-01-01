// Values stored with agent runs. No server imports, so the schema and the browser can use them.
import type { AgentKey } from "@/lib/agents";

export type RunStatus = "queued" | "running" | "succeeded" | "failed" | "stopped";

export type Brief = {
  summary: string;
  instructions: string;
  acceptanceCriteria: string[];
};

/** What a run is given beyond the card itself. */
export type RunTask = {
  /** Null until the Developer has somewhere to work. */
  branch: string | null;
  brief?: Brief;
  /** Why the Reviewer or Tester sent the work back. */
  feedback?: string;
  /** How many times the work has been sent back. */
  round: number;
};

export type RunResult =
  | ({ kind: "brief"; assignee: "developer" | "reviewer" | "tester" | "needs_human"; reason: string } & Brief)
  | { kind: "work"; summary: string }
  | { kind: "verdict"; verdict: "pass" | "fail"; summary: string; findings: string[]; prTitle?: string; prBody?: string };

/** What the board shows about the latest run on a card. */
export type RunView = {
  id: number;
  agentKey: AgentKey;
  status: RunStatus;
  turns: number;
  maxTurns: number;
};

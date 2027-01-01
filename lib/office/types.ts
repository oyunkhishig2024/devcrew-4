// The live office, as the browser sees it. No server imports.
import type { AgentKey, AgentStatus, ModelId } from "@/lib/agents";

export type OfficeSeat = {
  agent: AgentKey;
  label: string;
  /** Top-left corner and size, in the office image's own pixels. */
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  /** Typing animation frames, in order. The first is also the resting pose. */
  frames: string[];
};

export type OfficeScene = { width: number; height: number; background: string; seats: OfficeSeat[] };

export type OfficeStatus = AgentStatus | "queued";

export type OfficeAgent = {
  key: AgentKey;
  status: OfficeStatus;
  description: string;
  model: ModelId;
  budgetCents: number;
  spentMicros: number;
  /** The run in progress, else the next one waiting. */
  task: {
    issueId: number;
    title: string;
    turns: number;
    maxTurns: number;
    /** ISO timestamp. Null while queued. */
    startedAt: string | null;
  } | null;
  /** Runs waiting behind `task`. */
  waiting: number;
  lastActivity: { title: string; detail: string; at: string } | null;
};

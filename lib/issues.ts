// Board values shared by the server and the browser.
import type { Tone } from "@/components/dashboard/nav";
import type { RunView } from "@/lib/pipeline/types";

export const ISSUE_STATUSES = ["todo", "in_development", "in_review", "testing", "done"] as const;
export const ISSUE_TYPES = ["feature", "bug", "issue"] as const;
export const ISSUE_PRIORITIES = ["low", "medium", "high", "urgent"] as const;

export type IssueStatus = (typeof ISSUE_STATUSES)[number];
export type IssueType = (typeof ISSUE_TYPES)[number];
export type IssuePriority = (typeof ISSUE_PRIORITIES)[number];

export const STATUS_META: Record<IssueStatus, { label: string; tone: Tone }> = {
  todo: { label: "To do", tone: "violet" },
  in_development: { label: "In development", tone: "sky" },
  in_review: { label: "In review", tone: "amber" },
  testing: { label: "Testing", tone: "rose" },
  done: { label: "Done", tone: "emerald" },
};

export const TYPE_META: Record<IssueType, { label: string; tone: Tone }> = {
  feature: { label: "Feature", tone: "violet" },
  bug: { label: "Bug", tone: "rose" },
  issue: { label: "Issue", tone: "sky" },
};

export const PRIORITY_META: Record<IssuePriority, { label: string; tone: Tone }> = {
  low: { label: "Low", tone: "emerald" },
  medium: { label: "Medium", tone: "sky" },
  high: { label: "High", tone: "amber" },
  urgent: { label: "Urgent", tone: "rose" },
};

export const MAX_TITLE_LENGTH = 120;
export const MAX_DESCRIPTION_LENGTH = 2000;
export const MAX_LABELS = 5;
export const MAX_LABEL_LENGTH = 24;

/** What the form collects. */
export type IssueInput = {
  type: IssueType;
  title: string;
  description: string;
  status: IssueStatus;
  priority: IssuePriority;
  labels: string[];
  dueDate: string | null;
};

/** A card as the browser sees it. */
export type BoardIssue = IssueInput & {
  id: number;
  assignee: string | null;
  githubNumber: number | null;
  githubUrl: string | null;
  agentNote: string | null;
  /** The latest agent run on this card. */
  run: RunView | null;
  /** The open pull request holding this card's work. */
  pr: { number: number; url: string; failed: boolean } | null;
};

// What happens after an agent finishes. Pure, so it can be tested on its own.
import type { AgentKey } from "@/lib/agents";
import type { RunResult, RunTask } from "@/lib/pipeline/types";

/** Times the Reviewer or Tester may send work back before a person has to look. */
export const MAX_REWORK = 2;

export const STAGE_STATUS = {
  analyst: "in_development",
  developer: "in_development",
  reviewer: "in_review",
  tester: "testing",
} as const;

export type Next =
  | { type: "run"; agent: AgentKey; task: RunTask }
  | { type: "open_pr"; title: string; body: string }
  | { type: "done"; note: string }
  | { type: "stop"; note: string };

export function nextStep(agent: AgentKey, result: RunResult, task: RunTask, cardBranch: string): Next {
  if (result.kind === "brief") {
    const { summary, instructions, acceptanceCriteria, assignee, reason } = result;
    if (assignee === "needs_human") return { type: "stop", note: `The Analyst needs your input: ${reason}` };
    const brief = { summary, instructions, acceptanceCriteria };
    const branch = assignee === "developer" ? (task.branch ?? cardBranch) : task.branch;
    return { type: "run", agent: assignee, task: { ...task, brief, branch } };
  }

  if (result.kind === "work") {
    return { type: "run", agent: "reviewer", task: { ...task, feedback: undefined } };
  }

  if (result.verdict === "fail") {
    const feedback = [result.summary, ...result.findings.map((finding) => `- ${finding}`)].join("\n");
    if (task.round >= MAX_REWORK) {
      return { type: "stop", note: `Sent back ${MAX_REWORK} times and still not passing.\n${feedback}` };
    }
    return {
      type: "run",
      agent: "developer",
      task: { ...task, feedback, round: task.round + 1, branch: task.branch ?? cardBranch },
    };
  }

  if (agent === "reviewer") return { type: "run", agent: "tester", task };
  // A check of existing code that passes has nothing to merge.
  if (!task.branch) return { type: "done", note: result.summary };
  return { type: "open_pr", title: result.prTitle ?? "", body: result.prBody ?? result.summary };
}

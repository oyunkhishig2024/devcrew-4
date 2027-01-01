import type { OfficeStatus } from "@/lib/office/types";
import { STATUS_LABELS } from "@/lib/agents";

export const OFFICE_STATUS: Record<OfficeStatus, { label: string; dot: string }> = {
  working: { label: STATUS_LABELS.working, dot: "bg-emerald-500" },
  queued: { label: "Queued", dot: "bg-sky-500" },
  idle: { label: STATUS_LABELS.idle, dot: "bg-slate-400" },
  paused: { label: STATUS_LABELS.paused, dot: "bg-amber-500" },
  over_budget: { label: STATUS_LABELS.over_budget, dot: "bg-red-500" },
};

import { BugIcon, CircleDotIcon, SparklesIcon, type LucideIcon } from "lucide-react";
import type { IssueType } from "@/lib/issues";

export const TYPE_ICONS: Record<IssueType, LucideIcon> = {
  feature: SparklesIcon,
  bug: BugIcon,
  issue: CircleDotIcon,
};

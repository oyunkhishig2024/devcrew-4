"use client";

import { useSearchParams } from "next/navigation";
import type { WorkspaceSummary } from "@/components/dashboard/types";

/**
 * The workspace named in `?workspace=`, falling back to the newest one, which is
 * what the dashboard pages do on the server. `href` keeps that choice in links.
 */
export function useActiveWorkspace(workspaces: WorkspaceSummary[]) {
  const requested = Number(useSearchParams().get("workspace"));
  const active = workspaces.find((workspace) => workspace.id === requested) ?? workspaces[0];
  const href = (path: string) => `${path}?workspace=${active.id}`;
  return { active, href };
}

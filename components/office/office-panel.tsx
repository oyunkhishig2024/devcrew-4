import "server-only";
import { Building2Icon } from "lucide-react";
import { Panel } from "@/components/dashboard/panel";
import { LiveOffice } from "@/components/office/live-office";
import { getOfficeScene } from "@/lib/office/scene";
import { getOfficeAgents } from "@/lib/office/status";

/** The live office, ready to drop into a page. Callers must first check that the user owns the workspace. */
export async function OfficePanel({ workspaceId }: { workspaceId: number }) {
  const [scene, agents] = await Promise.all([getOfficeScene(), getOfficeAgents(workspaceId)]);
  return (
    <Panel title="Live agent office" icon={Building2Icon} tone="emerald">
      <LiveOffice key={workspaceId} workspaceId={workspaceId} scene={scene} initialAgents={agents} />
    </Panel>
  );
}

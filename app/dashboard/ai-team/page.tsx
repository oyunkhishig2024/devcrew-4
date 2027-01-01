import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AgentTeam } from "@/components/agents/agent-team";
import { ConnectSwitchCard } from "@/components/agents/connect-switch-card";
import { OfficePanel } from "@/components/office/office-panel";
import { listAgents } from "@/lib/agent-queries";
import { publicUrl } from "@/lib/switch-scan/service";
import { requireLocalUser } from "@/lib/session";
import { getAnthropicKeyHint, getSwitchKey, getSwitchKeyHint } from "@/lib/user-keys";
import { listWorkspaces } from "@/lib/workspaces";

export const metadata: Metadata = { title: "AI team · DevCrew" };

export default async function AiTeamPage({
  searchParams,
}: {
  searchParams: Promise<{ workspace?: string }>;
}) {
  const user = await requireLocalUser();
  const requested = Number((await searchParams).workspace);
  // The same choice the sidebar makes: the requested workspace, else the newest.
  const rows = await listWorkspaces(user.id);
  const workspace = rows.find((row) => row.id === requested) ?? rows[0];
  if (!workspace) redirect("/workspaces/new");

  const agents = await listAgents(workspace.id, await getSwitchKey(user.id));
  return (
    <AgentTeam key={workspace.id} workspaceId={workspace.id} agents={agents} office={<OfficePanel workspaceId={workspace.id} />}>
      <ConnectSwitchCard
        workspaceId={workspace.id}
        lastFour={await getSwitchKeyHint(user.id)}
        needsAnthropicKey={!(await getAnthropicKeyHint(user.id))}
        needsPublicUrl={!publicUrl()}
        agents={agents}
      />
    </AgentTeam>
  );
}

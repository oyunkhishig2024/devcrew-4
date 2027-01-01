import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FolderCogIcon, KeyRoundIcon, UserRoundCogIcon, WorkflowIcon } from "lucide-react";
import { IconTile } from "@/components/dashboard/icon-tile";
import { AnthropicKeyForm } from "@/components/settings/anthropic-key-form";
import { AutomationForm } from "@/components/settings/automation-form";
import { getPipelineSettings } from "@/lib/pipeline/settings";
import { requireLocalUser } from "@/lib/session";
import { getAnthropicKeyHint } from "@/lib/user-keys";
import { getWorkspace, listWorkspaces } from "@/lib/workspaces";

export const metadata: Metadata = { title: "Settings · DevCrew" };

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ workspace?: string }>;
}) {
  const user = await requireLocalUser();
  const { workspace: requested } = await searchParams;
  const workspace =
    (await getWorkspace(user.id, Number(requested))) ?? (await listWorkspaces(user.id))[0];
  if (!workspace) redirect("/workspaces/new");

  const sections = [
    {
      id: "account",
      title: "Account",
      icon: UserRoundCogIcon,
      tone: "violet" as const,
      rows: [
        ["Name", user.name || "Not set"],
        ["Email", user.email],
      ],
    },
    {
      id: "workspace",
      title: "Workspace",
      icon: FolderCogIcon,
      tone: "sky" as const,
      rows: [
        ["Name", workspace.name],
        ["Repository", workspace.repoFullName],
        ["Default branch", workspace.repoDefaultBranch],
      ],
    },
  ];

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
      {sections.map((section) => (
        <section
          key={section.id}
          id={section.id}
          className="flex scroll-mt-20 flex-col gap-4 rounded-2xl border bg-card p-6"
        >
          <div className="flex items-center gap-3">
            <IconTile icon={section.icon} tone={section.tone} />
            <h2 className="font-semibold">{section.title}</h2>
          </div>
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
            {section.rows.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="break-all">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
      <section id="api-key" className="flex scroll-mt-20 flex-col gap-4 rounded-2xl border bg-card p-6">
        <div className="flex items-center gap-3">
          <IconTile icon={KeyRoundIcon} tone="emerald" />
          <h2 className="font-semibold">Anthropic API key</h2>
        </div>
        <AnthropicKeyForm workspaceId={workspace.id} lastFour={await getAnthropicKeyHint(user.id)} />
      </section>
      <section id="automation" className="flex scroll-mt-20 flex-col gap-4 rounded-2xl border bg-card p-6">
        <div className="flex items-center gap-3">
          <IconTile icon={WorkflowIcon} tone="amber" />
          <h2 className="font-semibold">Automation</h2>
        </div>
        <AutomationForm key={workspace.id} workspaceId={workspace.id} settings={await getPipelineSettings(workspace.id)} />
      </section>
    </>
  );
}

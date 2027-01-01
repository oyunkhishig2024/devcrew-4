"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BotIcon, ShieldCheckIcon, WalletIcon } from "lucide-react";
import { ActivitySheet } from "@/components/agents/activity-sheet";
import { AgentCard } from "@/components/agents/agent-card";
import { ConfigureDialog } from "@/components/agents/configure-dialog";
import { IconTile } from "@/components/dashboard/icon-tile";
import { formatUsd, type AgentView } from "@/lib/agents";
import { cn } from "@/lib/utils";

export function AgentTeam({
  workspaceId,
  agents,
  office,
  children,
}: {
  workspaceId: number;
  agents: AgentView[];
  office: React.ReactNode;
  children?: React.ReactNode;
}) {
  // `open` is separate, so the content stays in place while a panel animates closed.
  const [panel, setPanel] = useState<{ kind: "configure" | "activity"; id: number; open: boolean; visit: number }>();
  const show = (kind: "configure" | "activity", id: number) =>
    setPanel((current) => ({ kind, id, open: true, visit: (current?.visit ?? 0) + 1 }));
  const close = () => setPanel((current) => current && { ...current, open: false });
  const selected = agents.find((agent) => agent.id === panel?.id);

  const active = agents.filter((agent) => agent.enabled).length;
  const scores = agents.flatMap((a) => (a.trustScore === null ? [] : [a.trustScore]));
  const trust = scores.length ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length) : null;
  const spent = agents.reduce((sum, a) => sum + a.spentMicros, 0) / 1_000_000;
  const budget = agents.reduce((sum, a) => sum + a.budgetCents, 0) / 100;
  const stale = agents.filter((agent) => agent.trustStale).length;
  const scanning = agents.filter((agent) => agent.scanning).length;

  // Picks up scores as the background scan finishes.
  const router = useRouter();
  useEffect(() => {
    if (!scanning) return;
    const timer = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(timer);
  }, [scanning, router]);

  const stats = [
    { label: "Active agents", value: `${active}`, hint: `of ${agents.length} agents`, icon: BotIcon, tone: "violet" as const },
    {
      label: "Switch Trust Score",
      value: trust === null ? "–" : `${trust}/100`,
      hint: scanning
        ? `Scanning ${scanning}…`
        : stale
          ? `${stale} need a new scan`
          : scores.length
            ? `Average of ${scores.length} scanned`
            : "Not scanned yet",
      icon: ShieldCheckIcon,
      tone: "emerald" as const,
    },
    { label: "Monthly spending", value: formatUsd(spent), hint: `of ${formatUsd(budget)} budget`, icon: WalletIcon, tone: "amber" as const },
  ];

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">AI team</h1>

      {children}

      <ul className="grid gap-4 sm:grid-cols-3">
        {stats.map((stat) => (
          <li key={stat.label} className={cn("flex items-start justify-between gap-3 rounded-2xl border bg-card bg-linear-to-br from-(--tone)/12 to-transparent p-5", `tone-${stat.tone}`)}>
            <div className="flex flex-col gap-1">
              <span className="text-sm text-muted-foreground">{stat.label}</span>
              <span className="text-3xl font-semibold tracking-tight">{stat.value}</span>
              <span className="text-xs text-muted-foreground">{stat.hint}</span>
            </div>
            <IconTile icon={stat.icon} tone={stat.tone} className="size-11" />
          </li>
        ))}
      </ul>

      <section aria-labelledby="agents-heading" className="flex flex-col gap-3">
        <h2 id="agents-heading" className="text-sm font-medium">Agents</h2>
        <ul className="grid gap-4 md:grid-cols-2">
          {agents.map((agent) => (
            <AgentCard key={agent.id} workspaceId={workspaceId} agent={agent} onConfigure={() => show("configure", agent.id)} onActivity={() => show("activity", agent.id)} />
          ))}
        </ul>
      </section>

      {office}

      <ConfigureDialog
        // Each visit starts from the saved values.
        key={panel?.visit}
        workspaceId={workspaceId}
        agent={selected}
        open={panel?.kind === "configure" && panel.open}
        onClose={close}
      />
      <ActivitySheet agent={selected} open={panel?.kind === "activity" && panel.open} onClose={close} />
    </>
  );
}

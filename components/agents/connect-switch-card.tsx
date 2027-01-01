"use client";

import { useState, useTransition } from "react";
import { InfoIcon, KeyRoundIcon, ShieldCheckIcon, UnplugIcon } from "lucide-react";
import { connectSwitchAction, disconnectSwitchAction, scanAllAction } from "@/app/dashboard/ai-team/actions";
import { PasswordInput } from "@/components/auth/password-input";
import { IconTile } from "@/components/dashboard/icon-tile";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { formatUsd, type AgentView } from "@/lib/agents";

export function ConnectSwitchCard({
  workspaceId,
  lastFour,
  needsAnthropicKey,
  needsPublicUrl,
  agents,
}: {
  workspaceId: number;
  lastFour: string | null;
  needsAnthropicKey: boolean;
  needsPublicUrl: boolean;
  agents: AgentView[];
}) {
  const [switchKey, setSwitchKey] = useState("");
  const [anthropicKey, setAnthropicKey] = useState("");
  const [changing, setChanging] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const showForm = !lastFour || changing || needsAnthropicKey;

  const scores = agents.flatMap((a) => (a.trustScore === null ? [] : [a.trustScore]));
  const scanning = agents.filter((a) => a.scanning).length;
  const used = agents.map((a) => (a.budgetCents > 0 ? a.spentMicros / (a.budgetCents * 10_000) : 1));
  const over = used.filter((share) => share >= 1).length;
  const near = used.filter((share) => share >= 0.8 && share < 1).length;

  const tiles = [
    {
      label: "Team evaluation health",
      value: scores.length ? `${Math.round(scores.reduce((sum, s) => sum + s, 0) / scores.length)} / 100` : "–",
      hint: scanning ? `Scanning ${scanning} agent${scanning === 1 ? "" : "s"}…` : `${scores.length} of ${agents.length} scanned`,
    },
    {
      label: "Agent spend tracked",
      value: formatUsd(agents.reduce((sum, a) => sum + a.spentMicros, 0) / 1_000_000),
      hint: "Month to date, as counted by DevCrew",
    },
    { label: "Agents against their caps", value: `${agents.length - near - over} healthy`, hint: `${near} near cap · ${over} over` },
  ];

  function run(action: () => Promise<{ error?: string; connected?: boolean }>) {
    setError(undefined);
    startTransition(async () => {
      try {
        const result = await action();
        setError(result.error);
        if (result.connected) {
          setSwitchKey("");
          setAnthropicKey("");
          setChanging(false);
        }
      } catch {
        setError("Something went wrong. Please try again.");
      }
    });
  }

  return (
    <section aria-labelledby="connect-switch" className="flex flex-col gap-4 rounded-2xl border bg-card p-6">
      <div className="flex items-center gap-3">
        <IconTile icon={ShieldCheckIcon} tone="emerald" />
        <div>
          <h2 id="connect-switch" className="font-semibold">
            {lastFour ? "SwitchAgent Trust connected" : "Connect SwitchAgent Trust"}
          </h2>
          <p className="text-sm text-muted-foreground">
            {lastFour
              ? `Key ending in ${lastFour}. Each scan tries six prompt injections against the agent.`
              : "Add your API key and SwitchAgent tests each agent with hostile prompts, then gives it a trust score. Scans run in the background, and you can run one again whenever you change an agent."}
          </p>
        </div>
      </div>

      {lastFour && (
        <ul className="grid gap-3 sm:grid-cols-3">
          {tiles.map((tile) => (
            <li key={tile.label} className="flex flex-col gap-1 rounded-xl border bg-muted/40 p-4">
              <span className="text-xs text-muted-foreground">{tile.label}</span>
              <span className="text-2xl font-semibold tracking-tight">{tile.value}</span>
              <span className="text-xs text-muted-foreground">{tile.hint}</span>
            </li>
          ))}
        </ul>
      )}

      {showForm && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            run(() => connectSwitchAction(workspaceId, switchKey, anthropicKey));
          }}
          className="flex max-w-lg flex-col gap-3"
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="switch-key">API key</Label>
            <PasswordInput id="switch-key" autoComplete="off" value={switchKey} onChange={(event) => setSwitchKey(event.target.value)} placeholder="sk_..." />
          </div>
          {needsAnthropicKey && (
            <div className="flex flex-col gap-2">
              <Label htmlFor="connect-anthropic-key">Anthropic API key</Label>
              <PasswordInput id="connect-anthropic-key" autoComplete="off" value={anthropicKey} onChange={(event) => setAnthropicKey(event.target.value)} placeholder="sk-ant-..." />
              <p className="text-xs text-muted-foreground">Your agents answer the test prompts on Claude, using your credit.</p>
            </div>
          )}
          <Button type="submit" className="h-10 self-start" disabled={pending || !switchKey.trim() || (needsAnthropicKey && !anthropicKey.trim())}>
            {pending && <Spinner />}
            Save and scan
          </Button>
          <p className="text-xs text-muted-foreground">
            Create a key in SwitchAgent Trust under Settings, then API keys. It&apos;s stored encrypted and only used by the server.
          </p>
        </form>
      )}

      {needsPublicUrl && (
        <p className="flex gap-2 rounded-lg border bg-muted/40 p-3 text-sm">
          <InfoIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
          SwitchAgent needs to reach this app. Set JOBS_CALLBACK_URL to a public https address, such as a tunnel to your dev server.
        </p>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      {lastFour && (
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="ghost" onClick={() => setChanging(!changing)}>
            <KeyRoundIcon />
            {changing ? "Keep current key" : "Change key"}
          </Button>
          <Button type="button" variant="ghost" className="text-destructive" disabled={pending} onClick={() => run(disconnectSwitchAction)}>
            <UnplugIcon />
            Disconnect
          </Button>
          <Button type="button" variant="outline" className="ml-auto h-10" disabled={pending || scanning > 0} onClick={() => run(() => scanAllAction(workspaceId))}>
            {scanning > 0 ? <Spinner /> : <ShieldCheckIcon />}
            {scanning > 0 ? "Scanning…" : "Scan all agents"}
          </Button>
        </div>
      )}
    </section>
  );
}

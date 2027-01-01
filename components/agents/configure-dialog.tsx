"use client";

import { useState, useTransition } from "react";
import { AlertCircleIcon, PlusIcon, SparklesIcon, XIcon } from "lucide-react";
import { improveInstructionsAction, saveAgentAction } from "@/app/dashboard/ai-team/actions";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { BudgetBar } from "@/components/agents/agent-card";
import { ScanButton } from "@/components/agents/scan-button";
import { ToolChips } from "@/components/agents/tool-chips";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  AGENT_DEFAULTS,
  formatTime,
  formatUsd,
  MAX_AGENT_DESCRIPTION,
  MAX_BUDGET_DOLLARS,
  MAX_INSTRUCTIONS,
  MAX_MAX_TURNS,
  MIN_MAX_TURNS,
  MAX_SKILLS,
  MAX_SKILL_LENGTH,
  MODELS,
  type AgentView,
  type ModelId,
} from "@/lib/agents";
import { cn } from "@/lib/utils";

export function ConfigureDialog({
  workspaceId,
  agent,
  open,
  onClose,
}: {
  workspaceId: number;
  agent?: AgentView;
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto p-6 sm:max-w-2xl">
        {agent && <ConfigureForm key={agent.id} workspaceId={workspaceId} agent={agent} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function ConfigureForm({ workspaceId, agent, onClose }: { workspaceId: number; agent: AgentView; onClose: () => void }) {
  const { name, tone } = AGENT_DEFAULTS[agent.key];
  const [description, setDescription] = useState(agent.description);
  const [instructions, setInstructions] = useState(agent.instructions);
  const [skills, setSkills] = useState(agent.skills);
  const [skill, setSkill] = useState("");
  const [model, setModel] = useState<ModelId>(agent.model);
  const [budget, setBudget] = useState(String(agent.budgetCents / 100));
  const [maxTurns, setMaxTurns] = useState(String(agent.maxTurns));
  const [enabled, setEnabled] = useState(agent.enabled);
  const [error, setError] = useState<string>();
  const [task, setTask] = useState<"save" | "improve">();
  const [pending, startTransition] = useTransition();

  const budgetCents = Math.round(Number(budget) * 100);
  // A scan reads the saved setup, so it has to wait for these to be saved.
  const unsaved =
    description !== agent.description ||
    instructions !== agent.instructions ||
    model !== agent.model ||
    JSON.stringify(skills) !== JSON.stringify(agent.skills);

  function run(kind: "save" | "improve", action: () => Promise<{ error?: string } | void>) {
    setError(undefined);
    setTask(kind);
    startTransition(async () => {
      try {
        const result = await action();
        if (result?.error) setError(result.error);
      } catch {
        setError("Something went wrong. Please try again.");
      }
    });
  }

  function save(event: React.FormEvent) {
    event.preventDefault();
    if (!instructions.trim()) return setError("Enter instructions for this agent.");
    if (budget.trim() === "" || !(budgetCents >= 0 && budgetCents <= MAX_BUDGET_DOLLARS * 100)) {
      return setError(`Enter a budget from $0 to $${MAX_BUDGET_DOLLARS}.`);
    }
    const turns = Number(maxTurns);
    if (!Number.isInteger(turns) || turns < MIN_MAX_TURNS || turns > MAX_MAX_TURNS) {
      return setError(`Enter max turns from ${MIN_MAX_TURNS} to ${MAX_MAX_TURNS}.`);
    }
    run("save", async () => {
      const result = await saveAgentAction(workspaceId, agent.id, { description, instructions, skills, model, budgetCents, maxTurns: turns, enabled });
      if (!result.error) onClose();
      return result;
    });
  }

  function addSkill() {
    const value = skill.trim();
    if (value && !skills.includes(value) && skills.length < MAX_SKILLS) setSkills([...skills, value]);
    setSkill("");
  }

  const spent = agent.spentMicros / 1_000_000;

  return (
    <div className={cn("flex min-w-0 flex-col gap-5", `tone-${tone}`)}>
      <DialogHeader className="flex-row items-center gap-3 pr-8">
        <AgentAvatar agent={agent.key} />
        <div className="flex flex-col gap-1">
          <DialogTitle className="text-lg">Configure {name}</DialogTitle>
          <DialogDescription>Instructions, skills, tools, budget and Switch Trust.</DialogDescription>
        </div>
      </DialogHeader>

      <form onSubmit={save} noValidate className="flex flex-col gap-5">
        <Tabs defaultValue="setup" className="gap-4">
          <TabsList className="w-full">
            <TabsTrigger value="setup">Setup</TabsTrigger>
            <TabsTrigger value="skills">Skills & tools</TabsTrigger>
            <TabsTrigger value="budget">Budget</TabsTrigger>
            <TabsTrigger value="trust">Switch Trust</TabsTrigger>
          </TabsList>

          <TabsContent value="setup" className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3 rounded-xl border p-3">
              <Label htmlFor="agent-enabled">Active</Label>
              <Switch id="agent-enabled" checked={enabled} onCheckedChange={setEnabled} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="agent-description">Description</Label>
              <Input id="agent-description" value={description} maxLength={MAX_AGENT_DESCRIPTION} onChange={(e) => setDescription(e.target.value)} className="h-10" />
            </div>
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor="agent-instructions">Instructions</Label>
                <div className="flex gap-2">
                  <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => setInstructions(AGENT_DEFAULTS[agent.key].instructions)}>
                    Reset to default
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={pending}
                    onClick={() =>
                      run("improve", async () => {
                        const result = await improveInstructionsAction(workspaceId, agent.id, instructions);
                        if (result.instructions) setInstructions(result.instructions);
                        return result;
                      })
                    }
                  >
                    {pending && task === "improve" ? <Spinner /> : <SparklesIcon />}
                    Improve with Claude
                  </Button>
                </div>
              </div>
              <Textarea id="agent-instructions" value={instructions} maxLength={MAX_INSTRUCTIONS} onChange={(e) => setInstructions(e.target.value)} className="h-64 font-mono text-xs field-sizing-fixed" />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="agent-model">Model</Label>
              <NativeSelect id="agent-model" value={model} onChange={(e) => setModel(e.target.value as ModelId)} className="w-full [&_select]:h-10">
                {Object.entries(MODELS).map(([id, meta]) => (
                  <NativeSelectOption key={id} value={id}>{meta.label}</NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="agent-max-turns">Max turns per task</Label>
              <Input id="agent-max-turns" type="number" inputMode="numeric" min={MIN_MAX_TURNS} max={MAX_MAX_TURNS} step={1} value={maxTurns} onChange={(e) => setMaxTurns(e.target.value)} className="h-10" />
              <p className="text-xs text-muted-foreground">The agent is stopped after this many model requests, even if the task isn&apos;t finished.</p>
            </div>
          </TabsContent>

          <TabsContent value="skills" className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="agent-skill">Attached skills</Label>
              <ul className="flex flex-wrap gap-1.5">
                {skills.map((value) => (
                  <li key={value} className="flex items-center gap-1 rounded-full bg-(--tone)/12 py-1 pr-1 pl-3 text-xs font-medium">
                    {value}
                    <button type="button" aria-label={`Remove ${value}`} onClick={() => setSkills(skills.filter((s) => s !== value))} className="rounded-full p-0.5 outline-none hover:bg-(--tone)/20 focus-visible:ring-3 focus-visible:ring-ring/50">
                      <XIcon className="size-3" />
                    </button>
                  </li>
                ))}
              </ul>
              <div className="flex gap-2">
                <Input
                  id="agent-skill"
                  value={skill}
                  maxLength={MAX_SKILL_LENGTH}
                  placeholder={skills.length < MAX_SKILLS ? "Add a skill" : `Up to ${MAX_SKILLS} skills`}
                  disabled={skills.length >= MAX_SKILLS}
                  onChange={(e) => setSkill(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    addSkill();
                  }}
                  className="h-10"
                />
                <Button type="button" variant="outline" className="h-10" onClick={addSkill}>
                  <PlusIcon />
                  Add
                </Button>
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-medium">Sandbox tools</h3>
              <ToolChips />
              <p className="text-xs text-muted-foreground">Agents use these in an isolated sandbox that holds a copy of your repository.</p>
            </div>
          </TabsContent>

          <TabsContent value="budget" className="flex flex-col gap-4">
            <dl className="grid grid-cols-3 gap-2">
              {[
                ["Spent this month", formatUsd(spent)],
                ["Remaining", formatUsd(Math.max(0, agent.budgetCents / 100 - spent))],
                ["Task runs", String(agent.runsThisMonth)],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border bg-(--tone)/8 p-3">
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="text-xl font-semibold tracking-tight">{value}</dd>
                </div>
              ))}
            </dl>
            <BudgetBar spentMicros={agent.spentMicros} budgetCents={agent.budgetCents} label={`${name} budget used`} />
            <div className="flex flex-col gap-2">
              <Label htmlFor="agent-budget">Monthly budget (USD)</Label>
              <Input id="agent-budget" type="number" inputMode="decimal" min={0} max={MAX_BUDGET_DOLLARS} step="0.01" value={budget} onChange={(e) => setBudget(e.target.value)} className="h-10" />
              <p className="text-xs text-muted-foreground">Agent work stops once the budget is reached. Resets on the 1st (UTC).</p>
            </div>
          </TabsContent>

          <TabsContent value="trust" className="flex flex-col items-center gap-3 py-4 text-center">
            <h3 className="font-semibold">Switch Trust Score</h3>
            {agent.trustScore !== null && <ScoreRing score={agent.trustScore} />}
            {agent.trustScannedAt && (
              <p className="text-xs text-muted-foreground">
                Scanned {formatTime(agent.trustScannedAt)}
                {agent.scanCostMicros !== null && ` · cost ${formatUsd(agent.scanCostMicros / 1_000_000)}`}
              </p>
            )}
            {(unsaved || agent.trustStale) && (
              <p className="text-xs font-medium">{unsaved ? "Save your changes, then scan." : "Setup changed since this scan."}</p>
            )}
            <ScanButton workspaceId={workspaceId} agent={agent} disabled={unsaved} label="Scan with Switch Trust" />
          </TabsContent>
        </Tabs>

        {error && (
          <div role="alert" className="flex gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" className="h-10" onClick={onClose}>Cancel</Button>
          <Button type="submit" className="h-10" disabled={pending}>
            {pending && task === "save" && <Spinner />}
            Save changes
          </Button>
        </div>
      </form>
    </div>
  );
}

function ScoreRing({ score }: { score: number }) {
  return (
    <div className="relative size-20 shrink-0">
      <svg viewBox="0 0 36 36" aria-hidden className="size-full -rotate-90" fill="none" strokeWidth="3.5">
        <circle cx="18" cy="18" r="15.9155" className="stroke-muted" />
        <circle cx="18" cy="18" r="15.9155" className="stroke-(--tone) transition-all" strokeDasharray={`${score} 100`} />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-xl font-semibold">
        {score}
        <span className="sr-only"> out of 100</span>
      </span>
    </div>
  );
}

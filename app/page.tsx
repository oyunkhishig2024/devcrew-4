import Link from "next/link";
import { ArrowRightIcon, GitPullRequestIcon, KanbanIcon, PlugIcon } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { Brand } from "@/components/brand";
import { buttonVariants } from "@/components/ui/button";
import { AGENT_DEFAULTS, AGENT_KEYS } from "@/lib/agents";
import { getCurrentUser } from "@/lib/session";
import { cn } from "@/lib/utils";

const steps = [
  {
    icon: PlugIcon,
    tone: "tone-violet",
    title: "Connect a repository",
    text: "Create a workspace, link one GitHub repository and add your Anthropic API key.",
  },
  {
    icon: KanbanIcon,
    tone: "tone-sky",
    title: "Add a card",
    text: "Describe the work on the board. The crew picks it up one stage at a time.",
  },
  {
    icon: GitPullRequestIcon,
    tone: "tone-emerald",
    title: "Review the pull request",
    text: "The work arrives as a pull request. Merge it yourself, or turn on automatic merging.",
  },
];

export default async function Home() {
  // If the auth service is unreachable, show the signed-out page rather than an error.
  const user = await getCurrentUser().catch(() => null);
  const cta = user ? { href: "/workspaces", label: "Open your workspaces" } : { href: "/sign-up", label: "Get started" };

  return (
    <div className="flex min-h-svh flex-col">
      <div className="relative overflow-hidden bg-panel text-panel-foreground">
        <div aria-hidden className="pointer-events-none absolute -top-40 -left-40 size-[32rem] rounded-full bg-brand/25 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -right-40 -bottom-40 size-[32rem] rounded-full bg-brand-secondary/20 blur-3xl" />

        <header className="relative mx-auto flex w-full max-w-5xl items-center justify-between p-6">
          <Brand />
          {!user && (
            <Link
              href="/sign-in"
              className={cn(buttonVariants({ variant: "ghost", size: "lg" }), "hover:bg-panel-foreground/10 hover:text-panel-foreground")}
            >
              Sign in
            </Link>
          )}
        </header>

        <section className="relative mx-auto flex max-w-3xl flex-col items-center gap-6 px-6 pt-16 pb-24 text-center sm:pt-24">
          <h1 className="text-4xl leading-tight font-semibold tracking-tight text-balance sm:text-5xl">
            Your AI crew, working in your GitHub repository
          </h1>
          <p className="max-w-xl text-panel-foreground/70 text-pretty">
            Put a card on the board. Four agents plan it, build it, review it and test it, then open a pull request.
          </p>
          <Link href={cta.href} className={cn(buttonVariants({ size: "lg" }), "h-10 px-5")}>
            {cta.label}
            <ArrowRightIcon data-icon="inline-end" />
          </Link>
        </section>
      </div>

      <main className="mx-auto flex w-full max-w-5xl flex-col gap-20 px-6 py-20">
        <section aria-labelledby="crew" className="flex flex-col gap-8">
          <h2 id="crew" className="text-center text-2xl font-semibold tracking-tight">
            Meet the crew
          </h2>
          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {AGENT_KEYS.map((key) => (
              <li key={key} className="flex flex-col items-start gap-4 rounded-xl border bg-card p-6">
                <AgentAvatar agent={key} />
                <div className="flex flex-col gap-2">
                  <h3 className="text-sm font-medium">{AGENT_DEFAULTS[key].name}</h3>
                  <p className="text-sm text-muted-foreground">{AGENT_DEFAULTS[key].description}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="how" className="flex flex-col gap-8">
          <h2 id="how" className="text-center text-2xl font-semibold tracking-tight">
            How it works
          </h2>
          <ol className="grid gap-8 md:grid-cols-3">
            {steps.map(({ icon: Icon, tone, title, text }) => (
              <li key={title} className="flex flex-col items-center gap-3 text-center">
                <span className={cn("flex size-10 items-center justify-center rounded-lg bg-(--tone)/12 text-(--tone)", tone)}>
                  <Icon aria-hidden className="size-5" />
                </span>
                <h3 className="text-sm font-medium">{title}</h3>
                <p className="max-w-xs text-sm text-muted-foreground">{text}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer className="mt-auto border-t p-6 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} DevCrew
      </footer>
    </div>
  );
}

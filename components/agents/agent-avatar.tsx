import type { AgentKey } from "@/lib/agents";
import { AGENT_DEFAULTS } from "@/lib/agents";
import { cn } from "@/lib/utils";

// Each role gets its own antenna and eyes, so the four robots are easy to tell apart.
const FACES: Record<AgentKey, React.ReactNode> = {
  analyst: (
    <>
      <path d="M24 12V7" />
      <circle cx="24" cy="6" r="2" />
      <circle cx="18" cy="24" r="4" />
      <circle cx="30" cy="24" r="4" />
      <path d="M22 24h4M19 33h10" />
    </>
  ),
  developer: (
    <>
      <path d="M18 12l-3-5M30 12l3-5" />
      <path d="M20 21l-4 3 4 3M28 21l4 3-4 3M20 33h8" />
    </>
  ),
  reviewer: (
    <>
      <path d="M24 12V6M20 6h8" />
      <rect x="14" y="20" width="20" height="8" rx="4" />
      <path d="M20 24h.01M28 24h.01M20 33h8" />
    </>
  ),
  tester: (
    <>
      <path d="M24 12l-3-3 6-3" />
      <path d="M15 24l3 3 5-6M27 24h6M18 32q6 4 12 0" />
    </>
  ),
};

export function AgentAvatar({ agent, className }: { agent: AgentKey; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-14 shrink-0 items-center justify-center rounded-2xl bg-linear-to-br from-(--tone) to-(--tone-end) text-on-tone shadow-md shadow-(color:--tone)/30",
        `tone-${AGENT_DEFAULTS[agent].tone}`,
        className,
      )}
    >
      <svg viewBox="0 0 48 48" className="size-4/5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="9" y="12" width="30" height="28" rx="9" />
        <path d="M9 23H5v8h4M39 23h4v8h-4" />
        {FACES[agent]}
      </svg>
    </span>
  );
}

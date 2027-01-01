import type { LucideIcon } from "lucide-react";
import type { Tone } from "@/components/dashboard/nav";
import { cn } from "@/lib/utils";

/** An icon on a colored gradient. */
export function IconTile({ icon: Icon, tone, className }: { icon: LucideIcon; tone: Tone; className?: string }) {
  return (
    <span
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-(--tone) to-(--tone-end) text-on-tone shadow-md shadow-(color:--tone)/30",
        `tone-${tone}`,
        className,
      )}
    >
      <Icon className="size-[58%]!" />
    </span>
  );
}

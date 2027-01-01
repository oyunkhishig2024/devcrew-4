import type { LucideIcon } from "lucide-react";
import { IconTile } from "@/components/dashboard/icon-tile";
import type { Tone } from "@/components/dashboard/nav";
import { cn } from "@/lib/utils";

export function ComingSoon({
  title,
  description,
  icon,
  tone,
  children,
}: {
  title: string;
  description: string;
  icon: LucideIcon;
  tone: Tone;
  children?: React.ReactNode;
}) {
  return (
    <>
      <div
        className={cn(
          "relative flex flex-col items-center gap-4 overflow-hidden rounded-3xl border bg-card bg-linear-to-b from-(--tone)/12 to-transparent px-6 py-14 text-center",
          `tone-${tone}`,
        )}
      >
        <span aria-hidden className="absolute -top-16 -left-10 size-48 rounded-full bg-(--tone)/20 blur-3xl" />
        <span aria-hidden className="absolute -right-10 -bottom-16 size-48 rounded-full bg-(--tone-end)/20 blur-3xl" />
        <IconTile icon={icon} tone={tone} className="relative size-20 rotate-3 rounded-3xl" />
        <span className="rounded-full bg-(--tone)/12 px-3 py-1 text-xs font-semibold">Coming soon</span>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="max-w-sm text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
    </>
  );
}

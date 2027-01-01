import type { LucideIcon } from "lucide-react";
import { IconTile } from "@/components/dashboard/icon-tile";
import type { Tone } from "@/components/dashboard/nav";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";

export function Panel({
  title,
  icon,
  tone,
  action,
  children,
}: {
  title: string;
  icon: LucideIcon;
  tone: Tone;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col gap-4 rounded-2xl border bg-card p-6">
      <div className="flex items-center gap-3">
        <IconTile icon={icon} tone={tone} className="size-9 rounded-lg" />
        <h2 className="font-semibold">{title}</h2>
        {action && <div className="ml-auto">{action}</div>}
      </div>
      {children}
    </section>
  );
}

export function PanelEmpty({ title, description }: { title: string; description: string }) {
  return (
    <Empty className="min-h-48 border">
      <EmptyHeader>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

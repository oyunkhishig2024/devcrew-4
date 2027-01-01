import {
  BotIcon,
  BoxesIcon,
  CodeIcon,
  DatabaseIcon,
  FlaskConicalIcon,
  GlobeIcon,
  PaletteIcon,
  RocketIcon,
  ShieldIcon,
  SparklesIcon,
  TerminalIcon,
  ZapIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { isPresetIcon, type PresetIcon } from "@/lib/workspace-icons";

export const presetIcons: Record<PresetIcon, typeof RocketIcon> = {
  rocket: RocketIcon,
  bot: BotIcon,
  code: CodeIcon,
  terminal: TerminalIcon,
  boxes: BoxesIcon,
  sparkles: SparklesIcon,
  zap: ZapIcon,
  globe: GlobeIcon,
  database: DatabaseIcon,
  shield: ShieldIcon,
  flask: FlaskConicalIcon,
  palette: PaletteIcon,
};

/** The uploaded image when `src` is given, otherwise the preset icon. */
export function WorkspaceIcon({ icon, src, className }: { icon: string; src?: string; className?: string }) {
  const Icon = presetIcons[isPresetIcon(icon) ? icon : "rocket"];
  return (
    <span
      className={cn(
        "flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-brand-muted text-brand",
        className,
      )}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="size-full object-cover" />
      ) : (
        <Icon className="size-1/2" />
      )}
    </span>
  );
}

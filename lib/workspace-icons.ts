// Shared by the browser and the server, so keep it free of server-only imports.
export const PRESET_ICONS = [
  "rocket",
  "bot",
  "code",
  "terminal",
  "boxes",
  "sparkles",
  "zap",
  "globe",
  "database",
  "shield",
  "flask",
  "palette",
] as const;

export type PresetIcon = (typeof PRESET_ICONS)[number];

export const MAX_ICON_BYTES = 512 * 1024;
export const ICON_ACCEPT = "image/svg+xml,image/png,image/jpeg,image/webp";
export const MAX_NAME_LENGTH = 50;

export function isPresetIcon(value: string): value is PresetIcon {
  return (PRESET_ICONS as readonly string[]).includes(value);
}

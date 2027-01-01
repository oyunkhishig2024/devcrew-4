"use client";

import { useRef } from "react";
import { UploadIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { presetIcons } from "@/components/workspace/workspace-icon";
import { ICON_ACCEPT, PRESET_ICONS, type PresetIcon } from "@/lib/workspace-icons";

type Props = {
  value: PresetIcon;
  fileName?: string;
  onSelect: (icon: PresetIcon) => void;
  onFile: (file: File | null) => void;
};

export function IconPicker({ value, fileName, onSelect, onFile }: Props) {
  const input = useRef<HTMLInputElement>(null);

  function clearFile() {
    if (input.current) input.current.value = "";
    onFile(null);
  }

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-3 text-sm font-medium">Icon</legend>
      <div className="grid grid-cols-6 gap-2">
        {PRESET_ICONS.map((name) => {
          const Icon = presetIcons[name];
          return (
            <label
              key={name}
              title={name}
              className="flex aspect-square cursor-pointer items-center justify-center rounded-lg border text-muted-foreground transition-colors hover:bg-muted has-checked:border-brand has-checked:bg-brand-muted has-checked:text-brand has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
            >
              <input
                type="radio"
                name="iconChoice"
                value={name}
                checked={!fileName && value === name}
                onChange={() => onSelect(name)}
                onClick={clearFile}
                className="sr-only"
              />
              <Icon aria-hidden className="size-4" />
              <span className="sr-only">{name}</span>
            </label>
          );
        })}
      </div>

      <input type="hidden" name="icon" value={value} />
      <input
        ref={input}
        type="file"
        name="iconFile"
        accept={ICON_ACCEPT}
        onChange={(event) => onFile(event.target.files?.[0] ?? null)}
        tabIndex={-1}
        aria-hidden
        className="sr-only"
      />
      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" onClick={() => input.current?.click()}>
          <UploadIcon />
          Upload custom icon
        </Button>
        {fileName ? (
          <>
            <span className="min-w-0 truncate text-sm text-muted-foreground">{fileName}</span>
            <Button type="button" variant="ghost" size="icon-sm" onClick={clearFile} aria-label="Remove uploaded icon">
              <XIcon />
            </Button>
          </>
        ) : (
          <span className="text-xs text-muted-foreground">SVG, PNG, JPG or WebP, up to 512 KB</span>
        )}
      </div>
    </fieldset>
  );
}

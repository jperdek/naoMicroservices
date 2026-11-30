import { useState } from "react";
import { Input } from "@/components/ui/input";
import type { VideoSettings } from "@/lib/exercises";

type Props = {
  settings: VideoSettings;
  onChange: (settings: VideoSettings) => void;
  disabled?: boolean;
};

// frame rate and frame cap for video, empty cap keeps whole range
export function VideoSettingsFields({ settings, onChange, disabled }: Props) {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
      <NumberField
        label="Snímky za sekundu"
        max={30}
        value={settings.fps}
        onChange={(fps) => { if (fps !== null) onChange({ ...settings, fps }); }}
        disabled={disabled}
      />
      <NumberField
        label="Max snímok"
        max={200}
        value={settings.maxFrames}
        placeholder="všetky"
        onChange={(maxFrames) => onChange({ ...settings, maxFrames })}
        disabled={disabled}
      />
    </div>
  );
}

type FieldProps = {
  label: string;
  max: number;
  value: number | null;
  // null when field is emptied
  onChange: (value: number | null) => void;
  placeholder?: string;
  disabled?: boolean;
};

// whole number 1..max, own text so field can be cleared while typing, shown value fixed on blur
function NumberField({ label, max, value, onChange, placeholder, disabled }: FieldProps) {
  const [text, setText] = useState(value?.toString() ?? "");

  const change = (next: string) => {
    setText(next);
    // only empty field means no value, 0 and other numbers clamped to 1..max
    onChange(next.trim() === "" ? null : Math.max(1, Math.min(max, Math.round(Number(next)) || 1)));
  };

  return (
    <label className="flex items-center gap-2">
      <span className="text-xs text-muted-foreground whitespace-nowrap">{label}</span>
      <Input
        type="number"
        min={1}
        max={max}
        value={text}
        placeholder={placeholder}
        onChange={(e) => change(e.target.value)}
        onBlur={() => setText(value?.toString() ?? "")}
        disabled={disabled}
        className="h-7 w-20 px-2 text-center"
      />
    </label>
  );
}

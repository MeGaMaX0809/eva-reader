"use client";

import { setPreferences, type Preferences, type Theme } from "@/lib/preferences";

const THEMES: [Theme, string, string][] = [
  ["light", "Claro", "bg-white text-[#1d2422]"],
  ["sepia", "Lectura", "bg-[#f3e9d4] text-[#40352a]"],
  ["dark", "Oscuro", "bg-[#15181a] text-[#dcdad3]"],
];

export function ReadingSettings({ preferences }: { preferences: Preferences }) {
  const { theme, warm, warmth, brightness, fontSize } = preferences;
  return (
    <div className="space-y-5 text-sm">
      <fieldset>
        <legend className="mb-2 font-medium">Modo</legend>
        <div className="grid grid-cols-3 gap-2">
          {THEMES.map(([value, label, colors]) => (
            <label
              key={value}
              className={`flex min-h-11 cursor-pointer items-center justify-center rounded-md border-2 has-focus-visible:outline-2 ${colors} ${theme === value ? "border-accent" : "border-line"}`}
            >
              <input
                type="radio"
                name="theme"
                className="sr-only"
                checked={theme === value}
                onChange={() => setPreferences({ theme: value })}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label className="flex min-h-8 items-center justify-between font-medium">
          Protección ocular
          <input
            type="checkbox"
            className="size-5"
            checked={warm}
            onChange={(e) => setPreferences({ warm: e.target.checked })}
          />
        </label>
        <p className="text-muted">Tono cálido que reduce la luz azul de la pantalla.</p>
        <Slider
          label="Intensidad"
          value={warmth}
          min={5}
          max={100}
          disabled={!warm}
          onChange={(value) => setPreferences({ warmth: value })}
        />
      </div>

      <Slider label="Brillo" value={brightness} min={40} max={100} onChange={(v) => setPreferences({ brightness: v })} />
      <Slider
        label="Tamaño del texto"
        value={fontSize}
        min={80}
        max={200}
        step={10}
        onChange={(v) => setPreferences({ fontSize: v })}
      />
    </div>
  );
}

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  disabled?: boolean;
  onChange(value: number): void;
}

function Slider({ label, value, min, max, step = 5, disabled, onChange }: SliderProps) {
  return (
    <label className={`mt-2 block ${disabled ? "opacity-50" : ""}`}>
      <span className="flex justify-between">
        {label}
        <span className="tabular-nums text-muted">{value} %</span>
      </span>
      <input
        type="range"
        aria-label={label}
        className="h-8 w-full"
        {...{ value, min, max, step, disabled }}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

/** Capas sobre el lector: el filtro cálido y el brillo no alteran el libro. */
export function ScreenFilters({ warm, warmth, brightness }: Preferences) {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-50">
      {warm && (
        <div
          data-testid="warm-filter"
          className="absolute inset-0 bg-[#ff9a3c] mix-blend-multiply"
          style={{ opacity: (warmth / 100) * 0.7 }}
        />
      )}
      {brightness < 100 && <div className="absolute inset-0 bg-black" style={{ opacity: 1 - brightness / 100 }} />}
    </div>
  );
}

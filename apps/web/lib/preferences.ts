import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark" | "sepia";

export interface Preferences {
  theme: Theme;
  /** Filtro cálido de protección ocular. */
  warm: boolean;
  /** Intensidad del filtro, de 0 a 100. */
  warmth: number;
  /** Brillo del lector, de 40 a 100. */
  brightness: number;
  /** Tamaño del texto, en porcentaje. */
  fontSize: number;
}

const DEFAULTS: Preferences = { theme: "light", warm: false, warmth: 40, brightness: 100, fontSize: 100 };
const KEY = "preferences";

let current: Preferences | null = null;
const listeners = new Set<() => void>();

function read(): Preferences {
  if (!current) {
    try {
      current = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
    } catch {
      current = DEFAULTS;
    }
  }
  return current!;
}

export function setPreferences(change: Partial<Preferences>): void {
  current = { ...read(), ...change };
  document.documentElement.dataset.theme = current.theme;
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Sin almacenamiento, las preferencias duran lo que dure la pestaña.
  }
  listeners.forEach((notify) => notify());
}

export function usePreferences(): Preferences {
  return useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    read,
    () => DEFAULTS,
  );
}

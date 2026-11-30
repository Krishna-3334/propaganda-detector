import { useEffect, useState, useSyncExternalStore } from "react";
import { applyThemeToDOM, DEFAULT_THEME_SETTING, resolveEffectiveTheme, type ThemeId, type ThemeSetting, THEME_STORAGE_KEY } from "./theme";
import type { Verdict } from "./types";

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

export const fmt = {
  score: (v: number, digits = 2) => v.toFixed(digits),
  pct: (v: number) => `${Math.round(v * 100)}%`,
  int: (v: number) => v.toLocaleString("en-GB"),
  date: (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—"),
  dateTime: (iso: string | null | undefined) =>
    iso ? new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—",
  time: (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }),
  bytes: (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`),
};

export const verdictLabel: Record<Verdict, string> = { propaganda: "Propaganda", not_propaganda: "Not propaganda", not_classified: "Not classified" };

export function useMedia(query: string): boolean {
  const get = () => (typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(query).matches : false);
  const [matches, setMatches] = useState(get);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia(query);
    const on = () => setMatches(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [query]);
  return matches;
}

export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/* ---- display preferences (Settings page). Stored per browser; the page works without storage. ---- */
export interface Prefs {
  highlightFragments: boolean;
  sentenceDetail: boolean;
  explainVerdict: boolean;
  reduceMotion: boolean;
  sidebarCollapsed: boolean;
  theme: ThemeSetting;
}

const DEFAULT_PREFS: Prefs = {
  highlightFragments: true,
  sentenceDetail: true,
  explainVerdict: true,
  reduceMotion: false,
  sidebarCollapsed: false,
  theme: DEFAULT_THEME_SETTING,
};

const PREFS_KEY = "pi.prefs";

function getStoredPrefs(): Prefs {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}");
    const directTheme = localStorage.getItem(THEME_STORAGE_KEY) as ThemeSetting | null;
    const theme = (directTheme && (directTheme === "system" || directTheme === "midnight-dark" || directTheme === "clean-light" || directTheme === "midnight-blue"))
      ? directTheme
      : (saved.theme ?? DEFAULT_PREFS.theme);
    return { ...DEFAULT_PREFS, ...saved, theme };
  } catch {
    return DEFAULT_PREFS;
  }
}

let prefs: Prefs = getStoredPrefs();
const listeners = new Set<() => void>();

export function setPrefs(patch: Partial<Prefs>): void {
  prefs = { ...prefs, ...patch };
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    if (patch.theme) {
      localStorage.setItem(THEME_STORAGE_KEY, patch.theme);
    }
  } catch {
    /* not persisted */
  }
  if (patch.theme) {
    applyThemeToDOM(resolveEffectiveTheme(patch.theme));
  }
  listeners.forEach((l) => l());
}

export function usePrefs(): Prefs {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => prefs,
    () => DEFAULT_PREFS
  );
}

export function useTheme(): {
  setting: ThemeSetting;
  effectiveTheme: ThemeId;
  setTheme: (t: ThemeSetting) => void;
} {
  const currentPrefs = usePrefs();
  const [effectiveTheme, setEffectiveTheme] = useState<ThemeId>(() => resolveEffectiveTheme(currentPrefs.theme));

  useEffect(() => {
    const eff = resolveEffectiveTheme(currentPrefs.theme);
    setEffectiveTheme(eff);
    applyThemeToDOM(eff);

    if (currentPrefs.theme === "system" && typeof window !== "undefined" && window.matchMedia) {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      const handler = () => {
        const updated = resolveEffectiveTheme("system");
        setEffectiveTheme(updated);
        applyThemeToDOM(updated);
      };
      mq.addEventListener("change", handler);
      return () => mq.removeEventListener("change", handler);
    }
  }, [currentPrefs.theme]);

  return {
    setting: currentPrefs.theme,
    effectiveTheme,
    setTheme: (t: ThemeSetting) => setPrefs({ theme: t }),
  };
}

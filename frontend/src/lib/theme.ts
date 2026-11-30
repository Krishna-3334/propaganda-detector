export type ThemeId = "midnight-dark" | "clean-light" | "midnight-blue";
export type ThemeSetting = ThemeId | "system";

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  description: string;
  colorScheme: "dark" | "light";
  preview: {
    bg: string;
    surface: string;
    border: string;
    text: string;
    accent: string;
  };
}

export const THEMES: Record<ThemeId, ThemeDefinition> = {
  "midnight-dark": {
    id: "midnight-dark",
    name: "Midnight Dark",
    description: "Deep obsidian backdrop with warm architectural bronze accents and bone highlights.",
    colorScheme: "dark",
    preview: {
      bg: "#07080a",
      surface: "#13161a",
      border: "#282d35",
      text: "#f3eee4",
      accent: "#bf965e",
    },
  },
  "clean-light": {
    id: "clean-light",
    name: "Clean Light",
    description: "Sophisticated editorial light theme with soft ivory canvas, warm grey surfaces, and rich bronze.",
    colorScheme: "light",
    preview: {
      bg: "#f7f6f2",
      surface: "#ffffff",
      border: "#dcd8ce",
      text: "#13161a",
      accent: "#9f7942",
    },
  },
  "midnight-blue": {
    id: "midnight-blue",
    name: "Midnight Blue",
    description: "Command-center navy blue background with crisp borders and refined electric-cyan accents.",
    colorScheme: "dark",
    preview: {
      bg: "#070d18",
      surface: "#0f1b2d",
      border: "#1e3352",
      text: "#e8effc",
      accent: "#38bdf8",
    },
  },
};

export const THEME_LIST: ThemeDefinition[] = [
  THEMES["midnight-dark"],
  THEMES["clean-light"],
  THEMES["midnight-blue"],
];

export const THEME_STORAGE_KEY = "pi.theme";
export const DEFAULT_THEME_SETTING: ThemeSetting = "midnight-dark";

export function resolveEffectiveTheme(setting: ThemeSetting): ThemeId {
  if (setting === "system") {
    if (typeof window !== "undefined" && window.matchMedia) {
      const isDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      return isDark ? "midnight-dark" : "clean-light";
    }
    return "midnight-dark";
  }
  return setting;
}

export function applyThemeToDOM(themeId: ThemeId): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.setAttribute("data-theme", themeId);
  root.style.colorScheme = THEMES[themeId].colorScheme;
  
  // Update meta theme-color tag if present
  const metaThemeColor = document.querySelector('meta[name="theme-color"]');
  if (metaThemeColor) {
    metaThemeColor.setAttribute("content", THEMES[themeId].preview.bg);
  }
}

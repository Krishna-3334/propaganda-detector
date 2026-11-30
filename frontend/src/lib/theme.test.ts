import { beforeEach, describe, expect, it } from "vitest";
import { applyThemeToDOM, DEFAULT_THEME_SETTING, resolveEffectiveTheme, THEMES, type ThemeSetting, THEME_STORAGE_KEY } from "./theme";
import { setPrefs, usePrefs } from "./util";

describe("Theme Customization System", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute("data-theme");
  });

  it("has correct configuration for all 3 themes", () => {
    expect(THEMES["midnight-dark"]).toBeDefined();
    expect(THEMES["clean-light"]).toBeDefined();
    expect(THEMES["midnight-blue"]).toBeDefined();

    expect(THEMES["midnight-dark"].colorScheme).toBe("dark");
    expect(THEMES["clean-light"].colorScheme).toBe("light");
    expect(THEMES["midnight-blue"].colorScheme).toBe("dark");
  });

  it("resolves direct themes correctly", () => {
    expect(resolveEffectiveTheme("midnight-dark")).toBe("midnight-dark");
    expect(resolveEffectiveTheme("clean-light")).toBe("clean-light");
    expect(resolveEffectiveTheme("midnight-blue")).toBe("midnight-blue");
  });

  it("resolves system setting based on window matchMedia", () => {
    const resolved = resolveEffectiveTheme("system");
    expect(["midnight-dark", "clean-light"]).toContain(resolved);
  });

  it("applies theme attributes directly to document DOM", () => {
    applyThemeToDOM("clean-light");
    expect(document.documentElement.getAttribute("data-theme")).toBe("clean-light");
    expect(document.documentElement.style.colorScheme).toBe("light");

    applyThemeToDOM("midnight-blue");
    expect(document.documentElement.getAttribute("data-theme")).toBe("midnight-blue");
    expect(document.documentElement.style.colorScheme).toBe("dark");

    applyThemeToDOM("midnight-dark");
    expect(document.documentElement.getAttribute("data-theme")).toBe("midnight-dark");
    expect(document.documentElement.style.colorScheme).toBe("dark");
  });

  it("persists theme preference to localStorage and restores", () => {
    setPrefs({ theme: "midnight-blue" });
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("midnight-blue");
    expect(document.documentElement.getAttribute("data-theme")).toBe("midnight-blue");

    setPrefs({ theme: "clean-light" });
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("clean-light");
    expect(document.documentElement.getAttribute("data-theme")).toBe("clean-light");
  });
});

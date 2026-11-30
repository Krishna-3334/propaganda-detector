import { test } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";

const PASSWORD = "e2e-password-123456";
const THEMES = ["midnight-dark", "clean-light", "midnight-blue"] as const;

test("capture screenshots across all 3 themes", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });

  // Register
  await page.goto("/auth?mode=register");
  await page.getByLabel("Full name").fill("Visual Inspector");
  await page.getByLabel("Work email").fill(`screenshot-inspector-${Date.now()}@example.org`);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("/app");

  const outDir = path.join(process.cwd(), "test-results", "theme-previews");
  fs.mkdirSync(outDir, { recursive: true });

  for (const theme of THEMES) {
    // Switch theme via DOM evaluate to be fast and deterministic
    await page.evaluate((t) => {
      window.localStorage.setItem("pi.theme", t);
      const prefs = JSON.parse(window.localStorage.getItem("pi.prefs") || "{}");
      prefs.theme = t;
      window.localStorage.setItem("pi.prefs", JSON.stringify(prefs));
      document.documentElement.setAttribute("data-theme", t);
      document.documentElement.style.colorScheme = t === "clean-light" ? "light" : "dark";
    }, theme);

    // 1. Dashboard
    await page.goto("/app");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(outDir, `${theme}-01-dashboard.png`), fullPage: false });

    // 2. Settings (Showing Theme Switcher & Appearance)
    await page.goto("/app/settings");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(outDir, `${theme}-02-settings.png`), fullPage: false });

    // 3. Text Intelligence
    await page.goto("/app/text");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(outDir, `${theme}-03-text.png`), fullPage: false });
  }
});

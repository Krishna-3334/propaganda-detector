import { expect, test } from "@playwright/test";

const PASSWORD = "e2e-password-123456";

test.describe("Theme Customization System", () => {
  test("header theme switcher opens, switches themes, updates DOM and persists", async ({ page }) => {
    // Register and navigate into workspace
    await page.goto("/auth?mode=register");
    await page.getByLabel("Full name").fill("Theme Analyst");
    await page.getByLabel("Work email").fill(`theme-${Date.now()}@example.org`);
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByRole("heading", { name: "Today's reading." })).toBeVisible();

    // Default theme check
    const initialTheme = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
    expect(initialTheme).toBe("midnight-dark");

    // Open header theme switcher
    const switcherBtn = page.getByRole("button", { name: "Select theme" });
    await expect(switcherBtn).toBeVisible();
    await switcherBtn.click();

    // Expect dropdown options to be visible
    await expect(page.getByRole("option", { name: "Clean Light" })).toBeVisible();
    await expect(page.getByRole("option", { name: "Midnight Blue" })).toBeVisible();

    // Select Clean Light
    await page.getByRole("option", { name: "Clean Light" }).click();
    await page.waitForTimeout(400);

    const lightTheme = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
    expect(lightTheme).toBe("clean-light");
    const storedTheme = await page.evaluate(() => localStorage.getItem("pi.theme"));
    expect(storedTheme).toBe("clean-light");

    // Reload page and ensure persistence
    await page.reload();
    await page.waitForLoadState("networkidle");
    const persistedTheme = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
    expect(persistedTheme).toBe("clean-light");

    // Switch to Midnight Blue
    await page.getByRole("button", { name: "Select theme" }).click();
    await page.getByRole("option", { name: "Midnight Blue" }).click();
    await page.waitForTimeout(400);

    const blueTheme = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
    expect(blueTheme).toBe("midnight-blue");

    // Navigate to Settings page and check Appearance section
    await page.goto("/app/settings");
    await expect(page.getByRole("heading", { name: "Appearance" })).toBeVisible();
    await expect(page.getByText("Theme Customization")).toBeDefined();

    // Use Settings grid to switch back to Midnight Dark
    const darkCard = page.getByRole("button", { name: /Midnight Dark/i });
    await darkCard.click();
    await page.waitForTimeout(400);

    const darkAgain = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
    expect(darkAgain).toBe("midnight-dark");
  });
});

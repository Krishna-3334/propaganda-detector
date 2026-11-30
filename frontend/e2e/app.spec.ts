import { expect, test, type Page } from "@playwright/test";

const PASSWORD = "e2e-password-123456";
const LOADED = "These corrupt elites are destroying our great nation. Either you stand with us or you stand with the enemy!";
const NEUTRAL = "The city council will meet on Tuesday to discuss the new bus routes. The agenda is available online.";

async function register(page: Page, tag: string) {
  await page.goto("/auth?mode=register");
  await page.getByLabel("Full name").fill("E2E Analyst");
  await page.getByLabel("Work email").fill(`e2e-${tag}-${Date.now()}@example.org`);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Today's reading." })).toBeVisible();
}

async function analyse(page: Page, text: string) {
  await page.goto("/app/text");
  await page.getByLabel("Source text").fill(text);
  await page.getByRole("button", { name: "Analyse" }).click();
  await expect(page.getByTestId("verdict")).toBeVisible();
}

test("landing page shows real evaluation figures and leads to sign-in", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Understand");
  await expect(page.locator("#evidence")).toContainText("0.58"); // sentence F1 read from the API, not hard-coded
  await page.getByRole("link", { name: "Explore Intelligence" }).first().click();
  await expect(page).toHaveURL(/\/auth/);
});

test("protected routes redirect to sign-in and bad credentials are rejected", async ({ page }) => {
  await page.goto("/app/history");
  await expect(page).toHaveURL(/\/auth/);
  await page.getByLabel("Work email").fill("nobody@example.org");
  await page.getByLabel("Password").fill("wrong-password-123");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toContainText("Incorrect email or password");
});

test("analyst journey: analyse with the real model, investigate, report, history, delete", async ({ page }) => {
  await register(page, "journey");

  // Text Intelligence with the trained model
  await analyse(page, LOADED);
  await expect(page.getByTestId("verdict")).toHaveText("Propaganda");
  await expect(page.getByText("Flagged 2 of 2 sentences")).toBeVisible();
  await expect(page.locator("mark").first()).toContainText("corrupt elites");
  await analyse(page, NEUTRAL);
  await expect(page.getByTestId("verdict")).toHaveText("Not propaganda");

  // Investigation detail
  await page.getByRole("link", { name: "Open full investigation" }).click();
  await expect(page).toHaveURL(/\/app\/investigation\/\d+/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Nothing flagged.");
  await expect(page.getByText("Rule-based · not model output")).toBeVisible();

  // History: search, filter, reopen
  await page.goto("/app/history");
  await expect(page.getByText("2 investigations")).toBeVisible();
  await page.getByLabel("Verdict").selectOption("propaganda");
  await expect(page.getByText("1 investigation", { exact: true })).toBeVisible();
  await page.getByLabel("Verdict").selectOption("");
  await page.getByLabel("Search", { exact: true }).fill("bus routes");
  await expect(page.getByText("1 investigation", { exact: true })).toBeVisible();
  await page.getByLabel("Search", { exact: true }).fill("");
  await expect(page.getByText("2 investigations")).toBeVisible();

  // Reports: generate the evaluation report and download a real PDF
  await page.goto("/app/reports");
  await page.getByRole("button", { name: "New report" }).click();
  await page.getByRole("tab", { name: "Model evaluation" }).click();
  await page.getByRole("button", { name: "Generate PDF" }).click();
  await expect(page.getByRole("heading", { name: "Text track evaluation" })).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download PDF" }).click()]);
  expect(download.suggestedFilename()).toBe("text-track-evaluation.pdf");

  // Delete with confirmation
  await page.goto("/app/history");
  await page.getByRole("button", { name: /^Delete INV-/ }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete investigation" }).click();
  await expect(page.getByText("1 investigation", { exact: true })).toBeVisible();

  // Dashboard reflects the remaining record; model metrics come from the evaluation files
  await page.goto("/app");
  await expect(page.getByText("Model sentence F1")).toBeVisible();
  await expect(page.locator("main")).toContainText("0.58");
});

test("meme page validates uploads and shows the unavailable-model state without a verdict", async ({ page }) => {
  await register(page, "meme");
  await page.goto("/app/meme");
  await expect(page.getByText("Meme model not trained yet")).toBeVisible();
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
  await page.getByLabel("Meme image").setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });
  await expect(page.getByRole("alert").filter({ hasText: "PNG, JPG or WEBP" })).toBeVisible();
  await page.getByLabel("Meme image").setInputFiles({ name: "meme.png", mimeType: "image/png", buffer: png });
  await expect(page.getByAltText("Uploaded meme")).toBeVisible();
  await expect(page.getByRole("button", { name: "Analyse meme" })).toBeDisabled();
  await expect(page.getByTestId("verdict")).toHaveCount(0);
});

test("settings change what the result view shows, and sign-out works", async ({ page }) => {
  await register(page, "settings");
  await analyse(page, LOADED);
  await expect(page.getByRole("heading", { name: "Sentence detail" })).toBeVisible();
  await page.goto("/app/settings");
  await page.getByRole("switch", { name: "Sentence detail" }).click();
  await analyse(page, LOADED);
  await expect(page.getByRole("heading", { name: "Sentence detail" })).toHaveCount(0);
  await page.goto("/app/profile");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/auth/);
});

const VIEWPORTS = [{ name: "desktop-1440", width: 1440, height: 900 }, { name: "laptop-1280", width: 1280, height: 800 }, { name: "tablet-768", width: 768, height: 1024 }, { name: "mobile-390", width: 390, height: 844 }];
const PAGES = ["/", "/app", "/app/text", "/app/meme", "/app/investigation", "/app/history", "/app/performance", "/app/reports", "/app/profile", "/app/settings"];

for (const vp of VIEWPORTS) {
  test(`no horizontal overflow at ${vp.name}`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await register(page, vp.name);
    await analyse(page, LOADED);
    await page.goto("/app/reports");
    await page.getByRole("button", { name: "New report" }).click();
    await page.getByRole("tab", { name: "Model evaluation" }).click();
    await page.getByRole("button", { name: "Generate PDF" }).click();
    await expect(page.getByRole("heading", { name: "Text track evaluation" })).toBeVisible();
    for (const path of [...PAGES, "/app/text?result"]) {
      if (path === "/app/text?result") await analyse(page, LOADED);
      else await page.goto(path);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(700); // let entrance animations settle before measuring
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${path} overflows horizontally by ${overflow}px at ${vp.width}px`).toBeLessThanOrEqual(0);
      const slug = path === "/" ? "landing" : path.replace("/app/", "").replace("/app", "dashboard").replace("?", "-");
      await page.screenshot({ path: `test-results/screens/${vp.name}/${slug}.png`, fullPage: true });
    }
    await page.context().clearCookies();
    await page.evaluate(() => localStorage.clear());
    await page.goto("/auth");
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `test-results/screens/${vp.name}/auth.png`, fullPage: true });
  });
}

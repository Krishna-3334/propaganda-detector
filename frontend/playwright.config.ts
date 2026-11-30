import { defineConfig } from "@playwright/test";

/**
 * End-to-end tests drive the real app: the Vite dev server proxying to a running API with the trained model.
 * Start the API first (see docs/DEPLOYMENT.md), ideally on a throwaway database, then run `npm run e2e`.
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  expect: { timeout: 20_000 },
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: process.env.E2E_BASE_URL ?? "http://localhost:5173", trace: "retain-on-failure", screenshot: "only-on-failure" },
  webServer: { command: "npm run dev", url: "http://localhost:5173", reuseExistingServer: true, timeout: 60_000 },
});

// Browser tests. They use the Chrome that's already installed (GitHub's
// runners have it too), so there's no browser to download.
//   npm run test:browser                  tests the local build in _site/
//   npm run test:live                     quick, read-only check of the live site
import { defineConfig, devices } from "@playwright/test";

const live = process.env.BASE_URL;

export default defineConfig({
  testDir: "tests/browser",
  fullyParallel: true,
  workers: process.env.CI ? 4 : 6,
  retries: live ? 2 : process.env.CI ? 1 : 0,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: live || "http://127.0.0.1:41739",
    channel: "chrome",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel: "chrome" } },
    { name: "phone", use: { ...devices["Pixel 7"], channel: "chrome" }, grepInvert: /@desktop/ },
  ],
  webServer: live
    ? undefined
    : { command: "node scripts/serve-site.mjs", url: "http://127.0.0.1:41739", reuseExistingServer: false },
});

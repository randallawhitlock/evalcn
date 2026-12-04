import { defineConfig, devices } from "@playwright/test";

const isCI = Boolean(process.env.CI);

// PLAYWRIGHT_PORT runs the suite beside another server that holds port 3000.
const port = Number(process.env.PLAYWRIGHT_PORT ?? 3000);
const baseURL = `http://localhost:${port}`;

// Optional path to a preinstalled Chromium, for machines where
// `playwright install` cannot run. CI uses Playwright's own browser.
const chromiumExecutablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  // CI also writes the HTML report, which the workflow uploads on failure.
  reporter: isCI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        ...(chromiumExecutablePath && {
          launchOptions: { executablePath: chromiumExecutablePath },
        }),
      },
    },
  ],
  webServer: {
    // CI tests the production build. Locally, an already running dev server
    // on the same port is reused.
    command: isCI ? "pnpm build && pnpm start" : "pnpm dev",
    url: baseURL,
    env: { PORT: String(port) },
    reuseExistingServer: !isCI,
    timeout: isCI ? 300_000 : 120_000,
  },
});

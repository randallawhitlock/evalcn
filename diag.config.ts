import { defineConfig, devices } from "@playwright/test";
const v = process.env.VARIANT;
export default defineConfig({
  testDir: "./tests/e2e", testMatch: /diag-(min|axe)\.spec\.ts/, fullyParallel: true, retries: 0,
  workers: v === "workers1" ? 1 : 2, reporter: "line",
  use: {
    baseURL: "http://localhost:3000",
    trace: v === "traceoff" ? "off" : "on-first-retry",
    ...(v === "nodevice" ? { browserName: "firefox" as const } : devices["Desktop Firefox"]),
    launchOptions: { firefoxUserPrefs: v === "nojit" ? { "javascript.options.ion": false, "javascript.options.baselinejit": false, "javascript.options.blinterp": false, "javascript.options.native_regexp": false } : {} },
  },
});

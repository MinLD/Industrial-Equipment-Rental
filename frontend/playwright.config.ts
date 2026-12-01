import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  testIgnore: ["mobile-responsive.spec.ts", "site-responsive.spec.ts"],
  timeout: 30_000,
  expect: {
    timeout: 5_000,
  },
  fullyParallel: false,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3005",
    trace: "off",
  },
  webServer: {
    command: "PORT=3005 HOSTNAME=127.0.0.1 E2E_TEST_HARNESS=true node .next/standalone/server.js",
    url: "http://127.0.0.1:3005",
    reuseExistingServer: true,
    timeout: 60_000,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});

import { defineConfig } from "@playwright/test";
import baseConfig from "./playwright.config";

export default defineConfig({
  ...baseConfig,
  testMatch: "mobile-responsive.spec.ts",
  testIgnore: [],
  workers: 1,
  webServer: [
    { command: "node e2e/fixtures/order-list-backend.mjs", url: "http://127.0.0.1:3016/__requests", reuseExistingServer: false },
    {
      command: "PORT=3005 HOSTNAME=127.0.0.1 E2E_TEST_HARNESS=true BACKEND_API_URL=http://127.0.0.1:3016 node .next/standalone/server.js",
      url: "http://127.0.0.1:3005", reuseExistingServer: false, timeout: 60_000,
    },
  ],
});

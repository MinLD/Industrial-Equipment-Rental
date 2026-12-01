import { defineConfig } from "@playwright/test";
import baseConfig from "./playwright.config";

export default defineConfig({
  ...baseConfig,
  testMatch: "site-responsive.spec.ts",
  testIgnore: [],
  timeout: 60_000,
  workers: 2,
  use: { ...baseConfig.use, baseURL: "http://127.0.0.1:3009", screenshot: "only-on-failure", actionTimeout: 10_000 },
  webServer: [
    { command: "node e2e/fixtures/responsive-backend.mjs", url: "http://127.0.0.1:3017/__ready", reuseExistingServer: false },
    { command: "PORT=3009 HOSTNAME=127.0.0.1 E2E_TEST_HARNESS=true BACKEND_API_URL=http://127.0.0.1:3017 node .next/standalone/server.js", url: "http://127.0.0.1:3009", reuseExistingServer: false, timeout: 60_000 },
  ],
});

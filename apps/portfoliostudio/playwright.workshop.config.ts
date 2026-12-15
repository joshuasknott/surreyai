import { defineConfig } from "@playwright/test";
import base from "./playwright.config";
process.env.PORTFOLIO_TEST_PORT = "8797";
const origin = "http://127.0.0.1:8797";

export default defineConfig({
  ...base,
  testMatch: [
    "load-read.spec.ts",
    "cloud-flow.spec.ts",
    "google-auth.spec.ts",
    "workshop-resilience.spec.ts",
  ],
  outputDir: "./output/workshop-readiness/browser-results",
  use: { ...base.use, baseURL: origin },
  webServer: {
    command: "node scripts/test-server.mjs", url: origin, timeout: 120_000,
    reuseExistingServer: false,
    env: { PORTFOLIO_TEST_PORT: "8797", PORTFOLIO_TEST_RUNTIME: "output/workshop-runtime", PORTFOLIO_TEST_DB: "output/workshop-db" },
  },
});

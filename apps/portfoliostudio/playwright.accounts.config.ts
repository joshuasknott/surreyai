import { defineConfig } from "@playwright/test";
import base from "./playwright.config";
process.env.PORTFOLIO_TEST_PORT = "8799";
const origin = "http://127.0.0.1:8799";
export default defineConfig({
  ...base,
  testMatch: ["portfolio.spec.ts", "personalized-flow.spec.ts", "ai-personalized.spec.ts", "onboarding-review.spec.ts", "details-import.spec.ts", "autofill-audit.spec.ts", "ai-provider-onboarding.spec.ts"],
  outputDir: "./output/account-only-browser",
  use: {...base.use, baseURL: origin},
  webServer: {command:"node scripts/test-server.mjs",url:origin,timeout:120_000,reuseExistingServer:false,
    env:{PORTFOLIO_TEST_PORT:"8799",PORTFOLIO_TEST_RUNTIME:"output/account-runtime",PORTFOLIO_TEST_DB:"output/account-db"}},
});

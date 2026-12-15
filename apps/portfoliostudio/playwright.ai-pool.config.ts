import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: ["admin-ai-pool.spec.ts", "ai-personalized.spec.ts"],
  outputDir: "./output/ai-pool/browser-results",
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:8794",
    channel: process.env.CI ? undefined : "chrome",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npx vite preview --host 127.0.0.1 --port 8794 --strictPort",
    url: "http://127.0.0.1:8794",
    reuseExistingServer: false,
  },
});

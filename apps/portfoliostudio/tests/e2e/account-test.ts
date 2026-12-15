import { test as base, expect } from "@playwright/test";
export { expect, request } from "@playwright/test";
export type { Page, TestInfo } from "@playwright/test";
// Editing scenarios start with a real account. Explicit authentication and
// signed-out route coverage use the unmodified Playwright fixture.
export const test = base.extend({
  page: async ({ page, baseURL }, use) => {
    const origin = new URL(baseURL!).origin;
    const response = await page.request.post("/api/auth/signup", {
      headers: { Origin: origin },
      data: {
        name: "Workshop Browser QA",
        email: `browser-qa-${crypto.randomUUID()}@example.test`,
        password: "Workshop browser test password 2026",
      },
    });
    expect(response.status()).toBe(201);
    await use(page);
  },
});

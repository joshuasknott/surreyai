import { test, expect, type Page } from "@playwright/test";
import { templates } from "../../src/data/templates";

const origin = `http://127.0.0.1:${process.env.PORTFOLIO_TEST_PORT || "8788"}`;
test("private routes require an account, preserve the destination, and public portfolios remain viewable", async ({
  page,
  browser,
}, testInfo) => {
  for (const path of [
    "/new?design=studio-broadsheet-v1",
    "/dashboard",
    "/editor/local_test",
    "/publish/local_test",
    "/settings/local_test",
  ]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/auth\?/);
    expect(new URL(page.url()).searchParams.get("next")).toBe(path);
    await expect(
      page.getByText("Return with a private editing key"),
    ).toHaveCount(0);
    await expect(page.getByLabel("Email", { exact: true })).toBeVisible();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("account-signin-mobile.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  const project = await accountProject(page);
  await page.goto(`/publish/${project.id}`);
  await page
    .getByRole("button", { name: "Publish portfolio", exact: true })
    .click();
  await expect(page.locator(".publish-success")).toContainText(
    "Live and ready to share",
  );
  await expect(page.getByText("Download private editing key")).toHaveCount(0);
  const publicUrl = await page
    .locator(".published-address a")
    .getAttribute("href");
  await page.screenshot({
    path: testInfo.outputPath("account-published-desktop.png"),
    fullPage: true,
  });
  const fresh = await browser.newContext();
  try {
    const publicPage = await fresh.newPage();
    await publicPage.goto(publicUrl!);
    await expect(publicPage.getByRole("heading", { name: project.document.profile.name, exact: true })).toBeVisible();
    const response = await fresh.request.get(
      `${origin}/api/projects/${project.id}`,
    );
    expect(response.status()).toBe(401);
  } finally {
    await fresh.close();
  }
});
async function accountProject(page: Page) {
  const signup = await page.request.post(`${origin}/api/auth/signup`, {
    headers: { Origin: origin },
    data: {
      name: "Resilience QA",
      email: `resilience-${crypto.randomUUID()}@example.test`,
      password: "Workshop test password 2026",
    },
  });
  expect(signup.status()).toBe(201);
  const csrf = decodeURIComponent(
    (await page.context().cookies()).find((c) => c.name === "ps_csrf")!.value,
  );
  const created = await page.request.post(`${origin}/api/projects`, {
    headers: { Origin: origin, "X-Portfolio-CSRF": csrf },
    data: { document: structuredClone(templates[0].document) },
  });
  expect(created.status()).toBe(201);
  return (await created.json()).project;
}

test("publishing waits for edits made during an in-flight save and tolerates a lost publish response", async ({
  page,
}) => {
  const project = await accountProject(page);
  await page.goto(`/editor/${project.id}`);
  await page.getByLabel("Portfolio name").fill("First workshop edit");
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let saves = 0;
  await page.route(`**/api/projects/${project.id}`, async (route) => {
    if (route.request().method() !== "PATCH") return route.continue();
    saves++;
    if (saves === 1) await gate;
    await route.continue();
  });
  await page.getByTitle("Save now", { exact: true }).click();
  await expect.poll(() => saves).toBe(1);
  await page.getByLabel("Portfolio name").fill("Final workshop edit");
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/editor/${project.id}$`));
  release();
  await expect(page).toHaveURL(new RegExp(`/publish/${project.id}$`));
  const saved = await page.request.get(`/api/projects/${project.id}`);
  expect((await saved.json()).project.document.name).toBe(
    "Final workshop edit",
  );
  expect(saves).toBe(2);
  let publishes = 0;
  await page.route(`**/api/projects/${project.id}/publish`, async (route) => {
    publishes++;
    if (publishes === 1) {
      await route.fetch(); // server committed, but the browser loses its response
      return route.abort("failed");
    }
    await route.continue();
  });
  await page
    .getByRole("button", { name: "Publish portfolio", exact: true })
    .click();
  await expect(page.locator(".publish-success")).toContainText(
    "Live and ready to share",
  );
  expect(publishes).toBe(2);
});

test("failed saves retain recovery edits and resume when the browser comes online", async ({
  page,
}) => {
  const project = await accountProject(page);
  await page.goto(`/editor/${project.id}`);
  let fail = true;
  await page.route(`**/api/projects/${project.id}`, async (route) => {
    if (fail && route.request().method() === "PATCH")
      return route.abort("internetdisconnected");
    return route.continue();
  });
  await page
    .getByLabel("Portfolio name")
    .fill("Work survives interrupted Wi-Fi");
  await page.getByTitle("Save now", { exact: true }).click();
  await expect(page.locator(".save-status")).toContainText(
    "Save needs attention",
  );
  expect(
    await page.evaluate(
      (id) => localStorage.getItem(`portfolio-studio:backup:${id}`),
      project.id,
    ),
  ).toContain("Work survives interrupted Wi-Fi");
  fail = false;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.locator(".save-status")).toContainText("All changes saved");
  const saved = await page.request.get(`/api/projects/${project.id}`);
  expect((await saved.json()).project.document.name).toBe(
    "Work survives interrupted Wi-Fi",
  );
  expect(
    await page.evaluate(
      (id) => localStorage.getItem(`portfolio-studio:backup:${id}`),
      project.id,
    ),
  ).toBeNull();
});

test("signup explains network cooldown and keeps entered details", async ({
  page,
}) => {
  await page.route("**/api/auth/signup", (route) =>
    route.fulfill({
      status: 429,
      headers: { "Retry-After": "2" },
      json: {
        error: "This network is busy. Try again shortly.",
        code: "rate_limited",
      },
    }),
  );
  await page.goto("/auth?mode=signup");
  await page.getByLabel("Your name").fill("Workshop Student");
  await page.getByLabel("Email", { exact: true }).fill("workshop@example.test");
  await page
    .locator('input[autocomplete="new-password"]')
    .fill("A workshop passphrase 2026");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(
    page.getByRole("button", { name: /Try again in/ }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Create account" }),
  ).toBeEnabled();
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue(
    "workshop@example.test",
  );
});

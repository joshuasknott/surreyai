import { test, expect } from "@playwright/test";
import { getTemplate } from "../../src/data/templates";
import { poolSettingsSchema, routeLimitsSchema } from "../../shared/ai-pool";

for (const width of [1440, 390, 320]) {
  test(`admin pool saves quotas, encrypted-key inputs and fallback at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    let config: any = {
      pool: poolSettingsSchema.parse({}),
      providers: [
        {
          ...routeLimitsSchema.parse({}),
          id: "workers-ai",
          name: "Cloudflare",
          enabled: true,
          models: ["@cf/meta/llama-3.1-8b-instruct-fp8-fast"],
        },
      ],
    };
    let submitted: any;
    await page.route("**/api/**", async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/api/auth/session")
        return route.fulfill({
          json: {
            user: {
              id: "admin",
              name: "Workshop Admin",
              email: "admin@example.test",
              isAdmin: true,
            },
          },
        });
      if (path === "/api/config")
        return route.fulfill({
          json: {
            capabilities: {
              societyAI: true,
              apiKeys: true,
              accountConnections: [],
            },
          },
        });
      if (path === "/api/admin/ai/status")
        return route.fulfill({
          json: {
            requests: { requests: 60, active: 0 },
            paid: { money: 0 },
            providers: [],
          },
        });
      if (path === "/api/admin/ai/config") {
        if (route.request().method() === "PATCH") {
          submitted = route.request().postDataJSON();
          config = {
            ...submitted,
            providers: submitted.providers.map(({ apiKey, ...p }: any) => ({
              ...p,
              hasApiKey: Boolean(apiKey || p.hasApiKey),
            })),
          };
        }
        return route.fulfill({ json: { config } });
      }
      return route.fulfill({
        status: 404,
        json: { error: "Unexpected API call" },
      });
    });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/admin");
    await expect(
      page.getByRole("heading", { name: "Workshop allowance and fallback" }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Prepare $9 Zen workshop", exact: true })
      .click();
    // Identify each card by its uniquely labelled name field.
    const paidCard = page
      .locator("article")
      .filter({ has: page.locator('input[value="OpenCode Zen primary"]') });
    await expect(paidCard.getByLabel("Provider API key")).toHaveAttribute(
      "type",
      "password",
    );
    await paidCard
      .getByLabel("Provider API key")
      .fill("test-browser-only-provider-key");
    const enabled = paidCard.getByRole("checkbox", {
      name: "Disabled",
      exact: true,
    });
    await enabled.focus();
    await enabled.press("Space");
    await expect(
      paidCard.getByRole("checkbox", { name: "Enabled", exact: true }),
    ).toBeChecked();
    await expect(page.getByLabel("Paid budget / day (USD)")).toHaveValue("9");
    await expect(
      page.getByLabel("Total paid budget (USD, 0 = no extra cap)"),
    ).toHaveValue("9");
    await expect(page.getByLabel("Routing order")).toHaveValue("priority");
    await expect(paidCard.getByLabel("Models")).toHaveValue("glm-5.3-flash");
    await page.getByLabel("Enable paid providers within the budget").check();
    await page.getByLabel("Edits per student / day").fill("60");
    await page.getByRole("button", { name: "Save configuration" }).click();
    await expect(
      page.getByText("Society AI configuration saved."),
    ).toBeVisible();
    expect(submitted.pool).toMatchObject({
      paidEnabled: true,
      paidDailyBudgetMicros: 9_000_000,
      paidTotalBudgetMicros: 9_000_000,
      routingStrategy: "priority",
      userDailyRequests: 60,
    });
    expect(
      submitted.providers.filter((p: any) => p.provider === "groq"),
    ).toHaveLength(1);
    expect(submitted.providers[0]).toMatchObject({
      provider: "opencode-zen",
      models: ["glm-5.3-flash"],
      priority: 10,
    });
    expect(submitted.providers[1]).toMatchObject({
      provider: "groq",
      priority: 20,
      enabled: false,
    });
    await expect(paidCard.getByLabel("Provider API key")).toHaveValue("");
    const allowance = page.getByLabel("Edits per student / day");
    await allowance.focus();
    await expect(allowance).toBeFocused();
    expect(
      await allowance.evaluate((el) => getComputedStyle(el).boxShadow),
    ).not.toBe("none");
    const overflow = await page.evaluate(() =>
      Array.from(document.querySelectorAll("body *"))
        .filter((el) => el.getBoundingClientRect().right > innerWidth + 1)
        .map((el) => ({
          tag: el.tagName,
          cls: el.className,
          width: el.getBoundingClientRect().width,
          text: el.textContent?.slice(0, 60),
        })),
    );
    expect(overflow).toEqual([]);
    expect(errors).toEqual([]);
    await page.screenshot({
      path: `output/ai-pool/admin-${width}.png`,
      fullPage: true,
    });
  });
}

test("student settings use automatic Society AI and retain personal key controls", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const project = {
    id: "project-test",
    name: "Test portfolio",
    document: getTemplate("cobalt").document,
    revision: 1,
    aiMode: "society",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  let saved: any;
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session")
      return route.fulfill({
        json: {
          user: {
            id: "student",
            name: "Student",
            email: "student@example.test",
            isAdmin: false,
          },
        },
      });
    if (path === "/api/ai/settings") {
      if (route.request().method() === "PATCH")
        saved = route.request().postDataJSON();
      return route.fulfill({
        json: {
          settings: saved ?? {
            mode: "society",
            provider: "old-provider",
            hasApiKey: false,
          },
        },
      });
    }
    if (path === "/api/ai/providers")
      return route.fulfill({ json: { providers: [] } });
    if (path === "/api/projects/project-test")
      return route.fulfill({ json: { project } });
    if (path.endsWith("/versions"))
      return route.fulfill({ json: { versions: [] } });
    return route.fulfill({ json: {} });
  });
  await page.goto("/settings/project-test");
  await expect(
    page.getByText("Society AI chooses an available model automatically.", {
      exact: false,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("combobox", { name: "Provider", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Save AI settings" }).click();
  await expect(page.getByText("AI access settings saved.")).toBeVisible();
  expect(saved).toMatchObject({ mode: "society", provider: null });
  await page
    .getByRole("button", { name: "Use your own API key", exact: false })
    .click();
  await expect(
    page.getByRole("combobox", { name: "Provider", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("API key", { exact: true })).toHaveAttribute(
    "type",
    "password",
  );
});

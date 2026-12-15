import { test, expect, type Page } from "./account-test";
import { mkdir } from "node:fs/promises";

const output = process.env.PROVIDER_QA_OUTPUT || "output/design/ai-provider";
async function seed(
  page: Page,
  options: { signedIn?: boolean; savedKey?: boolean; guest?: boolean } = {},
) {
  await page.route("**/api/config", (route) =>
    route.fulfill({
      json: {
        capabilities: {
          societyAI: true,
          apiKeys: true,
          accountConnections: [],
        },
      },
    }),
  );
  await page.route("**/api/auth/session", (route) =>
    route.fulfill({
      json: {
        user:
          options.signedIn !== false
            ? {
                id: "provider-test",
                name: "Alex Morgan",
                email: "alex@example.com",
                guest: options.guest || false,
              }
            : null,
      },
    }),
  );
  await page.route("**/api/ai/settings", (route) =>
    route.fulfill({
      json: {
        settings: {
          mode: options.savedKey ? "key" : "society",
          provider: options.savedKey ? "openai" : null,
          hasApiKey: options.savedKey || false,
          updatedAt: null,
        },
      },
    }),
  );
  await page.goto("/new");
  if (options.guest) return;
  await page
    .getByRole("button", { name: "I’ll enter my details instead" })
    .click();
  await page
    .getByRole("textbox", { name: "Your name", exact: true })
    .fill("Alex Morgan");
  await page
    .getByRole("button", { name: "Choose a design", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Choose AI provider", exact: true })
    .click();
  await expect(page.getByText("Checking your AI settings…")).toHaveCount(0);
}

test("provider step matches desktop/mobile layout, supports keyboard and preserves selection", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await mkdir(output, { recursive: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await seed(page);
  await expect(
    page.getByRole("heading", { name: "Choose your AI provider." }),
  ).toBeVisible();
  await expect(
    page.getByRole("radio", { name: /Use Surrey AI/ }),
  ).toBeChecked();
  await page.screenshot({
    path: `${output}/ai-provider-desktop.png`,
    fullPage: true,
  });
  await page.getByRole("radio", { name: /Use Surrey AI/ }).focus();
  await page.keyboard.press("ArrowDown");
  await expect(
    page.getByRole("radio", { name: /Use an API key/ }),
  ).toBeChecked();
  await expect(page.getByRole("radio")).toHaveCount(2);
  await page.reload();
  await expect(
    page.getByRole("radio", { name: /Use an API key/ }),
  ).toBeChecked();
  await expect(page.getByLabel("API key", { exact: true })).toBeVisible();
  const model = page.locator('input[list="onboarding-ai-models"]');
  await expect(model).toHaveAttribute("placeholder", "gpt-5-mini");
  await expect(page.locator('#onboarding-ai-models option[value="gpt-6.3-astra"]')).toHaveCount(1);
  await model.fill("gpt-6.3-astra");
  await page.setViewportSize({ width: 320, height: 900 });
  await expect(model).toHaveValue("gpt-6.3-astra");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("radio", { name: /Use Surrey AI/ }).check();
  for (const width of [768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true);
    await page.screenshot({
      path: `${output}/ai-provider-${width}.png`,
      fullPage: true,
    });
  }
  await page.getByRole("button", { name: "Open my editor" }).click();
  await expect(page).toHaveURL(/\/editor\/project_/);
  expect(errors).toEqual([]);
});

test("a stale guest session is redirected before starting any portfolio work", async ({
  page,
}) => {
  await seed(page, { signedIn: true, guest: true });
  await expect(page).toHaveURL(/\/auth\?next=/);
  await expect(page.getByLabel("Email", { exact: true })).toBeVisible();
});

test("API key is saved to the server and the draft uses key mode, without browser secret storage", async ({
  page,
}) => {
  await seed(page, { signedIn: true });
  await page.getByRole("radio", { name: /Use an API key/ }).check();
  await page
    .getByRole("combobox", { name: "Provider", exact: true })
    .selectOption("anthropic");
  await page
    .getByLabel("API key", { exact: true })
    .fill("fake-test-key-not-a-secret");
  await page.getByLabel(/Model/).fill("test-model");
  let saved: Record<string, unknown> = {};
  await page.route("**/api/ai/settings", (route) => {
    if (route.request().method() === "PATCH")
      saved = route.request().postDataJSON();
    return route.fulfill({
      json: {
        settings: {
          mode: "key",
          provider: "anthropic",
          hasApiKey: true,
          updatedAt: null,
        },
      },
    });
  });
  await page.getByRole("button", { name: "Open my editor" }).click();
  await expect(page).toHaveURL(/\/editor\/project_/);
  expect(saved).toMatchObject({
    mode: "key",
    provider: "anthropic",
    apiKey: "fake-test-key-not-a-secret",
  });
  const browserStorage = await page.evaluate(() =>
    JSON.stringify({ ...localStorage, ...sessionStorage }),
  );
  expect(browserStorage).not.toContain("fake-test-key-not-a-secret");
  const savedProject = await page.request.get(
    `/api/projects/${page.url().split("/").pop()}`,
  );
  expect((await savedProject.json()).project.aiMode).toBe("key");
});

test("changing provider requires a new key, and failed saves remain on onboarding", async ({
  page,
}) => {
  await seed(page, { signedIn: true, savedKey: true });
  await page
    .getByRole("combobox", { name: "Provider", exact: true })
    .selectOption("gemini");
  await expect(page.getByLabel("API key", { exact: true })).toHaveAttribute(
    "required",
    "",
  );
  await page
    .getByLabel("API key", { exact: true })
    .fill("fake-test-key-not-a-secret");
  await page.route("**/api/ai/settings", (route) =>
    route.request().method() === "PATCH"
      ? route.fulfill({
          status: 503,
          json: { error: "Key storage temporarily unavailable." },
        })
      : route.fallback(),
  );
  await page.getByRole("button", { name: "Open my editor" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Key storage temporarily unavailable.",
  );
  await expect(page).toHaveURL(/\/new$/);
  await page.reload();
  await expect(page.getByLabel("API key", { exact: true })).toHaveValue("");
});

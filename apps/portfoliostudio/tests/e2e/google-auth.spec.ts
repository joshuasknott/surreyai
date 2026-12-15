import { test, expect, type Page } from "@playwright/test";
import { templates } from "../../src/data/templates";

// Google's account chooser is external. These browser tests exercise the GIS
// callback contract; signed JWT verification is covered by google-auth.test.ts.
async function googleUi(page: Page) {
  await page.route("**/api/auth/google/config", (route) =>
    route.fulfill({
      json: { clientId: "browser-test.apps.googleusercontent.com" },
    }),
  );
  await page.route("**/api/auth/google/challenge", (route) =>
    route.fulfill({ json: { nonce: "browser-test-nonce" } }),
  );
  await page.route("https://accounts.google.com/gsi/client", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `window.google = { accounts: { id: {
      initialize(options) { this.options = options; },
      renderButton(container, options) {
        const button = document.createElement('button');
        button.type = 'button'; button.textContent = 'Continue with Google';
        button.style.cssText = 'height:40px;border:1px solid #dadce0;border-radius:4px;background:white;color:#3c4043;width:' + options.width + 'px';
        button.onclick = () => this.options.callback({credential:'browser-test-credential'});
        container.append(button);
      }
    } } };`,
    }),
  );
}
async function realSession(page: Page) {
  const origin = new URL(page.url()).origin;
  const response = await page.request.post("/api/auth/signup", {
    headers: { Origin: origin },
    data: {
      name: "Google Browser Test",
      email: `google-browser-${crypto.randomUUID()}@example.test`,
      password: "a browser testing passphrase",
    },
  });
  expect(response.ok()).toBe(true);
  return (await response.json()).user;
}

test("unconfigured Google stays hidden and editing-key recovery is removed", async ({
  page,
}) => {
  await page.goto("/auth?mode=signup");
  await expect(
    page.getByText("YOUR OWN LITTLE CORNER OF THE INTERNET"),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Continue with Google" }),
  ).toHaveCount(0);
  await expect(page.getByLabel("Your name")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Return with a private editing key" }),
  ).toHaveCount(0);
  await page.goto("/auth?mode=guest");
  await expect(page.getByLabel("Private editing key")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Sign in", exact: true }),
  ).toBeVisible();
});

test("Google signup saves a local draft and resumes its publishing route without a recovery step", async ({
  page,
}) => {
  await googleUi(page);
  await page.route("**/api/auth/google", async (route) => {
    expect(route.request().postDataJSON().credential).toBe(
      "browser-test-credential",
    );
    await route.fulfill({ json: { user: await realSession(page) } });
  });
  await page.goto("/");
  const id = `local_${crypto.randomUUID()}`;
  const document = structuredClone(templates[0].document);
  document.name = "Google draft preservation";
  await page.evaluate(
    ({ id, document }) => {
      const now = new Date().toISOString();
      localStorage.setItem(
        "portfolio-studio:drafts:v1",
        JSON.stringify([
          {
            id,
            name: document.name,
            document,
            revision: 0,
            createdAt: now,
            updatedAt: now,
            publishedAt: null,
            slug: null,
            aiMode: "society",
            archived: false,
          },
        ]),
      );
    },
    { id, document },
  );
  await page.goto(`/auth?mode=signup&draft=${id}&intent=publish`);
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page).toHaveURL(/\/publish\/project_/);
  await expect(
    page.getByRole("heading", { name: "Keep this somewhere safe." }),
  ).toHaveCount(0);
  const projects = await (await page.request.get("/api/projects")).json();
  expect(
    projects.projects.some(
      (project: { name: string }) =>
        project.name === "Google draft preservation",
    ),
  ).toBe(true);
});

test("existing account linking focuses the password, retains errors, and resumes next", async ({
  page,
}) => {
  await googleUi(page);
  await page.route("**/api/auth/google", async (route) => {
    const body = route.request().postDataJSON();
    if (!body.password)
      return route.fulfill({
        status: 409,
        json: {
          error: "Enter your existing password once to connect Google.",
          code: "google_password_required",
        },
      });
    if (body.password !== "existing password")
      return route.fulfill({
        status: 401,
        json: {
          error: "That password is incorrect.",
          code: "google_password_incorrect",
        },
      });
    await route.fulfill({ json: { user: await realSession(page) } });
  });
  await page.goto("/auth?next=/designs");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  const password = page.getByLabel("Existing account password");
  await expect(password).toBeFocused();
  await expect(page.getByLabel("Email", { exact: true })).toBeHidden();
  await password.fill("wrong password");
  await page
    .getByRole("button", { name: "Connect Google and continue" })
    .click();
  await expect(page.getByText("That password is incorrect.")).toBeVisible();
  await password.fill("existing password");
  await page
    .getByRole("button", { name: "Connect Google and continue" })
    .click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/designs");
});

test("Google failure leaves email login usable, and retry obtains a fresh challenge", async ({
  page,
}) => {
  await googleUi(page);
  let attempts = 0;
  await page.route("**/api/auth/google/challenge", (route) => {
    attempts++;
    return route.fulfill({ json: { nonce: `attempt-${attempts}` } });
  });
  await page.route("**/api/auth/google", (route) =>
    route.fulfill({
      status: 401,
      json: {
        code: "google_expired",
        error: "This Google sign-in expired. Try Google again.",
      },
    }),
  );
  await page.goto("/auth");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(
    page.getByText("This Google sign-in expired. Try Google again."),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Sign in", exact: true }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Try Google again" }).click();
  await expect(
    page.getByRole("button", { name: "Continue with Google" }),
  ).toBeVisible();
  expect(attempts).toBe(2);
});

test("sign-in controls fit desktop and mobile and have visible keyboard focus", async ({
  page,
}, testInfo) => {
  await googleUi(page);
  await page.goto("/auth?mode=signup");
  await expect(
    page.getByRole("button", { name: "Continue with Google" }),
  ).toBeVisible();
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true);
    const button = page.getByRole("button", { name: "Continue with Google" });
    await expect
      .poll(() =>
        button.evaluate(
          (node) =>
            parseInt((node as HTMLElement).style.width) ===
            Math.floor(
              Math.min(400, node.closest(".google-sign-in")!.clientWidth),
            ),
        ),
      )
      .toBe(true);
    await button.focus();
    await expect(button).toBeFocused();
    await expect
      .poll(() =>
        button.evaluate((node) => getComputedStyle(node).outlineStyle),
      )
      .not.toBe("none");
    await page.screenshot({
      path: testInfo.outputPath(`auth-${width}.png`),
      fullPage: true,
    });
  }
});

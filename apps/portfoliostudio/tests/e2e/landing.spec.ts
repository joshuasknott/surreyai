import { expect, test } from "@playwright/test";

test("landing adapts to desktop, tablet and small phones without losing controls", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "A portfolio thatfeels like you.",
    );
    await page.evaluate(() => document.fonts.ready);
    const images = page.locator(".studio-landing img");
    for (const img of await images.all()) {
      if (await img.isVisible()) await img.scrollIntoViewIfNeeded();
    }
    await expect
      .poll(() =>
        images.evaluateAll((items) =>
          items.every(
            (item) =>
              !(item as HTMLImageElement).offsetParent ||
              ((item as HTMLImageElement).complete &&
                (item as HTMLImageElement).naturalWidth > 0),
          ),
        ),
      )
      .toBe(true);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    const controls = await page
      .locator(".studio-landing a:not(.studio-skip), .studio-landing button")
      .evaluateAll((items) =>
        items.map((item) => {
          const bounds = item.getBoundingClientRect();
          return {
            text: item.textContent,
            width: bounds.width,
            height: bounds.height,
            right: bounds.right,
            left: bounds.left,
          };
        }),
      );
    for (const control of controls) {
      expect(control.height, String(control.text)).toBeGreaterThanOrEqual(44);
      expect(control.left, String(control.text)).toBeGreaterThanOrEqual(0);
      expect(control.right, String(control.text)).toBeLessThanOrEqual(width);
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      path: testInfo.outputPath(`landing-${width}.png`),
      fullPage: true,
    });
    await page.getByRole("button", { name: "Edit text", exact: true }).click();
    await page
      .getByLabel("Sample portfolio headline")
      .fill("A student with ideas to share");
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await expect(page.locator("#sample-headline")).toHaveText(
      "A student with ideas to share",
    );
    await expect(
      page.getByRole("button", { name: "Edit text", exact: true }),
    ).toBeFocused();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  }
  expect(errors).toEqual([]);
});

test("landing links open existing designs, onboarding, sign-in and legal pages", async ({
  page,
}) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to content" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#studio-main")).toBeFocused();
  for (const [name, id] of [
    ["Broadsheet", "studio-broadsheet-v1"],
    ["Meridian", "studio-meridian-v1"],
    ["Atelier", "studio-atelier-v1"],
  ]) {
    await page.goto("/");
    await page
      .getByRole("link", { name: `Preview ${name} design`, exact: true })
      .click();
    await expect(page).toHaveURL(new RegExp(`/designs\\?preview=${id}$`));
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByRole("dialog")).toContainText(name);
  }
  for (const [name, route] of [
    ["Create your portfolio", "new"],
    ["Start creating", "new"],
    ["Create a portfolio to edit with AI", "new"],
    ["Sign in", "auth"],
    ["Privacy", "privacy"],
    ["Terms", "terms"],
  ]) {
    await page.goto("/");
    await page.getByRole("link", { name, exact: true }).first().click();
    await expect(page).toHaveURL(new RegExp(`/${route}$`));
    await expect(page.locator("h1")).toBeVisible();
  }
});

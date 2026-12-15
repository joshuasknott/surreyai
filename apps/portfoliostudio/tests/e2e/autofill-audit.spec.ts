import { test, expect } from "./account-test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { studioDesigns } from "../../src/data/studio-designs";

const cases: { id: string; text: string }[] = JSON.parse(
  readFileSync(
    new URL("../fixtures/autofill/cases.json", import.meta.url),
    "utf8",
  ).replace(/^\uFEFF/, ""),
);
const text = (id: string) => cases.find((entry) => entry.id === id)!.text;
const file = (name: string) =>
  fileURLToPath(new URL(`../fixtures/autofill/${name}`, import.meta.url));

test("a scanned CV can recover through pasted text without carrying its error into designs", async ({
  page,
}) => {
  await page.goto("/new");
  await page.getByLabel("Upload your CV").setInputFiles(file("18-scanned.pdf"));
  await expect(page.getByRole("alert")).toContainText("looks like a scan");
  await page
    .getByRole("button", { name: "Paste CV text", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "CV text", exact: true })
    .fill(text("01-engineer"));
  await page
    .getByRole("button", { name: "Autofill from text", exact: true })
    .click();
  await expect(page.getByLabel("Your name", { exact: true })).toHaveValue(
    "Alex Morgan",
  );
  await expect(
    page.locator('[data-category="projects"] .review-entry'),
  ).toHaveCount(2);
  await page
    .getByRole("button", { name: "Choose a design", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Choose a starting point." }),
  ).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("refreshing CV text preserves manual writing through a review and reload", async ({
  page,
}) => {
  await page.goto("/new");
  await page
    .getByLabel("Upload your CV")
    .setInputFiles({
      name: "engineer.txt",
      mimeType: "text/plain",
      buffer: Buffer.from(text("01-engineer")),
    });
  await page
    .getByLabel("About you optional", { exact: true })
    .fill("My own introduction.");
  await page.getByText("Review imported text", { exact: true }).click();
  await page
    .getByLabel("Imported CV text", { exact: true })
    .fill(text("01-engineer").replace("Alex Morgan", "Alexandra Morgan"));
  await page
    .getByRole("button", { name: "Refresh details from CV", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Review imported changes",
    exact: true,
  });
  await expect(dialog).toContainText("My own introduction.");
  await dialog
    .getByRole("button", { name: "Apply imported changes", exact: true })
    .click();
  await expect(page.getByLabel("Your name", { exact: true })).toHaveValue(
    "Alexandra Morgan",
  );
  await expect(
    page.getByLabel("About you optional", { exact: true }),
  ).toHaveValue("My own introduction.");
  await page.reload();
  await expect(
    page.getByLabel("About you optional", { exact: true }),
  ).toHaveValue("My own introduction.");
});

test("unknown sections stay available for classification and prevent unsupported recommendations", async ({
  page,
}) => {
  await page.goto("/new");
  await page
    .getByLabel("Upload your CV")
    .setInputFiles({
      name: "headings.txt",
      mimeType: "text/plain",
      buffer: Buffer.from(text("09-headings")),
    });
  await expect(
    page.getByRole("heading", {
      name: "Professional Memberships",
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Choose a design", exact: true })
    .click();
  await expect(page.locator(".design-recommended")).toHaveCount(0);
  await page.getByRole("button", { name: "Details", exact: true }).click();
  await page
    .getByRole("button", { name: "Add this section", exact: true })
    .click();
  await page
    .getByRole("checkbox", {
      name: "I’ve checked these details against my CV",
      exact: true,
    })
    .click();
  await expect(page.locator('[data-category="achievements"]')).toContainText(
    "Fictional Research Network",
  );
  await page
    .getByRole("button", { name: "Choose a design", exact: true })
    .click();
  await expect(page.locator(".design-recommended")).toHaveCount(1);
});

for (const name of ["16-two-column-rows.pdf", "17-two-column-blocks.pdf"]) {
  test(`${name} preserves complete sections and independent project links`, async ({
    page,
  }) => {
    await page.goto("/new");
    await page.getByLabel("Upload your CV").setInputFiles(file(name));
    await expect(page.getByLabel("Headline", { exact: true })).toHaveValue(
      "Graduate software engineer",
    );
    for (const [category, count] of [
      ["education", 1],
      ["experience", 2],
      ["projects", 2],
      ["volunteering", 1],
      ["interests", 2],
      ["achievements", 1],
    ] as const)
      await expect(
        page.locator(`[data-category="${category}"] .review-entry`),
      ).toHaveCount(count);
    await expect(page.locator('[data-category="skills"] input')).toHaveCount(5);
    await expect(
      page.locator('[data-category="projects"] a').first(),
    ).toHaveAttribute("href", "https://campus-routes.example.org/");
    await expect(
      page.locator('[data-category="projects"] a').last(),
    ).toHaveAttribute("href", "https://revision.example.org/");
  });
}

for (const design of studioDesigns.map((entry) => entry.name)) {
  test(`${design} gives its mobile heading usable width`, async ({ page }) => {
    await page.goto("/new");
    await page
      .getByLabel("Upload your CV")
      .setInputFiles({
        name: "engineer.txt",
        mimeType: "text/plain",
        buffer: Buffer.from(text("01-engineer")),
      });
    await page
      .getByRole("button", { name: "Choose a design", exact: true })
      .click();
    await page
      .getByRole("button", { name: `Preview ${design}`, exact: true })
      .click();
    await page
      .getByRole("button", { name: "Mobile preview", exact: true })
      .click();
    const frame = page.frameLocator('iframe[title="Portfolio preview"]');
    const heading = frame.locator("h1");
    await expect(heading).toBeVisible();
    expect(
      await heading.evaluate(
        (element) => element.getBoundingClientRect().width,
      ),
    ).toBeGreaterThan(200);
    expect(
      await frame
        .locator("body")
        .evaluate(
          (element) =>
            element.scrollWidth <=
            element.ownerDocument.documentElement.clientWidth + 1,
        ),
    ).toBe(true);
  });
}

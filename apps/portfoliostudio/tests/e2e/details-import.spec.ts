import { test, expect, request, type Page } from "./account-test";
import JSZip from "jszip";
import { compoundCv } from "../fixtures/compound-cv";

const cv = [
  "Morgan Ellis",
  "Software engineering student",
  "Guildford, UK | morgan@example.com",
  "linkedin.com/in/morgan-ellis | github.com/morgan-ellis",
  "",
  "Personal Profile",
  "I build accessible tools for students and local communities.",
  "",
  "Education & Qualifications",
  "BSc Computer Science, University of Surrey, 2023–2026",
  "",
  "Professional Experience",
  "Software Intern",
  "Bright Labs",
  "June 2025 – September 2025",
  "• Built accessible reporting tools.",
  "• Improved keyboard navigation.",
  "",
  "Academic Projects",
  "Campus Route: A wayfinding prototype for new students.",
  "",
  "Volunteer Experience",
  "Mentor, Code Club, 2025–Present",
  "• Helped beginners learn Python.",
  "Technical Skills: TypeScript, Python, SQL",
  "Hobbies & Interests: Climbing; photography",
  "Awards & Achievements",
  "Hackathon finalist, 2025",
].join("\n");

async function cvFile(page: Page, extension: "txt" | "pdf" | "docx") {
  if (extension === "pdf") {
    const source = await page.context().newPage();
    await source.setContent(
      '<meta charset="utf-8"><style>body{font:12px Arial;white-space:pre-wrap;line-height:1.4}</style>',
    );
    await source.evaluate((text) => {
      document.body.textContent = text;
    }, cv);
    const buffer = await source.pdf({ format: "A4" });
    await source.close();
    return { name: "morgan-cv.pdf", mimeType: "application/pdf", buffer };
  }
  if (extension === "docx") {
    const zip = new JSZip();
    zip.file(
      "[Content_Types].xml",
      '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    );
    zip.file(
      "_rels/.rels",
      '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    );
    zip.file(
      "word/document.xml",
      `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${cv
        .split("\n")
        .map(
          (line) =>
            `<w:p><w:r><w:t>${line.replaceAll("&", "&amp;")}</w:t></w:r></w:p>`,
        )
        .join("")}</w:body></w:document>`,
    );
    return {
      name: "morgan-cv.docx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      buffer: await zip.generateAsync({ type: "nodebuffer" }),
    };
  }
  return {
    name: "morgan-cv.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(cv),
  };
}

async function importCv(page: Page) {
  await page.goto("/new");
  await page
    .getByLabel("Upload your CV")
    .setInputFiles(await cvFile(page, "txt"));
  await expect(page.getByLabel("Your name", { exact: true })).toHaveValue(
    "Morgan Ellis",
  );
}

test("skills use title-only rows and restoring a draft removes equivalent links without replacing edits", async ({
  page,
}, testInfo) => {
  await importCv(page);
  await page
    .getByRole("textbox", { name: "About you optional", exact: true })
    .fill("My own revised introduction.");
  await page.getByRole("button", { name: "Add a link", exact: true }).click();
  const duplicate = page.locator(".student-link-row").last();
  await duplicate.getByLabel("Label", { exact: true }).fill("LinkedIn");
  await duplicate
    .getByLabel("URL", { exact: true })
    .fill("https://www.linkedin.com/in/morgan-ellis/");
  await page.reload();
  await expect(
    page.getByRole("textbox", { name: "About you optional", exact: true }),
  ).toHaveValue("My own revised introduction.");
  await expect(page.locator(".student-link-row")).toHaveCount(2);
  const skills = page.locator('[data-category="skills"]');
  await expect(skills.getByRole("textbox")).toHaveCount(3);
  await expect(skills.getByRole("combobox")).toHaveCount(0);
  await expect(skills.locator("textarea, .student-entry-extras")).toHaveCount(
    0,
  );
  await skills
    .getByRole("textbox", { name: "Skill title", exact: true })
    .first()
    .fill("JavaScript");
  await skills.getByRole("button", { name: "Remove SQL", exact: true }).click();
  await skills.getByRole("button", { name: "Add skill", exact: true }).click();
  await skills
    .getByRole("textbox", { name: "Skill title", exact: true })
    .last()
    .fill("Design");
  await page.setViewportSize({ width: 320, height: 844 });
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await skills.getByRole("textbox").first().focus();
  await expect(skills.getByRole("textbox").first()).toBeFocused();
  await skills.screenshot({
    path: testInfo.outputPath("title-only-skills-mobile.png"),
  });
  await page.reload();
  await expect(skills.getByRole("textbox").first()).toHaveValue("JavaScript");
  await expect(skills.getByRole("textbox").last()).toHaveValue("Design");
});

test("compound CV headings and embedded PDF links survive import and local re-autofill", async ({
  page,
}, testInfo) => {
  const aiRequests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/ai/")) aiRequests.push(request.url());
  });
  const source = await page.context().newPage();
  await source.setContent(
    '<meta charset="utf-8"><style>body{font:10px Arial;line-height:1.3;white-space:pre-wrap;margin:20px}</style>',
  );
  await source.evaluate((text) => {
    for (const line of text.split("\n")) {
      const row = document.createElement("div");
      const linked = line.match(/^(.*?)Website (https?:\/\/\S+) (.*)$/);
      if (linked) {
        row.append(document.createTextNode(linked[1]));
        const link = document.createElement("a");
        link.href = linked[2];
        link.textContent = "Website";
        row.append(link, document.createTextNode(` ${linked[3]}`));
      } else row.textContent = line;
      document.body.append(row);
    }
  }, compoundCv);
  const pdf = await source.pdf({ format: "A4" });
  await source.close();
  await page.goto("/new");
  await page.getByLabel("Upload your CV").setInputFiles({
    name: "compound-cv.pdf",
    mimeType: "application/pdf",
    buffer: pdf,
  });
  await expect(page.getByLabel("Headline", { exact: true })).toHaveValue(
    "Final-year History & Politics student building software and leading student societies.",
  );
  await expect(page.getByLabel("About you optional")).toHaveValue(
    "Creator of StudyDesk; secured project funding and grew the Computing Society membership. Seeking graduate roles in product management and technology.",
  );
  for (const [name, count] of [
    ["Education", 1],
    ["Experience", 6],
    ["Volunteering", 2],
    ["Projects", 4],
    ["Skills", 18],
  ] as const) {
    const category = page.locator(`[data-category="${name.toLowerCase()}"]`);
    await expect(
      category.locator(name === "Skills" ? ".review-skill" : ".review-entry"),
    ).toHaveCount(count);
  }
  await expect(page.locator(".student-link-row")).toHaveCount(3);
  await page
    .getByRole("button", { name: "Edit projects", exact: true })
    .click();
  const projects = page.locator("details.student-category");
  const project = projects.locator("fieldset").first();
  await project.getByText("Links and images", { exact: false }).click();
  await expect(
    project.getByLabel("Link optional", { exact: true }),
  ).toHaveValue("https://desk.example.com/");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page
    .getByLabel("Profile photo optional")
    .setInputFiles("public/images/template-cobalt-sculpture.webp");
  const photo = page.getByAltText("Your profile photo", { exact: true });
  await expect(photo).toHaveAttribute("src", /^data:image\/webp/);
  const image = await photo.getAttribute("src");
  await page.getByText("Review imported text", { exact: true }).click();
  await page
    .getByLabel("Imported CV text")
    .fill(compoundCv.replace("Riley Harper", "Casey Blake"));
  await page
    .getByRole("button", { name: "Refresh details from CV", exact: true })
    .click();
  await expect(page.getByLabel("Your name", { exact: true })).toHaveValue(
    "Casey Blake",
  );
  await expect(page.getByRole("status")).toContainText(
    "Details updated from the imported text",
  );
  await expect(photo).toHaveAttribute("src", image!);
  for (const title of [
    "elected History Course Representative",
    "Trusted Tester Program",
  ]) {
    for (const [from, to] of [
      ["volunteering", "experience"],
      ["experience", "volunteering"],
    ]) {
      await page
        .getByRole("button", { name: `Edit ${from}`, exact: true })
        .click();
      const entry = page
        .locator("fieldset")
        .filter({ has: page.locator("legend", { hasText: title }) });
      await entry.getByLabel("Section", { exact: true }).selectOption(to);
      await expect(
        page.getByRole("status").filter({ hasText: "moved to" }),
      ).toContainText(`${title} moved to`);
      await page.getByRole("button", { name: "Done", exact: true }).click();
    }
  }
  await expect(
    page.locator('[data-category="experience"] .review-entry'),
  ).toHaveCount(6);
  await expect(
    page.locator('[data-category="volunteering"] .review-entry'),
  ).toHaveCount(2);
  await expect(
    page.locator('[data-category="volunteering"] .review-entry').last(),
  ).toContainText("access to pre-release features and feedback tools.");
  await page.setViewportSize({ width: 320, height: 844 });
  for (const name of ["Headline", "About you optional"]) {
    await expect
      .poll(() =>
        page
          .getByRole("textbox", { name, exact: true })
          .evaluate((field) => field.scrollHeight <= field.clientHeight),
      )
      .toBe(true);
  }
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("compound-import-mobile.png"),
    fullPage: true,
  });
  expect(aiRequests).toEqual([]);
  await page.reload();
  await expect(page.getByLabel("Your name", { exact: true })).toHaveValue(
    "Casey Blake",
  );
  await expect(
    page.locator('[data-category="volunteering"] .review-entry'),
  ).toHaveCount(2);
});

for (const extension of ["txt", "pdf", "docx"] as const) {
  test(`${extension.toUpperCase()} CV autofills the Add details fields and all seven sections locally`, async ({
    page,
  }) => {
    const aiRequests: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/api/ai/")) aiRequests.push(request.url());
    });
    await page.goto("/new");
    await page
      .getByLabel("Upload your CV")
      .setInputFiles(await cvFile(page, extension));
    await expect(page.getByLabel("Your name", { exact: true })).toHaveValue(
      "Morgan Ellis",
    );
    await expect(page.getByLabel("Headline", { exact: true })).toHaveValue(
      "Software engineering student",
    );
    await expect(page.getByLabel("About you optional")).toHaveValue(
      "I build accessible tools for students and local communities.",
    );
    await expect(page.getByLabel("Location optional")).toHaveValue(
      "Guildford, UK",
    );
    await expect(page.getByLabel("Email optional")).toHaveValue(
      "morgan@example.com",
    );
    await expect(page.locator(".student-link-row")).toHaveCount(2);
    for (const [name, count] of [
      ["Education", 1],
      ["Experience", 1],
      ["Projects", 1],
      ["Volunteering", 1],
      ["Skills", 3],
      ["Interests", 2],
      ["Achievements", 1],
    ] as const) {
      const category = page.locator(`[data-category="${name.toLowerCase()}"]`);
      await expect(
        category.locator(name === "Skills" ? ".review-skill" : ".review-entry"),
      ).toHaveCount(count);
    }
    const experience = page.locator("details.student-category").filter({
      has: page.locator(":scope > summary", { hasText: "Experience" }),
    });
    await page
      .getByRole("button", { name: "Edit experience", exact: true })
      .click();
    await expect(experience.getByLabel("Title", { exact: true })).toHaveValue(
      "Software Intern",
    );
    await expect(experience.getByLabel("Subtitle optional")).toHaveValue(
      "Bright Labs",
    );
    await expect(experience.getByLabel("Date optional")).toHaveValue(
      "June 2025 – September 2025",
    );
    await expect(
      experience.getByRole("textbox", {
        name: "Description optional",
        exact: true,
      }),
    ).toHaveValue(
      "Built accessible reporting tools. Improved keyboard navigation.",
    );
    await page.getByRole("button", { name: "Done", exact: true }).click();
    expect(aiRequests).toEqual([]);
    await page
      .getByRole("button", { name: "Choose a design", exact: true })
      .click();
    await expect(page.getByText("Choose a starting point.")).toBeVisible();
  });
}

test("device photo upload previews, survives CV review, and persists through local and cloud editing", async ({
  page,
}, testInfo) => {
  test.setTimeout(90_000);
  await importCv(page);
  await expect(page.getByText("Photo URL", { exact: false })).toHaveCount(0);
  const picker = page.getByLabel("Profile photo optional");
  const preview = page.getByAltText("Your profile photo", { exact: true });
  await picker.setInputFiles({
    name: "not-an-image.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("not an image"),
  });
  await expect(page.getByRole("alert")).toContainText(
    "Choose a JPG, PNG, WebP or GIF image.",
  );
  await expect(preview).toHaveCount(0);
  await picker.setInputFiles({
    name: "broken.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("not an image"),
  });
  await expect(page.getByRole("alert")).toContainText(
    "This image could not be opened.",
  );
  await picker.setInputFiles("public/images/template-cobalt-sculpture.webp");
  await expect(preview).toHaveAttribute("src", /^data:image\/webp;base64,/);
  await expect(page.getByRole("alert")).toHaveCount(0);
  const firstPhoto = await preview.getAttribute("src");
  await expect
    .poll(() =>
      preview.evaluate((image: HTMLImageElement) => image.naturalWidth),
    )
    .toBeGreaterThan(0);
  const photoButton = page.getByRole("button", {
    name: "Replace profile photo",
    exact: true,
  });
  await photoButton.focus();
  await expect(photoButton).toBeFocused();
  expect(
    await photoButton.evaluate(
      (button) => getComputedStyle(button).outlineStyle,
    ),
  ).toBe("solid");
  await page.screenshot({
    path: testInfo.outputPath("details-desktop.png"),
    fullPage: true,
  });
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true);
    await page.screenshot({
      path: testInfo.outputPath(`details-${width}.png`),
      fullPage: true,
    });
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.reload();
  await expect(preview).toHaveAttribute("src", firstPhoto!);
  await page
    .getByLabel("Upload your CV")
    .setInputFiles(await cvFile(page, "txt"));
  await expect(preview).toHaveAttribute("src", firstPhoto!);
  await picker.setInputFiles("public/images/template-neural-branch.webp");
  await expect.poll(() => preview.getAttribute("src")).not.toBe(firstPhoto);
  await page.getByRole("button", { name: "Remove photo", exact: true }).click();
  await expect(preview).toHaveCount(0);
  await picker.setInputFiles("public/images/template-cobalt-sculpture.webp");
  await expect(preview).toHaveAttribute("src", firstPhoto!);
  await page
    .getByRole("button", { name: "Choose a design", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Choose Atelier", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Choose AI provider", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Open my editor", exact: true })
    .click();
  await expect(page).toHaveURL(/\/editor\/project_/);
  const cloudId = page.url().split("/").pop()!;
  const canvas = page.frameLocator('iframe[title="Editable portfolio canvas"]');
  const projectResponse = await page.request.get(`/api/projects/${cloudId}`);
  const original = (await projectResponse.json()).project;
  expect(original.document.student.photo).toMatch(/^\/api\/assets\/asset_/);
  expect(original.document.profile.photo).toBe(original.document.student.photo);
  await page
    .locator(".editor-library-actions")
    .getByRole("button", { name: "Your information", exact: true })
    .click();
  const dialog = page.getByRole("dialog").last();
  await dialog.getByText("Optional profile image", { exact: false }).click();
  await dialog
    .getByLabel("Profile photo optional")
    .setInputFiles("public/images/template-neural-branch.webp");
  const cloudPreview = dialog.getByAltText("Your profile photo", {
    exact: true,
  });
  await expect(cloudPreview).toHaveAttribute("src", /^\/api\/assets\/asset_/);
  await expect(cloudPreview).not.toHaveAttribute(
    "src",
    original.document.student.photo,
  );
  const newPhoto = await cloudPreview.getAttribute("src");
  expect((await page.request.get(newPhoto!)).ok()).toBe(true);
  const anonymous = await request.newContext();
  expect(
    (await anonymous.get(new URL(newPhoto!, page.url()).href)).status(),
  ).toBe(404);
  await anonymous.dispose();
  await dialog
    .getByRole("button", { name: "Update my information", exact: true })
    .click();
  await page.getByTitle("Save now").click();
  await expect(page.locator(".save-status")).toContainText("All changes saved");
  await page.reload();
  const saved = (
    await (await page.request.get(`/api/projects/${cloudId}`)).json()
  ).project;
  expect(saved.document.student.photo).toBe(newPhoto);
  expect(saved.document.profile.photo).toBe(newPhoto);
  await expect(canvas.locator(`img[src="${newPhoto}"]`).first()).toBeVisible();
});

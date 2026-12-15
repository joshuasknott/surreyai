import { test, expect } from "./account-test";
import { mkdir } from "node:fs/promises";
import { studentProfileSchema } from "../../shared/student";

const output = "output/design/onboarding-review";
const student = studentProfileSchema.parse({
  name: "Alex Morgan",
  headline: "Designer & creative developer",
  bio: "I create thoughtful digital experiences and useful tools for everyday life.",
  education: [
    {
      id: "education",
      title: "BA Digital Design",
      subtitle: "Example University",
      date: "2023–2026",
    },
  ],
  experience: [
    {
      id: "experience",
      title: "Design Intern",
      subtitle: "North Studio",
      date: "2025",
      description:
        "Created accessible interfaces and tested prototypes with users.",
    },
  ],
  projects: [
    {
      id: "project",
      title: "Campus Guide",
      description: "A wayfinding tool that helps new students feel at home.",
    },
  ],
  volunteering: [
    {
      id: "volunteering",
      title: "Design Mentor",
      subtitle: "Community Studio",
      date: "2024–2025",
      description: "Helped beginners build confidence in digital design.",
    },
  ],
  skills: ["Figma", "TypeScript", "Research", "Prototyping"].map(
    (title, index) => ({ id: `skill-${index}`, title }),
  ),
});

test("continuous review keeps sections visible, edits accessible and responsive", async ({
  page,
}) => {
  await mkdir(output, { recursive: true });
  const cvPage = await page.context().newPage();
  await cvPage.setContent(
    "<style>body{font:14px Arial;white-space:pre-wrap;line-height:1.5}</style>",
  );
  await cvPage.evaluate((text) => {
    document.body.textContent = text;
  }, [student.name, student.headline, "", "Profile", student.bio, "", "Education", "BA Digital Design", "Example University", "2023–2026", "", "Experience", "Design Intern", "North Studio", "2025", student.experience[0].description, "", "Projects", "Campus Guide", student.projects[0].description, "", "Volunteering", "Design Mentor", "Community Studio", "2024–2025", student.volunteering[0].description, "", "Skills", "Figma, TypeScript, Research, Prototyping"].join("\n"));
  await cvPage.pdf({ path: `${output}/Alex_Morgan_CV.pdf`, format: "A4" });
  await cvPage.close();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 946, height: 1000 });
  await page.goto("/new");
  await page.evaluate(
    (profile) =>
      sessionStorage.setItem(
        "portfolio-studio:onboarding:v1",
        JSON.stringify({
          version: 1,
          entryIntent: "default",
          step: 0,
          manual: true,
          student: profile,
          filename: "Alex_Morgan_CV.pdf",
          cv: "Alex Morgan",
          design: "first-light",
        }),
      ),
    student,
  );
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "A little about you." }),
  ).toBeVisible();
  await expect(page.locator(".review-section")).toHaveCount(7);
  await expect(page.getByRole("tab")).toHaveCount(0);
  await page.screenshot({ path: `${output}/desktop.png`, fullPage: true });
  await page
    .getByRole("textbox", { name: "Skill title" })
    .last()
    .fill("Stakeholder coordination");
  await page
    .getByRole("button", { name: "Edit experience", exact: true })
    .click();
  await page.getByLabel("Title", { exact: true }).fill("Product Design Intern");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Product Design Intern" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Edit experience", exact: true }),
  ).toBeFocused();
  await page.getByLabel("Email optional").fill("alex@example.com");
  await page.getByRole("button", { name: "Add a link", exact: true }).click();
  await page.getByLabel("Label", { exact: true }).fill("LinkedIn");
  await page
    .getByLabel("URL", { exact: true })
    .fill("https://linkedin.com/in/alex-example");
  await page.screenshot({ path: `${output}/contact-desktop.png` });
  await expect(page.locator("header").getByText("Contact & links")).toHaveCount(
    0,
  );
  await expect(
    page.locator("main").getByRole("heading", { name: "Contact & links" }),
  ).toBeVisible();
  await page.getByText("Add a section", { exact: true }).click();
  await page
    .locator(".review-add-options")
    .getByRole("button", { name: "Achievements", exact: true })
    .click();
  await page.getByLabel("Title", { exact: true }).fill("Design award");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Design award" }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Product Design Intern" }),
  ).toBeVisible();
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await expect
      .poll(() =>
        page
          .getByRole("textbox", { name: "Skill title" })
          .last()
          .evaluate((input) => input.scrollWidth <= input.clientWidth),
      )
      .toBe(true);
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true);
    await page.screenshot({
      path: `${output}/review-${width}.png`,
      fullPage: true,
    });
    await expect(page.getByLabel("Email optional")).toHaveValue(
      "alex@example.com",
    );
    await expect
      .poll(() =>
        page
          .locator(".review-contact")
          .evaluate((section) => section.scrollWidth <= section.clientWidth),
      )
      .toBe(true);
    if (width === 320)
      await page
        .locator(".review-contact")
        .screenshot({ path: `${output}/contact-mobile.png` });
  }
  expect(errors).toEqual([]);
});

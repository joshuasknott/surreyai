import { mkdir, writeFile } from "node:fs/promises";
import { createPersonalizedPortfolio } from "../src/data/personalize";
import { templates } from "../src/data/templates";
import { getStudioDesign } from "../src/data/studio-designs";
import { renderPublicPortfolio } from "../server/ssr";
import samples from "../src/data/studio-samples.json";
import { studentCategories, studentProfileSchema } from "../shared/student";
const out = "output/studio-integration/pages";
await mkdir(out, { recursive: true });
const cases = [];
for (const template of templates)
  for (const sample of samples)
    for (const mode of [
      "normal",
      ...(sample.id === "F" ? ["stress"] : []),
      ...(sample.id === "E" ? ["no-images"] : []),
    ]) {
      const profile = studentProfileSchema.parse(sample.profile);
      if (mode === "stress") {
        profile.name = "Alexandra-Mae Fernández-Worthington van der Meer";
        profile.email = "";
        profile.links = [];
        for (const category of studentCategories)
          for (const item of profile[category]) {
            item.date = "";
            item.url = "";
          }
        profile.education[0].title =
          "An unusually detailed title concerning interdisciplinary research, communication and community participation across institutions";
        profile.education[0].description =
          "Detailed source text with a deliberately long description. This information must remain readable and available without cropping or invented summaries. ".repeat(
            14,
          );
      }
      if (mode === "no-images")
        for (const category of studentCategories)
          for (const item of profile[category]) item.image = "";
      const document = createPersonalizedPortfolio(template.id, profile);
      const slug = getStudioDesign(template.id)!.slug;
      const file = `${slug}-${sample.id}-${mode}.html`;
      await writeFile(
        `${out}/${file}`,
        renderPublicPortfolio(document, `http://127.0.0.1:5198/${file}`),
      );
      cases.push({
        slug,
        profile: sample.id,
        mode,
        file,
        name: profile.name,
        entries: document.sections
          .filter((section) => section.visible)
          .flatMap((section) => section.items.map((item) => item.id)),
        categories: document.sections
          .filter((section) => section.visible && section.sourceCategory)
          .map((section) => section.sourceCategory),
      });
    }
await writeFile(
  "output/studio-integration/expectations.json",
  JSON.stringify(
    {
      cases,
      designs: templates.map((template) => ({
        id: template.id,
        ...getStudioDesign(template.id),
      })),
    },
    null,
    2,
  ),
);
console.log(
  `Prepared ${cases.length} real production renderer pages for browser inspection.`,
);

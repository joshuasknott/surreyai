import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import JSZip from "jszip";
import { templates, getTemplate } from "../src/data/templates";
import {
  createPersonalizedPortfolio,
  switchPortfolioDesign,
  recommendDesigns,
  mergeStudentProfile,
} from "../src/data/personalize";
import { PortfolioRenderer } from "../src/portfolio/PortfolioRenderer";
import { portfolioSchema, type PortfolioDocument } from "../shared/portfolio";
import { studentCategories, studentProfileSchema } from "../shared/student";
import { renderPublicPortfolio } from "../server/ssr";
import { exportPortfolioSite, exportPortfolioSource } from "../src/lib/export";
import samples from "../src/data/studio-samples.json";

const profiles = samples.map((sample) => ({
  ...sample,
  profile: studentProfileSchema.parse(sample.profile),
}));
const content = (document: PortfolioDocument) => ({
  profile: document.profile,
  student: document.student,
  name: document.name,
  seo: document.seo,
  sections: document.sections.map(
    ({ style: _style, layout: _layout, ...section }) => section,
  ),
});
afterEach(() => vi.unstubAllGlobals());

describe("reviewed studio designs", () => {
  it("publishes twelve versioned choices without overwriting old template IDs", () => {
    expect(templates).toHaveLength(12);
    expect(new Set(templates.map((template) => template.id)).size).toBe(12);
    expect(
      templates.every((template) => /^studio-.*-v1$/.test(template.id)),
    ).toBe(true);
    for (const id of ["ledger", "signal", "signal-v2", "first-light", "cobalt"])
      expect(getTemplate(id).id).toBe(id);
  });
  it("shows the person's name once and separates repeated hero writing without changing saved content", () => {
    for (const template of templates) {
      const document = createPersonalizedPortfolio(
        template.id,
        profiles[0].profile,
      );
      document.sections[0].subtitle = "Research student.";
      document.sections[0].body = "Research student. I study public space.";
      const before = structuredClone(document);
      const markup = renderToStaticMarkup(
        React.createElement(PortfolioRenderer, { document }),
      );
      expect(markup.match(/>Samira Ellis</g)).toHaveLength(1);
      expect(markup.match(/Research student\./g)).toHaveLength(1);
      expect(markup).toContain("I study public space.");
      expect(document).toEqual(before);
    }
  });
  for (const sample of profiles)
    for (const template of templates)
      it(`${template.name} renders every reviewed record in profile ${sample.id}`, () => {
        const before = structuredClone(sample.profile);
        const document = createPersonalizedPortfolio(
          template.id,
          sample.profile,
        );
        portfolioSchema.parse(document);
        const markup = renderToStaticMarkup(
          React.createElement(PortfolioRenderer, { document }),
        );
        expect(markup).toContain(`data-template="${template.id}"`);
        for (const category of studentCategories)
          for (const item of sample.profile[category]) {
            expect(
              document.sections
                .flatMap((section) => section.items)
                .filter((record) => record.id === item.id),
            ).toHaveLength(1);
            expect(markup.split(`data-entry="${item.id}"`)).toHaveLength(2);
          }
        expect(sample.profile).toEqual(before);
        if (sample.id === "A") {
          expect(markup).not.toContain("<img");
          expect(markup).not.toContain('data-category="projects"');
          expect(markup).not.toContain("Synthetic");
        }
      });
  it("preserves edited writing, all records, metadata, images, links, hidden sections and order through all 864 switches", () => {
    for (const sample of profiles)
      for (const sourceTemplate of templates) {
        const original = createPersonalizedPortfolio(
          sourceTemplate.id,
          sample.profile,
        );
        original.profile.bio =
          "My edited introduction, independent of imported source.";
        original.profile.photo = "data:image/png;base64,aGVsbG8=";
        original.sections[0].body = "My custom hero writing.";
        original.sections[1].visible = false;
        original.sections[1].items[0].description =
          "My edited entry.\n\nA second paragraph.";
        original.sections[1].items[0].url = "https://example.com/my-work";
        original.sections.splice(2, 0, {
          ...structuredClone(original.sections[1]),
          id: "custom-note",
          sourceCategory: undefined,
          type: "text",
          visible: true,
          title: "My custom note",
          body: "Writing outside the imported CV.",
          items: [],
          buttonLabel: "Read more",
          buttonUrl: "https://example.com/note",
        });
        original.sections.reverse();
        const before = content(original);
        for (const target of templates) {
          const switched = switchPortfolioDesign(original, target.id);
          portfolioSchema.parse(switched);
          expect(content(switched)).toEqual(before);
          expect(
            content(switchPortfolioDesign(switched, sourceTemplate.id)),
          ).toEqual(before);
        }
        expect(content(original)).toEqual(before);
      }
  });
  it("keeps legacy canvas edits when moving into and back out of the new compositions", () => {
    const original = createPersonalizedPortfolio(
      "signal-v2",
      profiles[5].profile,
    );
    original.sections[0].title = "An edited headline";
    for (const template of templates)
      expect(
        content(
          switchPortfolioDesign(
            switchPortfolioDesign(original, template.id),
            "signal-v2",
          ),
        ),
      ).toEqual(content(original));
  });
  it("keeps manual entry edits when reviewed facts are updated after switching", () => {
    const profile = profiles[1].profile;
    const original = createPersonalizedPortfolio("studio-outline-v1", profile);
    const projects = original.sections.find(
      (section) => section.sourceCategory === "projects",
    )!;
    projects.items[0].description = "My edited project description";
    const next = structuredClone(profile);
    next.projects[0].description = "New imported source";
    next.skills.push({
      ...next.skills[0],
      id: "new-skill",
      title: "New skill",
    });
    const updated = mergeStudentProfile(
      switchPortfolioDesign(original, "studio-folio-v1"),
      next,
    ).document;
    expect(
      updated.sections
        .flatMap((section) => section.items)
        .find((item) => item.id === projects.items[0].id)?.description,
    ).toBe("My edited project description");
    expect(
      updated.sections
        .flatMap((section) => section.items)
        .some((item) => item.id === "new-skill"),
    ).toBe(true);
  });
  it("recommendations only reference available designs and ignore degree names", () => {
    for (const sample of profiles) {
      const before = recommendDesigns(sample.profile);
      const changed = structuredClone(sample.profile);
      changed.education.forEach((item) => (item.title = "Different degree"));
      expect(recommendDesigns(changed)).toEqual(before);
      expect(
        before.every((item) =>
          templates.some((template) => template.id === item.id),
        ),
      ).toBe(true);
      expect(recommendDesigns(changed, { needsReview: true })).toEqual([]);
    }
  });
  it("uses the same compositions in public SSR while excluding hidden and private CV text", () => {
    for (const template of templates) {
      const document = createPersonalizedPortfolio(
        template.id,
        profiles[5].profile,
      );
      document.student!.sourceText = "PRIVATE RAW CV MARKER";
      document.sections[1].body = "HIDDEN SECTION MARKER";
      document.sections[1].visible = false;
      const html = renderPublicPortfolio(
        document,
        "https://example.com/p/test",
      );
      expect(html).toContain(`data-template="${template.id}"`);
      expect(html).toContain(".studio-portfolio");
      expect(html).not.toContain("PRIVATE RAW CV MARKER");
      expect(html).not.toContain("HIDDEN SECTION MARKER");
    }
  });
  it("exports the new CSS and local assets while keeping private backup facts in source export only", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(new Uint8Array([137, 80, 78, 71]), {
            status: 200,
            headers: { "content-type": "image/png" },
          }),
      ),
    );
    const document = createPersonalizedPortfolio(
      "studio-atelier-v1",
      profiles[4].profile,
    );
    document.student!.sourceText = "PRIVATE CV BACKUP";
    const website = await JSZip.loadAsync(
      await (await exportPortfolioSite(document)).arrayBuffer(),
    );
    expect(
      await website.file("assets/portfolio.css")!.async("string"),
    ).toContain(":where(.studio-portfolio).t-atelier");
    expect(await website.file("index.html")!.async("string")).toContain(
      'data-template="studio-atelier-v1"',
    );
    expect(await website.file("index.html")!.async("string")).not.toContain(
      "PRIVATE CV BACKUP",
    );
    expect(await website.file("portfolio.json")!.async("string")).not.toContain(
      "PRIVATE CV BACKUP",
    );
    const backup = await JSZip.loadAsync(
      await (await exportPortfolioSource(document)).arrayBuffer(),
    );
    expect(await backup.file("portfolio.json")!.async("string")).toContain(
      "PRIVATE CV BACKUP",
    );
  });
});

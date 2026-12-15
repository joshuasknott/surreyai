import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  canvasStyles,
  editElement,
  elementPlacement,
  elementSelector,
  placeElement,
  placementAtWidth,
  removeElement,
} from "../shared/canvas";
import { portfolioSchema, type SelectedElement } from "../shared/portfolio";
import { publicPortfolioDocument } from "../shared/public-portfolio";
import { studentProfileSchema } from "../shared/student";
import {
  createPersonalizedPortfolio,
  switchPortfolioDesign,
} from "../src/data/personalize";
import { templates } from "../src/data/templates";
import { PortfolioRenderer } from "../src/portfolio/PortfolioRenderer";
import samples from "../src/data/studio-samples.json";
const original = () =>
  createPersonalizedPortfolio(
    "studio-outline-v1",
    studentProfileSchema.parse(samples[1].profile),
  );
const headline: SelectedElement = { sectionId: "hero", field: "subtitle" };

describe("interactive canvas content and layout", () => {
  it.each(samples)(
    "keeps every CV entry intact while customising $id across all designs",
    (sample) => {
      const profile = studentProfileSchema.parse(sample.profile);
      for (const template of templates) {
        const source = createPersonalizedPortfolio(template.id, profile);
        const target: SelectedElement = {
          sectionId: source.sections[0].id,
          field: "title",
        };
        const customised = placeElement(source, target, "desktop", {
          x: 30,
          y: 24,
          width: 500,
          fontSize: 64,
          viewport: 1140,
        });
        const mobile = placeElement(customised, target, "mobile", {
          width: 310,
          fontSize: 38,
          viewport: 390,
        });
        const cleared = editElement(mobile, target, "");
        const saved = portfolioSchema.parse(
          JSON.parse(JSON.stringify(cleared)),
        );
        expect(saved.student).toEqual(source.student);
        expect(saved.sections.map((section) => section.items)).toEqual(
          source.sections.map((section) => section.items),
        );
        const html = renderToStaticMarkup(
          createElement(PortfolioRenderer, { document: saved }),
        );
        expect(html).not.toContain("Click to add text");
        expect(html).not.toContain("<h1");
        expect(elementPlacement(saved, target, "desktop")).toEqual({});
      }
    },
  );
  it("removes cleared text on blur instead of inserting a placeholder, preserving the original CV", () => {
    for (const template of templates) {
      const document = createPersonalizedPortfolio(
        template.id,
        studentProfileSchema.parse(samples[1].profile),
      );
      const cleared = editElement(document, headline, " \n ");
      const html = renderToStaticMarkup(
        createElement(PortfolioRenderer, { document: cleared, editable: true }),
      );
      expect(html).not.toContain(
        'data-section-id="hero" data-field="subtitle"',
      );
      expect(html).not.toContain('data-placeholder="Click to add text"');
      expect(cleared.student).toEqual(document.student);
      expect(document.sections[0].subtitle).not.toBe("");
    }
  });
  it("removes an empty record and clears only the selected field from a complete record", () => {
    const document = original();
    const section = document.sections.find(
      (section) => section.sourceCategory === "skills",
    )!;
    const target: SelectedElement = {
      sectionId: section.id,
      field: "item",
      itemId: section.items[0].id,
      itemField: "title",
    };
    const next = editElement(document, target, "");
    expect(next.sections.find((s) => s.id === section.id)!.items).toHaveLength(
      section.items.length - 1,
    );
    expect(next.student).toEqual(document.student);
    const project = document.sections.find(
      (section) => section.sourceCategory === "projects",
    )!;
    const edited = editElement(
      document,
      {
        sectionId: project.id,
        field: "item",
        itemId: project.items[0].id,
        itemField: "description",
      },
      "",
    );
    expect(edited.sections.find((s) => s.id === project.id)!.items[0]).toEqual({
      ...project.items[0],
      description: "",
    });
  });
  it("keeps independent desktop/mobile geometry and survives schema/save round trips", () => {
    const document = original();
    const moved = placeElement(document, headline, "desktop", {
      x: 110,
      y: 36,
      width: 480,
      fontSize: 42,
      viewport: 1140,
    });
    const resized = placeElement(moved, headline, "mobile", {
      x: 0,
      y: 0,
      width: 320,
      fontSize: 24,
      viewport: 390,
    });
    const restored = portfolioSchema.parse(JSON.parse(JSON.stringify(resized)));
    expect(elementPlacement(restored, headline, "desktop")).toEqual({
      x: 110,
      y: 36,
      width: 480,
      fontSize: 42,
      viewport: 1140,
    });
    expect(elementPlacement(restored, headline, "mobile").fontSize).toBe(24);
    expect(restored.student).toEqual(document.student);
    expect(document.sections[0].elementStyles).toBeUndefined();
  });
  it("retains element positions and content through every template switch", () => {
    const document = placeElement(original(), headline, "desktop", {
      x: 86,
      y: 28,
      width: 360,
      viewport: 1140,
      fontFamily: "fraunces",
      color: "#542233",
      layer: 3,
    });
    for (const template of templates) {
      const next = switchPortfolioDesign(document, template.id);
      expect(elementPlacement(next, headline, "desktop")).toEqual(
        elementPlacement(document, headline, "desktop"),
      );
      expect(next.student).toEqual(document.student);
      expect(
        next.sections.map((s) => [s.id, s.title, s.subtitle, s.body, s.items]),
      ).toEqual(
        document.sections.map((s) => [
          s.id,
          s.title,
          s.subtitle,
          s.body,
          s.items,
        ]),
      );
    }
  });
  it("resets one device without deleting the other device or content", () => {
    const document = placeElement(
      placeElement(original(), headline, "desktop", { x: 44 }),
      headline,
      "mobile",
      { width: 300 },
    );
    const reset = placeElement(document, headline, "desktop", null);
    expect(elementPlacement(reset, headline, "desktop")).toEqual({});
    expect(elementPlacement(reset, headline, "mobile")).toEqual({ width: 300 });
    expect(reset.sections[0].subtitle).toBe(document.sections[0].subtitle);
  });
  it("normalises saved geometry before editing at another desktop width", () => {
    expect(
      placementAtWidth(
        { x: 114, width: 570, y: 44, fontSize: 32, viewport: 1140 },
        760,
      ),
    ).toEqual({ x: 76, width: 380, y: 44, fontSize: 32, viewport: 760 });
  });
  it("clearing an added text box removes its empty section and allows adding another", () => {
    const document = original();
    document.sections.push({
      ...document.sections[0],
      id: "element_custom",
      type: "text",
      title: "",
      subtitle: "",
      body: "My own words",
      image: "",
      items: [],
    });
    const next = editElement(
      document,
      { sectionId: "element_custom", field: "body" },
      "",
    );
    expect(
      next.sections.some((section) => section.id === "element_custom"),
    ).toBe(false);
    expect(next.student).toEqual(document.student);
  });
  it("removes selected images, groups and sections without touching canonical CV data", () => {
    const document = original();
    const section = document.sections.find(
      (section) => section.sourceCategory === "projects",
    )!;
    const next = removeElement(document, {
      sectionId: section.id,
      field: "item",
      itemId: section.items[0].id,
    });
    expect(next.sections.find((s) => s.id === section.id)!.items).toHaveLength(
      section.items.length - 1,
    );
    expect(next.student).toEqual(document.student);
    expect(
      removeElement(document, { sectionId: section.id, field: "section" })
        .sections,
    ).toHaveLength(document.sections.length - 1);
  });
  it("renders layout CSS in previews and public HTML but excludes hidden section styles", () => {
    const document = placeElement(original(), headline, "desktop", {
      x: 64,
      y: 18,
      width: 410,
      fontSize: 36,
      viewport: 1140,
    });
    const html = renderToStaticMarkup(
      createElement(PortfolioRenderer, { document }),
    );
    expect(html).toContain("@media(min-width:761px)");
    expect(html).toContain("font-size:36px!important");
    expect(html).not.toContain("canvas-element-outline");
    document.sections[0].visible = false;
    expect(canvasStyles(publicPortfolioDocument(document))).not.toContain(
      "font-size:36px",
    );
  });
  it("escapes selector IDs and rejects arbitrary CSS in the persisted model", () => {
    expect(
      elementSelector({ sectionId: 'evil</style>"', field: "body" }),
    ).not.toContain("</style>");
    const document = placeElement(original(), headline, "desktop", {
      color: "red;position:fixed",
    });
    expect(portfolioSchema.safeParse(document).success).toBe(false);
    expect(
      portfolioSchema.safeParse(
        placeElement(original(), headline, "desktop", { x: Infinity }),
      ).success,
    ).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { applyDocumentPatch } from "../server/ai-document-patch";
import { getTemplate } from "../src/data/templates";
import { studentProfileSchema } from "../shared/student";

describe("compact whole-portfolio edits", () => {
  const original = structuredClone(getTemplate("cobalt").document);
  original.student = studentProfileSchema.parse({ name: "Alex Test" });
  original.theme.radius = 23;
  original.sections[0].style.paddingTop = 123;
  it("changes the design without resetting absent defaults, images or student content", () => {
    const result = applyDocumentPatch(original, {
      theme: { accent: "#34D399" },
      sections: [{ id: original.sections[0].id, style: { paddingBottom: 40 } }],
    });
    expect(result.theme.radius).toBe(23);
    expect(result.theme.accent).toBe("#34D399");
    expect(result.sections[0].style.paddingTop).toBe(123);
    expect(result.sections[0].style.paddingBottom).toBe(40);
    expect(result.sections[0].image).toBe(original.sections[0].image);
    expect(result.student).toEqual(original.student);
    expect(original.theme.accent).not.toBe("#34D399");
  });
  it("moves sections and changes one item while preserving sibling items", () => {
    const source = structuredClone(original);
    source.sections[0].items = [
      {
        id: "a",
        title: "First",
        subtitle: "",
        description: "Keep this",
        image: "",
        imageAlt: "",
        url: "",
        tags: ["Python"],
        date: "",
      },
      {
        id: "b",
        title: "Second",
        subtitle: "",
        description: "Also keep",
        image: "",
        imageAlt: "",
        url: "",
        tags: [],
        date: "",
      },
    ];
    const result = applyDocumentPatch(source, {
      sections: [
        { id: source.sections[0].id, items: [{ id: "a", title: "Updated" }] },
      ],
      sectionOrder: [source.sections[1].id],
    });
    expect(result.sections[0].id).toBe(source.sections[1].id);
    const items = result.sections.find(
      (s) => s.id === source.sections[0].id,
    )!.items;
    expect(items).toEqual([
      { ...source.sections[0].items[0], title: "Updated" },
      source.sections[0].items[1],
    ]);
  });
  it("supports an explicit section removal and a complete new section", () => {
    const result = applyDocumentPatch(original, {
      removeSectionIds: [original.sections[1].id],
      sections: [
        { id: "new-text", type: "text", title: "New section", style: {} },
      ],
    });
    expect(result.sections.some((s) => s.id === original.sections[1].id)).toBe(
      false,
    );
    expect(result.sections.at(-1)?.id).toBe("new-text");
  });
  it.each([
    { theme: { accent: "red" } },
    { theme: { maxWidth: 99999 } },
    { student: { name: "Replacement" } },
    { sections: [{ id: "new-section" }] },
    { sectionOrder: ["missing"] },
    { removeSectionIds: original.sections.map((s) => s.id) },
    {
      sections: [
        { id: original.sections[0].id },
        { id: original.sections[0].id },
      ],
    },
    {
      profile: {
        links: [{ id: "x", label: "Unsafe", url: "javascript:alert(1)" }],
      },
    },
    JSON.parse('{"theme":{"__proto__":{"polluted":true}}}'),
  ])("rejects invalid or unsafe patches (%j)", (patch) => {
    expect(() => applyDocumentPatch(original, patch)).toThrow();
  });
});

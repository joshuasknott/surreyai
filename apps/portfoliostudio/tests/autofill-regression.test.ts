import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import {
  extractStudentProfile,
  studentCategories,
  sanitizeImportedStudentProfile,
  type StudentCategory,
} from "../shared/student";
import { mergeCvImport } from "../shared/student-review";
import { publicPortfolioDocument } from "../shared/public-portfolio";
import { portfolioSchema } from "../shared/portfolio";
import { templates } from "../src/data/templates";
import {
  createPersonalizedPortfolio,
  recommendDesigns,
  switchPortfolioDesign,
  mergeStudentProfile,
} from "../src/data/personalize";
import { PortfolioRenderer } from "../src/portfolio/PortfolioRenderer";
import {
  pdfTextWithReview,
  readCvWithReview,
  type PdfTextItemLike,
  type PdfAnnotationLike,
} from "../src/lib/import";

type Case = {
  id: string;
  text: string;
  expected: {
    name: string;
    counts: Partial<Record<StudentCategory, number>>;
    keep: string[];
    exclude?: string[];
  };
};
const fixtures = new URL("./fixtures/autofill/", import.meta.url);
const cases: Case[] = JSON.parse(
  readFileSync(new URL("cases.json", fixtures), "utf8").replace(/^\uFEFF/, ""),
);
const getCase = (id: string) => cases.find((item) => item.id === id)!;

async function pdfImport(name: string) {
  const data = new Uint8Array(await readFile(new URL(name, fixtures)));
  const task = pdfjs.getDocument({ data, useSystemFonts: true });
  const pdf = await task.promise;
  try {
    const pages = [];
    for (let index = 1; index <= pdf.numPages; index++) {
      const page = await pdf.getPage(index);
      const content = await page.getTextContent();
      pages.push(
        pdfTextWithReview(
          content.items as PdfTextItemLike[],
          (await page.getAnnotations()) as PdfAnnotationLike[],
        ),
      );
    }
    return {
      text: pages.map((item) => item.text).join("\n\n"),
      warnings: pages.flatMap((item) => item.warnings),
    };
  } finally {
    await task.destroy();
  }
}

describe("the synthetic CV audit corpus", () => {
  it.each(cases)(
    "keeps the facts and categories in $id",
    ({ text, expected }) => {
      const { profile } = extractStudentProfile(text);
      expect(profile.name).toBe(expected.name);
      for (const category of studentCategories)
        expect(profile[category], category).toHaveLength(
          expected.counts[category] || 0,
        );
      const serialized = JSON.stringify(profile);
      for (const marker of expected.keep) expect(serialized).toContain(marker);
      for (const marker of expected.exclude || [])
        expect(serialized).not.toContain(marker);
    },
  );

  it("retains distinct projects, compact roles, publication titles and numeric evidence", () => {
    const engineer = extractStudentProfile(getCase("01-engineer").text).profile;
    expect(engineer.projects.map((entry) => [entry.title, entry.url])).toEqual([
      ["Campus Routes", "https://campus-routes.example.org/"],
      ["Revision Cards", "https://revision.example.org/"],
    ]);
    expect(
      extractStudentProfile(getCase("06-creative").text).profile.projects.map(
        (entry) => entry.title,
      ),
    ).toEqual(["Riverside Festival", "Food Bank Guide", "Local Stories"]);
    expect(
      extractStudentProfile(getCase("08-inline").text).profile.experience.map(
        (entry) => [entry.title, entry.date],
      ),
    ).toEqual([
      ["Data Intern", "Jun–Aug 2025"],
      ["Peer Tutor", "2024–Present"],
    ]);
    const career = extractStudentProfile(
      getCase("04-career-change").text,
    ).profile;
    expect(career.experience[0]).toMatchObject({
      title: "Operations Manager",
      subtitle: "Cedar Hospitality",
      date: "03/2018 – 08/2025",
    });
    expect(career.experience[0].description).toContain("24 staff");
    expect(career.experience[0].description).toContain("18%");
    const researcher = extractStudentProfile(
      getCase("05-researcher").text,
    ).profile;
    expect(researcher.headline).toBe("Human-computer interaction researcher");
    expect(
      researcher.achievements
        .slice(0, 2)
        .map((entry) => [entry.title, entry.url]),
    ).toEqual([
      ["Accessible revision interfaces", "https://doi.org/10.0000/example-one"],
      ["Learning without a mouse", "https://doi.org/10.0000/example-two"],
    ]);
  });

  it("keeps unknown sections for local classification and exposes per-entry sources", () => {
    const result = extractStudentProfile(getCase("09-headings").text);
    expect(result.review.needsReview).toBe(true);
    expect(result.review.unclassified[0]).toMatchObject({
      heading: "Professional Memberships",
      text: "Member, Fictional Research Network, 2025",
    });
    expect(result.review.sources[result.profile.experience[0].id]).toContain(
      "42 customers",
    );
    expect(result.warnings.join(" ")).toContain("needs a category");
    const dense = extractStudentProfile(getCase("13-dense").text);
    expect(dense.warnings.join(" ")).toContain("limited to the first 40");
    expect(dense.review.needsReview).toBe(true);
  });

  it.each([
    "15-one-column.pdf",
    "16-two-column-rows.pdf",
    "17-two-column-blocks.pdf",
    "21-embedded-links.pdf",
  ])("imports real PDF text and links from %s", async (name) => {
    const result = await pdfImport(name);
    const { profile } = extractStudentProfile(result.text);
    expect(result.warnings).toEqual([]);
    for (const category of studentCategories)
      expect(profile[category], category).toHaveLength(
        getCase("01-engineer").expected.counts[category] || 0,
      );
    expect(profile.projects.map((entry) => entry.url)).toEqual([
      "https://campus-routes.example.org/",
      "https://revision.example.org/",
    ]);
    expect(profile.experience[0].description).toContain("28 colleagues");
    expect(profile.experience[0].subtitle).toBe("Bright Labs");
    expect(profile.projects[0].description).not.toContain(
      "View project website",
    );
  });

  it("reports uncertain gutters without confusing right-aligned dates for body columns", () => {
    const items = Array.from({ length: 6 }, (_, index) => [
      {
        str: `Job title ${index}`,
        transform: [1, 0, 0, 1, 40, 700 - index * 18],
        width: 100,
        height: 10,
        hasEOL: false,
      },
      {
        str: "2024–2025",
        transform: [1, 0, 0, 1, 420, 700 - index * 18],
        width: 70,
        height: 10,
        hasEOL: true,
      },
    ]).flat();
    const result = pdfTextWithReview(items);
    expect(result.warnings).toEqual([]);
    expect(result.text).toContain("Job title 0 2024–2025");
    const ambiguous = pdfTextWithReview(
      items.map((item, index) => ({
        ...item,
        str:
          index % 2
            ? "An unrelated paragraph in a second column"
            : "A paragraph continuing in the left column",
        width: 180,
      })),
    );
    expect(ambiguous.warnings.join(" ")).toContain("uncertain column layout");
  });

  it("makes character truncation explicit", async () => {
    const result = await readCvWithReview(
      new File(["x".repeat(40001)], "long.txt", { type: "text/plain" }),
    );
    expect(result.text).toHaveLength(40000);
    expect(result.warnings.join(" ")).toContain("truncated");
  });
});

describe("safe re-import and presets", () => {
  it("keeps a duplicate About hidden and updates an automatic contact empty state without undoing explicit visibility", () => {
    const before = extractStudentProfile(getCase("02-first-year").text).profile;
    const document = createPersonalizedPortfolio("portrait", before);
    const next = {
      ...before,
      bio: "An introduction added later.",
      email: "nia@example.com",
    };
    const merged = mergeStudentProfile(document, next).document;
    expect(
      merged.sections.find((section) => section.type === "about")?.visible,
    ).toBe(false);
    expect(
      merged.sections.find((section) => section.type === "contact")?.visible,
    ).toBe(true);
    merged.sections.find((section) => section.type === "contact")!.visible =
      false;
    expect(
      mergeStudentProfile(merged, next).document.sections.find(
        (section) => section.type === "contact",
      )?.visible,
    ).toBe(false);
  });
  it("does not invent manual conflicts when unedited records change positions between imports", () => {
    let previous = extractStudentProfile(getCase("01-engineer").text).profile;
    let current = structuredClone(previous);
    for (const cv of cases.slice(1)) {
      const incoming = extractStudentProfile(cv.text).profile;
      const result = mergeCvImport(current, previous, incoming);
      expect(result.preserved, cv.id).toEqual([]);
      current = result.profile;
      previous = incoming;
    }
  });
  it("preserves edits, deletions and photos while updating unchanged fields", () => {
    const before = extractStudentProfile(getCase("01-engineer").text).profile;
    const current = structuredClone(before);
    current.bio = "My own introduction.";
    current.experience[0].description = "My revised role description.";
    current.projects.splice(1, 1);
    current.photo = "/images/my-photo.webp";
    const incoming = structuredClone(before);
    incoming.name = "Alexandra Morgan";
    incoming.experience[0].date = "2025–2026";
    const result = mergeCvImport(current, before, incoming);
    expect(result.profile).toMatchObject({
      name: "Alexandra Morgan",
      bio: "My own introduction.",
      photo: current.photo,
    });
    expect(result.profile.experience[0]).toMatchObject({
      description: current.experience[0].description,
      date: "2025–2026",
    });
    expect(result.profile.projects).toHaveLength(1);
    expect(
      result.preserved.some((edit) => edit.current === "Removed by you"),
    ).toBe(true);
    expect(result.preserved.some((edit) => edit.label === "About")).toBe(true);
  });

  it("filters identity metadata from old saved public content without mutating private source or line breaks", () => {
    const student = extractStudentProfile(getCase("01-engineer").text).profile;
    const document = createPersonalizedPortfolio("signal-v2", student);
    const privateText =
      "Graduate engineer National Insurance Number: QQ 12 34 56 C Passport Number: TEST000000";
    document.profile.headline = privateText;
    document.seo.title = privateText;
    document.sections[0].subtitle = privateText;
    document.sections[1].body = "First paragraph.\n\nSecond paragraph.";
    const safe = publicPortfolioDocument(document);
    expect(JSON.stringify(safe)).not.toContain("QQ 12 34 56 C");
    expect(JSON.stringify(safe)).not.toContain("TEST000000");
    expect(safe.sections[1].body).toBe("First paragraph.\n\nSecond paragraph.");
    expect(document.profile.headline).toBe(privateText);
    const ai = sanitizeImportedStudentProfile({
      ...student,
      headline: privateText,
    });
    expect(ai.headline).toBe("Graduate engineer");
  });
  it("also removes labelled identity values without punctuation while retaining ordinary prose", () => {
    const student = extractStudentProfile(getCase("01-engineer").text).profile;
    expect(
      sanitizeImportedStudentProfile({
        ...student,
        headline: "Engineer NI Number QQ 12 34 56 C",
      }).headline,
    ).toBe("Engineer");
    expect(
      sanitizeImportedStudentProfile({
        ...student,
        headline: "Engineer Passport Number TEST000000",
      }).headline,
    ).toBe("Engineer");
    expect(
      sanitizeImportedStudentProfile({
        ...student,
        bio: "I research national insurance number formats and document the results.",
      }).bio,
    ).toBe(
      "I research national insurance number formats and document the results.",
    );
  });
  it("retains unsupported-language text for review instead of claiming a clean empty import", () => {
    const result = extractStudentProfile(
      "Casey Blake\ncasey@example.com\n\nAusbildung\nBeispiel Hochschule\n\nBerufserfahrung\nBeispiel Firma",
    );
    expect(result.review.needsReview).toBe(true);
    expect(result.review.unclassified[0].text).toContain("Beispiel Firma");
  });

  it("uses neutral titles, removes duplicate intros and hides contact without a destination in all ten designs", () => {
    const student = extractStudentProfile(getCase("01-engineer").text).profile;
    const sparse = extractStudentProfile(getCase("02-first-year").text).profile;
    for (const template of templates) {
      const document = createPersonalizedPortfolio(template.id, student);
      for (const section of document.sections.filter(
        (entry) => entry.sourceCategory,
      ))
        expect(section.title).not.toMatch(
          /coursework|writing|currently studying|lecture hall|my studies/i,
        );
      const markup = renderToStaticMarkup(
        React.createElement(PortfolioRenderer, { document }),
      );
      expect(markup.split(student.bio)).toHaveLength(2);
      const emptyContact = createPersonalizedPortfolio(template.id, sparse);
      expect(
        emptyContact.sections.some(
          (section) => section.type === "contact" && section.visible,
        ),
      ).toBe(false);
      const emptyMarkup = renderToStaticMarkup(
        React.createElement(PortfolioRenderer, { document: emptyContact }),
      );
      expect(emptyMarkup).not.toContain("Let’s connect");
      expect(emptyMarkup).not.toContain('href="#contact"');
    }
  });

  it("retains dense experience with an accessible expand control and an optional author setting", () => {
    const student = extractStudentProfile(getCase("13-dense").text).profile;
    for (const template of templates) {
      const document = createPersonalizedPortfolio(template.id, student);
      expect(
        document.sections.find(
          (section) => section.sourceCategory === "experience",
        )?.initialItemCount,
      ).toBe(4);
      const markup = renderToStaticMarkup(
        React.createElement(PortfolioRenderer, { document }),
      );
      expect(markup).toContain("Show 36 more entries");
      expect(markup).toContain("Delivered study 40");
      const switched = switchPortfolioDesign(document, "portrait");
      expect(switched.student).toEqual(document.student);
      expect(() => portfolioSchema.parse(switched)).not.toThrow();
    }
  });

  it("recommends a compact design for sparse facts and withholds badges for uncertain imports", () => {
    const sparse = extractStudentProfile(getCase("02-first-year").text).profile;
    expect(recommendDesigns(sparse)[0].id).toBe("studio-margin-v1");
    expect(recommendDesigns(sparse).some((item) => item.id === "studio-ledger-v1")).toBe(
      false,
    );
    expect(recommendDesigns(sparse, { needsReview: true })).toEqual([]);
    const focused = extractStudentProfile(getCase("11-long-text").text).profile;
    expect(
      recommendDesigns(focused).some((item) => item.id === "studio-meridian-v1"),
    ).toBe(true);
  });
});

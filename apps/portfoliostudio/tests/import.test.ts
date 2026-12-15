import { describe, expect, it } from "vitest";
import { pdfTextItemsToText } from "../src/lib/import";
import { extractStudentProfile } from "../shared/student";

describe("PDF CV text import", () => {
  it("keeps a PDF link destination beside its visible project label", () => {
    const text = pdfTextItemsToText(
      [
        {
          str: "Alex Morgan",
          transform: [1, 0, 0, 1, 72, 740],
          width: 90,
          height: 12,
          hasEOL: true,
        },
        {
          str: "SELECTED PRODUCT & SOFTWARE PROJECTS",
          transform: [1, 0, 0, 1, 72, 700],
          width: 250,
          height: 10,
          hasEOL: true,
        },
        {
          str: "StudyDesk | AI workspace | ",
          transform: [1, 0, 0, 1, 72, 680],
          width: 150,
          height: 10,
        },
        {
          str: "Website",
          transform: [1, 0, 0, 1, 222, 680],
          width: 40,
          height: 10,
        },
        {
          str: " 2025–present",
          transform: [1, 0, 0, 1, 262, 680],
          width: 70,
          height: 10,
          hasEOL: true,
        },
        {
          str: "Built accessible study tools.",
          transform: [1, 0, 0, 1, 72, 660],
          width: 150,
          height: 10,
          hasEOL: true,
        },
      ],
      [
        { url: "https://desk.example.com/", rect: [222, 678, 262, 690] },
        { url: "javascript:alert(1)", rect: [222, 678, 262, 690] },
        { url: "mailto:private@example.com", rect: [222, 678, 262, 690] },
        { url: "https://unrelated.example.com/", rect: [400, 200, 450, 210] },
      ],
    );
    expect(text).toContain("Website (https://desk.example.com/) 2025–present");
    expect(text).not.toContain("javascript");
    expect(text).not.toContain("private@example.com");
    expect(text).not.toContain("unrelated");
    expect(extractStudentProfile(text).profile.projects[0]).toMatchObject({
      title: "StudyDesk",
      subtitle: "AI workspace",
      date: "2025–present",
      url: "https://desk.example.com/",
      description: "Built accessible study tools.",
    });
  });
  it("preserves PDF.js line boundaries so headings remain parseable", () => {
    const text = pdfTextItemsToText([
      {
        str: "Ada Lovelace",
        transform: [1, 0, 0, 1, 72, 740],
        width: 70,
        height: 12,
        hasEOL: true,
      },
      {
        str: "Education",
        transform: [1, 0, 0, 1, 72, 710],
        width: 60,
        height: 12,
        hasEOL: true,
      },
      {
        str: "University of Surrey",
        transform: [1, 0, 0, 1, 72, 690],
        width: 110,
        height: 10,
      },
      {
        str: "Computer Science",
        transform: [1, 0, 0, 1, 190, 690],
        width: 90,
        height: 10,
        hasEOL: true,
      },
      {
        str: "Experience",
        transform: [1, 0, 0, 1, 72, 650],
        width: 65,
        height: 12,
        hasEOL: true,
      },
      {
        str: "Research Intern",
        transform: [1, 0, 0, 1, 72, 630],
        width: 90,
        height: 10,
        hasEOL: true,
      },
      {
        str: "Built an accessible search prototype",
        transform: [1, 0, 0, 1, 72, 610],
        width: 180,
        height: 10,
        hasEOL: true,
      },
    ]);

    expect(text).toMatch(
      /Ada Lovelace\n+Education\nUniversity of Surrey Computer Science/,
    );
    expect(text).toContain(
      "University of Surrey Computer Science\n\nExperience",
    );
    const extracted = extractStudentProfile(text).profile;
    expect(extracted.name).toBe("Ada Lovelace");
    expect(extracted.education[0]?.title).toBe(
      "University of Surrey Computer Science",
    );
    expect(extracted.experience[0]?.title).toBe("Research Intern");
  });

  it("retains PDF item order for same-line columns and supports missing hasEOL", () => {
    const text = pdfTextItemsToText([
      { str: "Left column", transform: [1, 0, 0, 1, 72, 500], width: 55 },
      { str: "Right column", transform: [1, 0, 0, 1, 300, 500], width: 65 },
      { str: "Next line", transform: [1, 0, 0, 1, 72, 480], width: 50 },
    ]);
    expect(text).toBe("Left column Right column\nNext line");
  });

  it("promotes a header appended after body columns without reordering the body", () => {
    const text = pdfTextItemsToText([
      { str: "PROFILE", transform: [1, 0, 0, 1, 72, 620], width: 45 },
      {
        str: "Education",
        transform: [1, 0, 0, 1, 72, 550],
        width: 60,
      },
      {
        str: "BSc Computer Science",
        transform: [1, 0, 0, 1, 72, 530],
        width: 120,
      },
      {
        str: "Portfolio Studio QA",
        transform: [1, 0, 0, 1, 72, 760],
        width: 120,
      },
      {
        str: "Computer science student",
        transform: [1, 0, 0, 1, 72, 740],
        width: 130,
      },
    ]);
    expect(
      text.startsWith("Portfolio Studio QA\nComputer science student"),
    ).toBe(true);
    const extracted = extractStudentProfile(text).profile;
    expect(extracted.name).toBe("Portfolio Studio QA");
    expect(extracted.education[0]?.title).toBe("BSc Computer Science");
  });
});

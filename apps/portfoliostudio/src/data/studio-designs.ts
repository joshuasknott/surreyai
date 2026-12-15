import type { PortfolioTheme } from "../../shared/portfolio";
import type { StudentProfile } from "../../shared/student";
import { studentCategories } from "../../shared/student";

export interface StudioDesign {
  slug: string;
  name: string;
  family: string;
  description: string;
  sample: string;
  revision: 2 | 3;
  theme: PortfolioTheme;
}

function design(
  slug: string,
  name: string,
  family: string,
  description: string,
  sample: string,
  colors: string[],
  headingFont: PortfolioTheme["headingFont"] = "fraunces",
  bodyFont: PortfolioTheme["bodyFont"] = "inter",
  revision: 2 | 3 = 3,
): StudioDesign {
  const [background, color, muted, accent, border, surface = background] =
    colors;
  return {
    slug,
    name,
    family,
    description,
    sample,
    revision,
    theme: {
      background,
      color,
      muted,
      accent,
      border,
      surface,
      headingFont,
      bodyFont,
      headingWeight: 500,
      radius: 0,
      maxWidth: 1440,
      fontSize: 19,
      navigation: "minimal",
    },
  };
}

export const studioDesigns: StudioDesign[] = [
  design(
    "margin",
    "Margin",
    "Quiet",
    "A personal letter in berry ink, with generous serif type and a calm reading column.",
    "A",
    ["#fff8f2", "#4f1930", "#64525a", "#8a284c", "#d9c5cc"],
  ),
  design(
    "broadsheet",
    "Broadsheet",
    "Editorial",
    "A bold editorial masthead, asymmetric columns and decisive vermilion details.",
    "C",
    ["#fffefa", "#171717", "#55544f", "#bd321f", "#d3d2cc"],
    "fraunces",
    "inter",
    2,
  ),
  design(
    "meridian",
    "Meridian",
    "Structured",
    "A dark identity column beside a generous stream of projects, study or experience.",
    "B",
    ["#11151e", "#f6f7f5", "#c3c8d2", "#d1fa73", "#414752", "#edf2df"],
    "space-grotesk",
    "inter",
    2,
  ),
  design(
    "ledger",
    "Ledger",
    "Structured",
    "A navy introduction and spacious career register, with dates given room to breathe.",
    "F",
    ["#f7f3e9", "#102f50", "#4c5c6b", "#a73918", "#c1c8cb"],
  ),
  design(
    "tessera",
    "Tessera",
    "Modular",
    "Charcoal, mustard and purposeful tiles that adapt to the content you have.",
    "C",
    ["#f0eee7", "#242c29", "#50574f", "#66501b", "#b8bcb2", "#f9d46c"],
    "space-grotesk",
  ),
  design(
    "signal",
    "Signal",
    "Expressive",
    "An acid-yellow typographic poster and a dark numbered archive.",
    "B",
    ["#20221c", "#fafced", "#cbd1bf", "#edff72", "#52594a"],
    "space-grotesk",
    "space-grotesk",
  ),
  design(
    "gallery",
    "Gallery",
    "Visual",
    "A cobalt exhibition for supplied imagery, with an equally deliberate text-only composition.",
    "E",
    ["#f7f8fc", "#153fd1", "#434d67", "#153fd1", "#c3cce7"],
    "fraunces",
    "space-grotesk",
    2,
  ),
  design(
    "commonplace",
    "Commonplace",
    "Editorial",
    "Forest-green annotations, warm paper and generous prose in a personal notebook.",
    "D",
    ["#fff7df", "#184b3c", "#4f6150", "#206b4c", "#bbcab0"],
  ),
  design(
    "folio",
    "Folio",
    "Structured",
    "A scholarly masthead, rose contents strip and spacious hanging bibliography.",
    "D",
    ["#fffafc", "#64223f", "#68515c", "#8a2850", "#dac0cc", "#f8e4ed"],
  ),
  design(
    "monograph",
    "Monograph",
    "Editorial",
    "An aubergine cover and oversized peach chapter openings for a layered personal story.",
    "F",
    ["#fff3e9", "#3e2038", "#705768", "#8e355c", "#d7bdcb", "#ffe0cb"],
  ),
  design(
    "outline",
    "Outline",
    "Expressive",
    "Oversized vermilion type and a precisely ruled index, carried entirely by words.",
    "B",
    ["#fffef9", "#202220", "#595c57", "#bd280f", "#b9bdb3"],
    "inter",
  ),
  design(
    "atelier",
    "Atelier",
    "Visual",
    "An apricot-and-forest split introduction followed by generous studio colour bands.",
    "E",
    ["#ffd0ae", "#143e32", "#3c5644", "#143e32", "#b59170", "#fff7df"],
    "fraunces",
    "space-grotesk",
  ),
];

export const studioTemplateId = (slug: string) => `studio-${slug}-v1`;
export function getStudioDesign(id: string) {
  return studioDesigns.find((design) => studioTemplateId(design.slug) === id);
}

/** Order only at initial composition. Saved section order always belongs to the student. */
export function studioSectionOrder(student: StudentProfile, slug: string) {
  const weights = {
    education: 1.3,
    experience: 1.8,
    projects: 1.9,
    volunteering: 1.5,
    skills: 0.25,
    interests: 0.2,
    achievements: 1.6,
  };
  const substantial =
    student.experience.length +
    student.projects.length +
    student.volunteering.length +
    student.achievements.length;
  const score = (category: (typeof studentCategories)[number]) =>
    Math.min(student[category].length, 5) * weights[category] +
    Math.min(
      student[category].reduce(
        (total, item) => total + item.description.length,
        0,
      ) / 500,
      2,
    ) +
    (category === "education" && substantial < 3 ? 8 : 0) +
    (category === "projects" && student.projects.some((item) => item.image)
      ? 3
      : 0);
  const order = studentCategories
    .filter((category) => student[category].length)
    .sort((a, b) => score(b) - score(a));
  const lead =
    ["ledger", "monograph"].includes(slug) && student.experience.length >= 3
      ? "experience"
      : slug === "folio" && hasAcademicOutputs(student)
        ? "achievements"
        : undefined;
  return lead
    ? [lead, ...order.filter((category) => category !== lead)]
    : order;
}

export function hasAcademicOutputs(student: StudentProfile) {
  return student.achievements.some((item) =>
    item.tags.some((tag) => /^(publication|presentation)$/i.test(tag)),
  );
}

export function recommendStudioDesigns(student: StudentProfile) {
  const projects = student.projects.length,
    jobs = student.experience.length;
  const substantive =
    jobs + projects + student.volunteering.length + student.achievements.length;
  const images = studentCategories
    .flatMap((category) => student[category])
    .filter((item) => item.image).length;
  const richness = (category: "projects" | "experience") =>
    student[category].reduce(
      (sum, item) =>
        sum +
        Math.min(item.description.length / 240, 1) +
        (item.url ? 0.5 : 0) +
        (item.image ? 0.5 : 0),
      0,
    );
  const options = [
    {
      slug: "margin",
      score: substantive < 3 ? 11 : 3,
      reason:
        "Your education and a shorter record suit a strong introduction and generous reading space.",
    },
    {
      slug: "broadsheet",
      score:
        2 + (student.volunteering.length ? 4 : 0) + (substantive < 3 ? 3 : 0),
      reason:
        "Study, work and leadership can share an editorial layout without needing project images.",
    },
    {
      slug: "meridian",
      score:
        2 +
        (projects >= 3
          ? 5
          : projects > 0 &&
              student.projects.every((item) => item.description.length >= 160)
            ? 3
            : 0) +
        (richness("projects") >= 3 ? 2 : 0),
      reason: "Your project detail suits a prominent, readable stream of work.",
    },
    {
      slug: "ledger",
      score: 2 + (jobs >= 3 ? 7 : 0) + (richness("experience") >= 3 ? 2 : 0),
      reason:
        "Several roles benefit from a clear career sequence and expandable detail.",
    },
    {
      slug: "gallery",
      score: images ? 12 : 0,
      reason:
        "Your supplied imagery can carry an exhibition layout with large captions.",
    },
    {
      slug: "folio",
      score: hasAcademicOutputs(student) ? 10 : 2,
      reason:
        "Your explicitly labelled publications or presentations suit readable bibliography records.",
    },
    {
      slug: "tessera",
      score:
        studentCategories.filter((category) => student[category].length)
          .length >= 4
          ? 4
          : 1,
      reason:
        "Your mix of content fits adaptable modules with no empty filler tiles.",
    },
  ];
  // A recommendation must have supporting content; every other design remains selectable.
  return options
    .filter((option) => option.score >= 4)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((option) => ({
      id: studioTemplateId(option.slug),
      reason: option.reason,
    }));
}

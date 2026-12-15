import type {
  PortfolioDocument,
  PortfolioSection,
  PortfolioTemplate,
} from "../../shared/portfolio";
import type { StudentProfile } from "../../shared/student";
import {
  hasAcademicOutputs,
  studioDesigns,
  studioSectionOrder,
  studioTemplateId,
  type StudioDesign,
} from "./studio-designs";
import samples from "./studio-samples.json" with { type: "json" };

const titles: Record<string, string> = {
  education: "Education",
  experience: "Experience",
  projects: "Projects",
  volunteering: "Leadership & volunteering",
  skills: "Skills",
  interests: "Interests",
  achievements: "Achievements",
};
export const studioSectionStyle: PortfolioSection["style"] = {
  paddingTop: 44,
  paddingBottom: 56,
  textAlign: "left",
  columns: 2,
  imagePosition: "right",
  imageWidth: 50,
};

function section(
  id: string,
  type: PortfolioSection["type"],
  title: string,
): PortfolioSection {
  return {
    id,
    type,
    title,
    subtitle: "",
    body: "",
    image: "",
    imageAlt: "",
    layout: "editorial",
    visible: true,
    style: { ...studioSectionStyle },
    items: [],
    buttonLabel: "",
    buttonUrl: "",
  };
}

export function createStudioPortfolio(
  design: StudioDesign,
  source: StudentProfile,
): PortfolioDocument {
  const student = structuredClone(source);
  const { name, headline, bio, location, email, photo, links } = student;
  const hero = {
    ...section("hero", "hero", name || "Your name"),
    subtitle: headline,
    body: bio,
    image: photo,
    imageAlt: name,
  };
  const sections = studioSectionOrder(student, design.slug).map((category) => {
    const key = category as keyof typeof titles & keyof StudentProfile;
    const items = student[key] as PortfolioSection["items"];
    const title =
      category === "achievements" &&
      hasAcademicOutputs(student) &&
      items.every((item) =>
        item.tags.some((tag) => /^(publication|presentation)$/i.test(tag)),
      )
        ? "Publications & presentations"
        : titles[category];
    return {
      ...section(
        `student-${category}`,
        category === "volunteering"
          ? "experience"
          : (category as PortfolioSection["type"]),
        title,
      ),
      sourceCategory: category as NonNullable<
        PortfolioSection["sourceCategory"]
      >,
      items,
      initialItemCount: items.length > 4 ? 4 : undefined,
    };
  });
  const contact = {
    ...section("contact", "contact", "Get in touch."),
    visible: Boolean(email || links.some((link) => link.url)),
  };
  return {
    version: 1,
    templateId: studioTemplateId(design.slug),
    name: `${name || "My"}’s portfolio`.slice(0, 120),
    profile: { name, headline, bio, location, email, photo, links },
    student: structuredClone(student),
    theme: { ...design.theme },
    sections: [hero, ...sections, contact],
    seo: {
      title: [name, headline].filter(Boolean).join(" — ").slice(0, 160),
      description: bio.slice(0, 400),
    },
  };
}

export const studioTemplates: PortfolioTemplate[] = studioDesigns.map(
  (design) => ({
    id: studioTemplateId(design.slug),
    name: design.name,
    discipline: `${design.family} · Adapts to your CV`,
    description: design.description,
    category:
      design.slug === "folio"
        ? "Academic"
        : ["meridian", "signal", "outline"].includes(design.slug)
          ? "Technical"
          : ["atelier", "gallery"].includes(design.slug)
            ? "Creative"
            : "Professional",
    document: createStudioPortfolio(
      design,
      samples.find((sample) => sample.id === design.sample)!
        .profile as StudentProfile,
    ),
  }),
);

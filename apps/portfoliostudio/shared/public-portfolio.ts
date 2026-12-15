import type { PortfolioDocument } from "./portfolio";
import { sanitizeImportedText as sanitizeText } from "./student";
const sanitizeImportedText = (value: string, max: number) =>
  sanitizeText(value, max, true);

/**
 * Return the document that may be rendered or returned outside the editor.
 * Canonical CV facts stay private, and hidden editor sections are not public.
 */
export function publicPortfolioDocument(document: PortfolioDocument) {
  const { student: _student, sections, ...publicDocument } = document;
  return {
    ...publicDocument,
    name: sanitizeImportedText(publicDocument.name, 120),
    profile: {
      ...publicDocument.profile,
      name: sanitizeImportedText(publicDocument.profile.name, 120),
      headline: sanitizeImportedText(publicDocument.profile.headline, 240),
      bio: sanitizeImportedText(publicDocument.profile.bio, 6000),
      location: sanitizeImportedText(publicDocument.profile.location, 120),
      links: publicDocument.profile.links.map((link) => ({
        ...link,
        label: sanitizeImportedText(link.label, 80),
      })),
    },
    seo: {
      title: sanitizeImportedText(publicDocument.seo.title, 160),
      description: sanitizeImportedText(publicDocument.seo.description, 400),
    },
    sections: sections
      .filter((section) => section.visible)
      .map((section) => ({
        ...section,
        title: sanitizeImportedText(section.title, 400),
        subtitle: sanitizeImportedText(section.subtitle, 500),
        body: sanitizeImportedText(section.body, 12000),
        imageAlt: sanitizeImportedText(section.imageAlt, 240),
        buttonLabel: sanitizeImportedText(section.buttonLabel, 80),
        items: section.items.map((item) => ({
          ...item,
          title: sanitizeImportedText(item.title, 240),
          subtitle: sanitizeImportedText(item.subtitle, 240),
          description: sanitizeImportedText(item.description, 4000),
          imageAlt: sanitizeImportedText(item.imageAlt, 240),
          date: sanitizeImportedText(item.date, 100),
          tags: item.tags
            .map((tag) => sanitizeImportedText(tag, 60))
            .filter(Boolean),
        })),
      })),
  };
}

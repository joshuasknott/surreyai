import { z } from "zod";
import {
  portfolioSchema,
  sectionSchema,
  sectionStyleSchema,
  itemSchema,
  type PortfolioDocument,
} from "../shared/portfolio";

const id = z.string().min(1).max(80);
const patchSchema = z
  .object({
    name: portfolioSchema.shape.name.optional(),
    templateId: portfolioSchema.shape.templateId.optional(),
    profile: portfolioSchema.shape.profile.partial().strict().optional(),
    theme: portfolioSchema.shape.theme.partial().strict().optional(),
    seo: portfolioSchema.shape.seo.partial().strict().optional(),
    sections: z
      .array(
        sectionSchema
          .partial()
          .extend({
            id,
            style: sectionStyleSchema.partial().strict().optional(),
            items: z
              .array(itemSchema.partial().extend({ id }).strict())
              .max(40)
              .optional(),
          })
          .strict(),
      )
      .max(30)
      .optional(),
    sectionOrder: z.array(id).max(30).optional(),
    removeSectionIds: z.array(id).max(30).optional(),
  })
  .strict();

// Partial schemas may populate defaults. A patch must contain only explicitly
// supplied keys, including nested style fields, or it would reset existing work.
function suppliedOnly(raw: unknown, parsed: unknown): any {
  if (Array.isArray(parsed))
    return parsed.map((value, i) => suppliedOnly((raw as unknown[])[i], value));
  if (parsed && typeof parsed === "object")
    return Object.fromEntries(
      Object.entries(parsed)
        .filter(([key]) => Object.hasOwn(raw as object, key))
        .map(([key, value]) => [
          key,
          suppliedOnly((raw as Record<string, unknown>)[key], value),
        ]),
    );
  return parsed;
}
function unique(ids: string[]) {
  if (new Set(ids).size !== ids.length)
    throw new Error("Duplicate portfolio IDs");
}

export function applyDocumentPatch(
  original: PortfolioDocument,
  raw: unknown,
): PortfolioDocument {
  const patch = suppliedOnly(raw, patchSchema.parse(raw)) as z.infer<
    typeof patchSchema
  >;
  unique((patch.sections ?? []).map((s) => s.id));
  unique(patch.sectionOrder ?? []);
  const removed = new Set(patch.removeSectionIds ?? []);
  if ([...removed].some((id) => !original.sections.some((s) => s.id === id)))
    throw new Error("Unknown removed section");
  const sections: any[] = original.sections.filter((s) => !removed.has(s.id));
  for (const change of patch.sections ?? []) {
    if (removed.has(change.id))
      throw new Error("Cannot edit a removed section");
    const index = sections.findIndex((s) => s.id === change.id);
    const current = index < 0 ? {} : sections[index];
    let items = current.items ?? [];
    if (change.items) {
      unique(change.items.map((item) => item.id));
      items = items.map((item: any) => ({ ...item }));
      for (const changed of change.items) {
        const at = items.findIndex((item: any) => item.id === changed.id);
        if (at < 0) items.push(changed);
        else items[at] = { ...items[at], ...changed };
      }
    }
    const next = {
      ...current,
      ...change,
      style: { ...current.style, ...change.style },
      items,
    };
    if (index < 0) sections.push(next);
    else sections[index] = next;
  }
  if (patch.sectionOrder?.some((id) => !sections.some((s) => s.id === id)))
    throw new Error("Unknown ordered section");
  const order = patch.sectionOrder ?? [];
  const ordered = [
    ...order.map((id) => sections.find((s) => s.id === id)),
    ...sections.filter((s) => !order.includes(s.id)),
  ];
  // Full validation remains mandatory, including URLs, sizes, section count and
  // numeric limits. The canonical student record is never supplied by the AI.
  return portfolioSchema.parse({
    ...original,
    ...(patch.name !== undefined ? { name: patch.name } : {}),
    ...(patch.templateId !== undefined ? { templateId: patch.templateId } : {}),
    profile: { ...original.profile, ...patch.profile },
    theme: { ...original.theme, ...patch.theme },
    seo: { ...original.seo, ...patch.seo },
    sections: ordered,
  });
}

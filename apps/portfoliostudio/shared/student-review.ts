import { studentCategories, type StudentProfile } from "./student";

const equal = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
const meaningful = (value: unknown) =>
  Array.isArray(value) ? value.length > 0 : Boolean(value);
type KeptEdit = { label: string; current: string; incoming: string };
const display = (value: unknown): string =>
  typeof value === "string" ? value : JSON.stringify(value);

/** Three-way import: the previous import is the baseline, not the user's
 * latest form. Keep edits and explicit deletions until they choose otherwise. */
export function mergeCvImport(
  current: StudentProfile,
  previous: StudentProfile | undefined,
  incoming: StudentProfile,
) {
  const profile = structuredClone(incoming);
  const preserved: KeptEdit[] = [];
  const changes: string[] = [];
  for (const key of ["name", "headline", "bio", "location", "email"] as const) {
    if (
      !equal(current[key], incoming[key]) &&
      (previous
        ? !equal(current[key], previous[key])
        : meaningful(current[key]))
    ) {
      profile[key] = current[key];
      preserved.push({
        label: key === "bio" ? "About" : key,
        current: current[key],
        incoming: incoming[key],
      });
    }
    if (!equal(current[key], profile[key]))
      changes.push(key === "bio" ? "About" : key);
  }
  profile.photo = current.photo;
  const mergeList = <T extends { id: string }>(
    label: string,
    now: T[],
    before: T[] | undefined,
    next: T[],
  ): T[] => {
    const used = new Set<string>();
    const name = (entry: T) => {
      const item = entry as T & { title?: string; label?: string };
      return item.title || item.label || "Entry";
    };
    const find = (list: T[] | undefined, entry: T) =>
      list?.find((item) => item.id === entry.id) ||
      list?.find(
        (item) => name(item).toLowerCase() === name(entry).toLowerCase(),
      );
    const merged: T[] = [];
    for (const entry of next) {
      const base = find(before, entry),
        edited = find(now, base || entry);
      if (base && !edited) {
        preserved.push({
          label: `${label}: ${name(base)}`,
          current: "Removed by you",
          incoming: name(entry),
        });
        continue;
      }
      if (!edited) {
        merged.push(structuredClone(entry));
        continue;
      }
      used.add(edited.id);
      const result = { ...entry };
      for (const key of Object.keys(entry) as (keyof T)[]) {
        if (key === "id") continue;
        if (
          !equal(edited[key], entry[key]) &&
          (base ? !equal(edited[key], base[key]) : meaningful(edited[key]))
        ) {
          result[key] = edited[key];
          preserved.push({
            label: `${label}: ${name(edited)} · ${String(key)}`,
            current: display(edited[key]),
            incoming: display(entry[key]),
          });
        }
      }
      merged.push(result);
    }
    for (const entry of now) {
      if (used.has(entry.id)) continue;
      const base = find(before, entry);
      const content = ({ id: _id, ...fields }: T) => fields;
      if (!base || !equal(content(entry), content(base))) {
        merged.push(structuredClone(entry));
        preserved.push({
          label: `${label}: ${name(entry)}`,
          current: name(entry),
          incoming: "Absent from this import",
        });
      }
    }
    if (merged.length > 40)
      throw new Error(
        `${label} would have more than 40 entries after preserving your edits. Remove or combine an entry before importing again.`,
      );
    if (!equal(now, merged))
      changes.push(`${label}: ${now.length} → ${merged.length} entries`);
    return merged;
  };
  for (const category of studentCategories)
    profile[category] = mergeList(
      category,
      current[category],
      previous?.[category],
      incoming[category],
    );
  profile.links = mergeList(
    "links",
    current.links,
    previous?.links,
    incoming.links,
  );
  if (profile.links.length > 20)
    throw new Error(
      "Preserving these edits would exceed 20 profile links. Remove an unused link first.",
    );
  return { profile, preserved, changes };
}

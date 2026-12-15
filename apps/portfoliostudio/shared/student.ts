import { z } from "zod";

export const studentCategories = [
  "education",
  "experience",
  "projects",
  "volunteering",
  "skills",
  "interests",
  "achievements",
] as const;

const safeUrl = z
  .string()
  .max(2048)
  .refine((value) => {
    if (!value) return true;
    if (value.startsWith("/") && !value.startsWith("//"))
      return !/[\r\n<>]/.test(value);
    try {
      return ["https:", "http:", "mailto:", "tel:"].includes(
        new URL(value).protocol,
      );
    } catch {
      return false;
    }
  }, "Use a valid https://, mailto: or tel: link.");

const imageUrl = z
  .string()
  .max(600000)
  .refine((value) => {
    if (!value) return true;
    if (/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(value))
      return true;
    if (value.startsWith("/") && !value.startsWith("//"))
      return !/[\r\n<>]/.test(value);
    try {
      return ["https:", "http:"].includes(new URL(value).protocol);
    } catch {
      return false;
    }
  }, "Use an image URL or uploaded image.");

const bounded = (max: number) => z.string().max(max).default("");

export const studentEntrySchema = z.object({
  id: z.string().max(80),
  title: z.string().max(240),
  subtitle: bounded(240),
  description: bounded(4000),
  image: imageUrl.default(""),
  imageAlt: bounded(240),
  url: safeUrl.default(""),
  tags: z.array(z.string().max(60)).max(20).default([]),
  date: z.string().max(100).default(""),
});

export const studentProfileSchema = z.object({
  version: z.literal(1).default(1),
  name: bounded(120),
  headline: bounded(240),
  bio: bounded(6000),
  location: bounded(120),
  email: bounded(254),
  photo: imageUrl.default(""),
  links: z
    .array(
      z.object({
        id: z.string().max(80),
        label: z.string().max(80),
        url: safeUrl,
      }),
    )
    .max(20)
    .default([]),
  education: z.array(studentEntrySchema).max(40).default([]),
  experience: z.array(studentEntrySchema).max(40).default([]),
  projects: z.array(studentEntrySchema).max(40).default([]),
  volunteering: z.array(studentEntrySchema).max(40).default([]),
  skills: z.array(studentEntrySchema).max(40).default([]),
  interests: z.array(studentEntrySchema).max(40).default([]),
  achievements: z.array(studentEntrySchema).max(40).default([]),
});

export type StudentEntry = z.infer<typeof studentEntrySchema>;
export type StudentProfile = z.infer<typeof studentProfileSchema>;
export type StudentCategory = (typeof studentCategories)[number];
export const cvImportReviewSchema = z.object({
  counts: z.record(z.enum(studentCategories), z.number().int().min(0).max(40)),
  sources: z.record(z.string().max(80), z.string().max(40000)),
  unclassified: z
    .array(
      z.object({
        id: z.string().max(80),
        heading: z.string().max(240),
        text: z.string().max(40000),
      }),
    )
    .max(40),
  needsReview: z.boolean(),
});
export type CvImportReview = z.infer<typeof cvImportReviewSchema>;

const emptyProfile = (): StudentProfile =>
  studentProfileSchema.parse({ version: 1 });

const headingMap: Record<(typeof studentCategories)[number], RegExp> = {
  education:
    /^(education(?: and qualifications)?|academic (?:background|qualifications|history)|qualifications|educational background|study|formation|etudes)$/i,
  experience:
    /^(?:(?:work|professional|relevant|research|industry|employment|practical) )?experience$|^(employment(?: history)?|(?:work|career|professional) history|placements?|internships?|experience professionnelle)$/i,
  projects:
    /^(?:(?:selected|academic|personal|technical|research|university|key) )?projects?$|^(portfolio|selected work|coursework|(?:selected )?client engagements|projets)$/i,
  volunteering:
    /^(volunteering(?: and leadership)?|volunteer(?:ing)? experience|voluntary (?:work|experience)|community(?: involvement| service)?|leadership(?: and activities)?|(?:extra[ -]?curricular )?activities|positions of responsibility)$/i,
  skills:
    /^(?:(?:technical|key|core|professional|additional|relevant|it|digital|language) )?skills?(?: and (?:tools|technologies|competencies))?$|^(competencies|(?:key |core )?capabilities|technical (?:proficiencies|expertise)|technologies|tools|languages|competences|langues)$/i,
  interests:
    /^(interests?(?: and hobbies)?|hobbies(?: and interests)?|personal interests)$/i,
  achievements:
    /^(achievements?(?: and awards)?|awards?(?: and (?:achievements|honou?rs|certifications))?|certifications?(?: and awards)?|certificates|honou?rs|publications|(?:professional )?qualifications and certifications)$/i,
};

const summaryHeading =
  /^(summary|(?:professional|personal|career|research) (?:summary|profile)|profile|profil|about(?: me| you)?|objective|career objective|personal statement)$/i;
const ignoredHeading =
  /^(references?(?: available (?:on|upon) request)?|referees|personal (?:details|information)|contact(?: details| information)?)$/i;
const emailPattern = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;
const urlPattern =
  /\b(?:https?:\/\/|www\.)[^\s<>()|]+|(?<![@\w.-])(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+(?:co\.uk|ac\.uk|com|org|net|io|dev|app|tech|ai|me|design)(?![a-z\d.-])(?:\/[^\s<>()|]*)?/gi;
const month =
  "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?";
const dated = `(?:${month}\\s+)?(?:19|20)\\d{2}|(?:0?[1-9]|1[0-2])[/.-](?:19|20)\\d{2}`;
const datePattern = new RegExp(
  `\\b(?:${month}\\s*[-–—]\\s*${month}\\s+(?:19|20)\\d{2}|(?:19|20)\\d{2}\\s*[/]\\s*\\d{2,4}|(?:${dated})(?:\\s*(?:[-–—]|to)\\s*(?:${dated}|present|current|ongoing|now))?)\\b(?:\\s*\\((?:expected|anticipated)\\))?`,
  "i",
);
const explicitLocationPattern =
  /^(?:location|based in|currently in)\s*:?\s*(.+)$/i;
const explicitHeadlinePattern =
  /^(?:headline|role|title|profession)\s*:\s*(.+)$/i;
const rolePattern =
  /\b(?:student|undergraduate|postgraduate|graduate|developer|engineer|designer|researcher|analyst|scientist|writer|artist|architect|consultant|manager|specialist|entrepreneur|intern|creative|photographer|illustrator|marketer|president|chair|treasurer|secretary|ambassador|representative|associate|assistant|staff|tester|mentor|volunteer|tutor|nurse|développeur|développeuse|ingénieur|chercheur|étudiant)\b/i;
const degreePattern =
  /\b(?:bsc|msc|beng|meng|bba|mba|ba|ma|llb|llm|phd|bachelor|master|doctorate|diploma|a[ -]levels?|gcses?)\b/i;
const descriptionStart =
  /^(?:I\b|my\b|a(?![ -]levels?\b)\b|an\b|the\b|built|created|developed|designed|led|managed|supported|worked|helped|delivered|implemented|improved|collaborated|conducted|responsible|achieved|organised|organized|assisted|maintained|provided|researched|awarded)\b/i;
const bulletPattern = /^[-•*–—▪●]\s*/;
const sensitiveLabelLine =
  /^(?:date\s+of\s+birth|dob|birth\s+date|address|home\s+address|full\s+address|national\s+insurance(?:\s+(?:number|no\.?))?|ni\s*(?:number|no\.?)|nino|passport(?:\s+(?:number|no\.?))?|social\s+security(?:\s+number)?|ssn|national\s+id(?:\s+number)?|referee)(?:\s*[:\-–—]\s*|\s+(?=[\dA-Z])|$)/i;
const sensitiveInlineLabel =
  /\b(?:national\s+insurance\s+(?:number|no\.?)|ni\s*(?:number|no\.?)|nino|passport\s+(?:number|no\.?)|passport(?=\s*:)|social\s+security\s+number|ssn|national\s+id\s+number|date\s+of\s+birth|dob|birth\s+date|(?:home|full|street)\s+address)(?:\s*[:\-–—]\s*|\s+(?=[A-Z]{2}\s*\d|[A-Z0-9]*\d))/i;
const genericDocumentTitle = /^(?:curriculum vitae|résumé|resume|cv)$/i;
const addressLike =
  /^(?:\s*\d+\s+.*\b(?:street|st|road|rd|avenue|ave|lane|ln|close|court|drive|dr|way|gardens?|place|pl|terrace|crescent|square)\b|\s*(?:flat|apartment)\s+\d+)/i;
const postcodeLine = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i;

export function isSensitiveImportedLine(value: string): boolean {
  const line = value.replace(/\s+/g, " ").trim();
  return Boolean(
    line &&
    (sensitiveLabelLine.test(line) ||
      addressLike.test(line) ||
      postcodeLine.test(line)),
  );
}

export function sanitizeImportedText(
  value: string,
  max: number,
  preserveFormatting = false,
): string {
  return value
    .split(/\r?\n/)
    .map((line) => line.split(sensitiveInlineLabel)[0])
    .map((line) => (preserveFormatting ? line : clean(line)))
    .filter((line) => !isSensitiveImportedLine(line))
    .filter((line) => preserveFormatting || Boolean(line))
    .join(preserveFormatting ? "\n" : " ")
    .slice(0, max);
}

function clean(value: string): string {
  return value
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[-•*–—▪●]+\s*/, "")
    .trim();
}

function slug(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "entry"
  );
}

function uniqueId(category: string, title: string, index: number): string {
  return `${category}-${slug(title)}-${index + 1}`;
}

function headingValue(line: string): string {
  return clean(line)
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/^#{1,6}\s*/, "")
    .replace(/^\d+[.)]\s*/, "")
    .replace(/[.:]+$/, "")
    .replace(/\s*[&+]\s*/g, " and ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isCvHeading(line: string): boolean {
  const value = headingValue(line);
  return (
    summaryHeading.test(value) ||
    ignoredHeading.test(value) ||
    categoryForHeading(line) !== null
  );
}
const isHeading = isCvHeading;

function isUnclassifiedHeading(
  line: string,
  before: string,
  after: string,
): boolean {
  const value = headingValue(line);
  if (
    !value ||
    value.length > 80 ||
    value.split(/\s+/).length > 7 ||
    datePattern.test(value) ||
    degreePattern.test(value) ||
    rolePattern.test(value) ||
    /[.!?;@/|]/.test(line) ||
    /:\s*\S/.test(line) ||
    descriptionStart.test(value)
  )
    return false;
  return (
    /^(?:professional memberships?|memberships?|additional information|other information|training(?: and development)?|conferences?|exhibitions?|licenses?|licences?|courses?|speaking engagements?|future plans)$/i.test(
      value,
    ) ||
    (!before.trim() &&
      !after.trim() &&
      /[A-Z]/.test(value) &&
      value === value.toUpperCase() &&
      /^[A-Z &-]+$/.test(value))
  );
}

function categoryForHeading(
  line: string,
): (typeof studentCategories)[number] | null {
  const value = headingValue(line);
  for (const category of studentCategories)
    if (headingMap[category].test(value)) return category;
  // CV headings commonly combine modifiers: "Selected Product & Software
  // Projects", "Leadership & University Experience", "Technical & Product
  // Skills". Keep this vocabulary bounded so prose is not treated as a heading.
  if (value.length > 100 || !/^[a-z -]+$/i.test(value)) return null;
  const words = value.toLowerCase().split(/[ -]+/);
  if (
    words.some((word) => /^(?:volunteer|volunteering|voluntary)$/.test(word)) &&
    words.every((word) =>
      /^(?:selected|additional|relevant|community|service|work|experience|leadership|activities|and|volunteer|volunteering|voluntary)$/.test(
        word,
      ),
    )
  )
    return "volunteering";
  const compoundHeadings = {
    projects:
      /^(?:selected|key|relevant|academic|personal|technical|research|university|software|product|design|engineering|development|and|projects?)$/,
    experience:
      /^(?:selected|key|relevant|additional|work|professional|research|industry|employment|practical|leadership|university|teaching|and|experience)$/,
    skills:
      /^(?:selected|key|core|relevant|additional|technical|transferable|professional|product|design|engineering|software|digital|it|language|programming|leadership|business|tools|technologies|competencies|and|skills?)$/,
    achievements:
      /^(?:selected|key|academic|professional|awards?|achievements?|honou?rs|certifications?|and)$/,
  } as const;
  for (const [category, pattern] of Object.entries(compoundHeadings)) {
    const finalWord =
      category === "projects"
        ? /^projects?$/
        : category === "skills"
          ? /^skills?$/
          : category === "experience"
            ? /^experience$/
            : /^(?:awards?|achievements?|honou?rs|certifications?)$/;
    if (
      words.some((word) => finalWord.test(word)) &&
      words.every((word) => pattern.test(word))
    )
      return category as (typeof studentCategories)[number];
  }
  return null;
}

function expandCompactExperience(lines: string[]): string[] {
  return lines.flatMap((line) => {
    const parts = line.split(/;\s*/);
    if (parts.length < 2 || !datePattern.test(parts[0])) return [line];
    const blocks = [parts[0]];
    const colon = parts[0].indexOf(":");
    const organization = colon > 0 ? parts[0].slice(0, colon) : "";
    for (const part of parts.slice(1)) {
      if (
        datePattern.test(part) &&
        rolePattern.test(part) &&
        !descriptionStart.test(clean(part))
      ) {
        blocks.push(
          organization && !/[|,:]/.test(part)
            ? `${organization}: ${part}`
            : part,
        );
      } else blocks[blocks.length - 1] += `; ${part}`;
    }
    return blocks.flatMap((block) => [block, ""]);
  });
}

function isDateOnly(line: string): boolean {
  return (
    Boolean(line.match(datePattern)) &&
    !clean(line)
      .replace(datePattern, "")
      .replace(/[|,;:()\s–—-]/g, "")
  );
}

function isEntryHeading(line: string): boolean {
  const value = clean(line);
  const withoutLinks = value
    .replace(urlPattern, "")
    .replace(/[()]/g, "")
    .trim();
  if (
    !withoutLinks ||
    /^(?:view(?: project)?(?: website)?|website|github|linkedin|link)$/i.test(
      withoutLinks,
    )
  )
    return false;
  const title = value.split(/:\s+/)[0];
  const titledDescription =
    /^[^:]{2,100}:\s+\S/.test(value) && !descriptionStart.test(title);
  return (
    Boolean(value) &&
    (value.length <= 240 || titledDescription) &&
    (value.split(/\s+/).length <= 18 || titledDescription) &&
    !descriptionStart.test(value) &&
    (!/[.!?]$/.test(value) || titledDescription) &&
    !isDateOnly(value) &&
    !/^https?:|^www\./i.test(value)
  );
}

function sectionBlocks(category: string, lines: string[]): string[][] {
  const blocks: string[][] = [];
  let current: string[] = [];
  let gap = false;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index].trim();
    if (!line) {
      gap = true;
      continue;
    }
    const bullet = bulletPattern.test(line);
    const colon = line.indexOf(":");
    const metadataLine =
      colon > 1 &&
      ["experience", "volunteering"].includes(category) &&
      rolePattern.test(line.slice(colon + 1)) &&
      !descriptionStart.test(clean(line))
        ? line.split(";")[0]
        : line;
    let upcomingDate = false;
    for (
      let next = index + 1, seen = 0;
      next < lines.length && seen < 2;
      next += 1
    ) {
      if (!lines[next].trim()) continue;
      seen += 1;
      if (isDateOnly(lines[next])) upcomingDate = true;
    }
    const datedHeader =
      isEntryHeading(metadataLine) &&
      !/^(?:dissertation|thesis|research topic|grades?|gpa|modules?|coursework)\s*:/i.test(
        metadataLine,
      ) &&
      (datePattern.test(metadataLine) || upcomingDate);
    const hasDate = current.some((part) => datePattern.test(part));
    const hasDescription = current.some(
      (part) =>
        bulletPattern.test(part) ||
        descriptionStart.test(clean(part)) ||
        /[.!?]$/.test(part),
    );
    const headerHasSubtitle = /,\s*\S|\s+[|–—-]\s+\S/.test(
      (current[0] || "").replace(datePattern, "").replace(/[\s|,;:–—-]+$/, ""),
    );
    const listBullet =
      bullet &&
      (category === "achievements" ||
        ((category === "projects" || category === "volunteering") &&
          isEntryHeading(line) &&
          /:/.test(line)));
    const titledProject =
      category === "projects" &&
      line.replace(urlPattern, "").indexOf(":") > 1 &&
      isEntryHeading(line) &&
      !/^(?:technologies|tech stack|tools|skills)\s*:/i.test(clean(line));
    if (
      current.length &&
      (listBullet ||
        titledProject ||
        (datedHeader && (hasDate || hasDescription)) ||
        (gap &&
          !bullet &&
          isEntryHeading(line) &&
          ((hasDate && headerHasSubtitle) ||
            hasDescription ||
            current.length >= 2 ||
            category === "projects" ||
            category === "achievements")))
    ) {
      blocks.push(current);
      current = [];
    }
    current.push(line);
    gap = false;
  }
  if (current.length) blocks.push(current);
  return blocks;
}

function entryFromBlock(
  category: string,
  block: string[],
  index: number,
): StudentEntry | null {
  const lines = block
    .map(clean)
    .filter((line) => line && !isSensitiveImportedLine(line));
  if (!lines.length) return null;
  const firstIndex = lines.findIndex((line) => !isDateOnly(line));
  if (firstIndex < 0) return null;
  const first = lines[firstIndex];
  // Citations contain commas between authors. They are not role/employer
  // metadata; retain the paper title, authors, year and DOI separately.
  const citation =
    category === "achievements"
      ? lines
          .join(" ")
          .match(/^(.*?)\s*\(((?:19|20)\d{2})\)\.?\s+(.+?)(?:\.\s+|$)(.*)$/)
      : null;
  if (citation) {
    const url =
      (lines.join(" ").match(urlPattern) || []).map(linkFromUrl).find(Boolean)
        ?.url || "";
    return {
      id: uniqueId(category, citation[3], index),
      title: citation[3].slice(0, 240),
      subtitle: citation[1].replace(/[.\s]+$/, "").slice(0, 240),
      description: clean(citation[4].replace(urlPattern, "")).slice(0, 4000),
      date: citation[2],
      url,
      image: "",
      imageAlt: "",
      tags: [],
    };
  }
  const date = (
    lines
      .slice(0, firstIndex + 3)
      .filter((line) => !descriptionStart.test(line))
      .join(" ")
      .match(datePattern)?.[0] || ""
  ).trim();
  const firstWithoutLinks = first
    .replace(urlPattern, "")
    .replace(/\(\s*\)/g, "");
  const colon = firstWithoutLinks.indexOf(":");
  const hasColon = colon > 1;
  const afterColon = hasColon ? firstWithoutLinks.slice(colon + 1).trim() : "";
  const colonMetadata =
    hasColon &&
    ["education", "experience", "volunteering"].includes(category) &&
    (category === "education"
      ? degreePattern.test(afterColon)
      : rolePattern.test(afterColon)) &&
    !descriptionStart.test(afterColon);
  const [metadata, ...inlineNotes] = afterColon.split(/;\s*/);
  const header = (
    colonMetadata
      ? `${firstWithoutLinks.slice(0, colon)} | ${metadata}`
      : hasColon
        ? firstWithoutLinks.slice(0, colon)
        : firstWithoutLinks
  )
    .replace(datePattern, "")
    .replace(/\(\s*\)/g, "")
    .replace(/[\s|,;:–—-]+$/, "");
  const headerParts = header
    .split(/\s+[|–—-]\s+|,\s+/)
    .map(clean)
    .filter(
      (part, partIndex) =>
        part &&
        !/^(?:Website|GitHub|LinkedIn)$/i.test(part) &&
        !(
          partIndex > 1 &&
          new RegExp(`^${month}$`, "i").test(part) &&
          date.toLowerCase().startsWith(part.toLowerCase())
        ),
    );
  if (
    headerParts.length > 1 &&
    ((category === "education" &&
      !degreePattern.test(headerParts[0]) &&
      degreePattern.test(headerParts[1])) ||
      (["experience", "volunteering"].includes(category) &&
        !rolePattern.test(headerParts[0]) &&
        rolePattern.test(headerParts[1])))
  )
    [headerParts[0], headerParts[1]] = [headerParts[1], headerParts[0]];
  let [title, ...subtitleParts] = headerParts;
  if (
    !title ||
    isSensitiveImportedLine(title) ||
    /^(?:date of birth|dob|address|home address|full address)$/i.test(title) ||
    /^\d+\s+.*\b(?:street|road|avenue|lane|close|court)\b/i.test(title)
  )
    return null;
  const rest = [
    colonMetadata ? inlineNotes.join("; ") : afterColon,
    ...lines.slice(firstIndex + 1),
  ].filter((line) => line && !isDateOnly(line));
  let subtitle = subtitleParts.join(", ");
  if (
    !subtitle &&
    rest[0] &&
    isEntryHeading(rest[0]) &&
    !rest[0].includes(":") &&
    !bulletPattern.test(block.find((line) => clean(line) === rest[0]) || "") &&
    !rest[0].match(urlPattern)
  ) {
    subtitle = rest
      .shift()!
      .replace(datePattern, "")
      .replace(/[\s|,;:–—-]+$/, "");
  }
  if (
    ["experience", "volunteering"].includes(category) &&
    subtitle &&
    !rolePattern.test(title) &&
    rolePattern.test(subtitle)
  ) {
    [title, subtitle] = [subtitle, title];
  }
  const urls = lines.join(" ").match(urlPattern) || [];
  const tags = rest
    .filter((line) =>
      /^(?:technologies|tech stack|tools|skills)\s*:/i.test(line),
    )
    .flatMap((line) => line.slice(line.indexOf(":") + 1).split(/[,;·|]/))
    .map((tag) => tag.trim().slice(0, 60))
    .filter(Boolean)
    .slice(0, 20);
  const description = clean(
    rest
      .filter(
        (line) =>
          !/^(?:view(?: project)?(?: website)?|website|github|linkedin|link)$/i.test(
            line.replace(urlPattern, "").replace(/[()]/g, "").trim(),
          ) &&
          !/^(?:technologies|tech stack|tools|skills)\s*:/i.test(line) &&
          !/^(?:(?:project|website|link|url)\s*:\s*)?(?:https?:\/\/|www\.|github\.com\/|gitlab\.com\/)[^\s]+$/i.test(
            line,
          ),
      )
      .join(" "),
  );
  return {
    id: uniqueId(category, title, index),
    title: title.slice(0, 240),
    subtitle: subtitle.slice(0, 240),
    description: description.slice(0, 4000),
    image: "",
    imageAlt: "",
    url: urls.map(linkFromUrl).find(Boolean)?.url || "",
    tags,
    date: date.slice(0, 100),
  };
}

function parseListSection(
  category: (typeof studentCategories)[number],
  lines: string[],
  onEntry?: (entry: StudentEntry, source: string) => void,
): StudentEntry[] {
  const blocks = sectionBlocks(
    category,
    category === "experience" || category === "volunteering"
      ? expandCompactExperience(lines)
      : lines,
  );
  const source = blocks.length ? blocks : [];
  const entries: StudentEntry[] = [];
  source.forEach((block) => {
    const expanded =
      category === "skills" || category === "interests"
        ? block
            .filter(
              (line) =>
                !isSensitiveImportedLine(line) && !addressLike.test(line),
            )
            .flatMap((line) => line.split(/;\s*(?=[\p{L}][\p{L} -]{1,40}:)/u))
            .flatMap((line) => {
              const colon = line.indexOf(":");
              const value =
                colon > 0 &&
                (/[,;·|]/.test(line.slice(colon + 1)) ||
                  /^(?:languages?|tools|frameworks|communication|research|programming|development|design|data)\s*:/i.test(
                    line,
                  ))
                  ? line.slice(colon + 1)
                  : line;
              return value
                .replace(bulletPattern, "")
                .replace(
                  /^(?:programming(?: languages)?|frameworks(?: and libraries)?|libraries|databases|cloud|platforms|soft skills|development|design|data)\s*:\s*/i,
                  "",
                )
                .split(/[,;·|•]/)
                .map((part) => [part])
                .filter((part) => part[0]?.trim());
            })
        : [block];
    expanded.forEach((item) => {
      const entry = entryFromBlock(category, item, entries.length);
      if (entry) {
        entries.push(entry);
        onEntry?.(entry, item.join("\n"));
      }
    });
  });
  return entries;
}

function sectionText(lines: string[]): string {
  return lines
    .map(clean)
    .filter((line) => !isSensitiveImportedLine(line))
    .join(" ")
    .slice(0, 6000);
}

export function deduplicateProfileLinks(
  links: StudentProfile["links"],
): StudentProfile["links"] {
  const seen = new Set<string>();
  return links.filter((link) => {
    try {
      const url = new URL(link.url);
      if (!["http:", "https:"].includes(url.protocol)) return true;
      const host = url.host.replace(/^www\./, "");
      // The printed URL and its PDF hyperlink often differ only in www,
      // protocol, or a trailing slash. Keep the first original destination.
      const key = `${host}${url.pathname.replace(/\/+$/, "")}${url.search}${url.hash}`;
      if (seen.has(key)) return false;
      seen.add(key);
    } catch {
      // Preserve unfinished/manual fields for the user to edit.
    }
    return true;
  });
}

/** Remove only an exact repeated opening statement. The headline still retains it. */
export function distinctIntroduction(headline: string, bio: string): string {
  const opening = headline
    .trim()
    .replace(/[.!?…]+$/, "")
    .trim();
  if (!opening || !bio.trim()) return bio;
  const normal = (value: string) =>
    value
      .trim()
      .replace(/[.!?…]+$/, "")
      .replace(/\s+/g, " ")
      .toLocaleLowerCase();
  if (normal(opening) === normal(bio)) return "";
  const pattern = opening
    .split(/\s+/)
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("\\s+");
  // A sentence end or an original line break is required: do not remove a shared phrase.
  const repeated = new RegExp(
    `^\\s*${pattern}(?:[.!?…]+(?=\\s|$)|(?=\\r?\\n)|$)\\s*`,
    "iu",
  ).exec(bio);
  return repeated ? bio.slice(repeated[0].length) : bio;
}

export function sanitizeImportedStudentProfile(
  profile: StudentProfile,
): StudentProfile {
  const next = structuredClone(profile);
  next.name = sanitizeImportedText(next.name, 120);
  next.headline = sanitizeImportedText(next.headline, 240);
  next.bio = sanitizeImportedText(next.bio, 6000);
  next.bio = distinctIntroduction(next.headline, next.bio);
  next.location = sanitizeImportedText(next.location, 120);
  next.links = deduplicateProfileLinks(next.links);
  for (const category of studentCategories) {
    next[category] = next[category]
      .map((entry) => {
        const title = sanitizeImportedText(entry.title, 240);
        if (!title && isSensitiveImportedLine(entry.title)) return null;
        return {
          ...entry,
          title,
          subtitle: sanitizeImportedText(entry.subtitle, 240),
          description: sanitizeImportedText(entry.description, 4000),
          imageAlt: sanitizeImportedText(entry.imageAlt, 240),
          date: sanitizeImportedText(entry.date, 100),
        };
      })
      .filter((entry): entry is StudentEntry => Boolean(entry));
  }
  return studentProfileSchema.parse(next);
}

function linkFromUrl(
  raw: string,
): { id: string; label: string; url: string } | null {
  const normalized = raw.replace(/[),.;]+$/, "");
  if (normalized.length > 2048) return null;
  const url = /^https?:\/\//i.test(normalized)
    ? normalized
    : `https://${normalized}`;
  try {
    const parsed = new URL(url);
    if (!["http:", "https:"].includes(parsed.protocol)) return null;
    const host = parsed.hostname.replace(/^www\./, "");
    const label =
      (
        {
          "github.com": "GitHub",
          "linkedin.com": "LinkedIn",
          "gitlab.com": "GitLab",
          "behance.net": "Behance",
          "dribbble.com": "Dribbble",
        } as Record<string, string>
      )[host] || host;
    return {
      id: slug(`${label}-${parsed.pathname}`),
      label: label.slice(0, 80),
      url: parsed.href,
    };
  } catch {
    return null;
  }
}

function importedLocation(line: string): string {
  const explicit = line.match(explicitLocationPattern)?.[1]?.trim();
  if (explicit)
    return !isSensitiveImportedLine(explicit) &&
      !emailPattern.test(explicit) &&
      !explicit.match(urlPattern)
      ? explicit.slice(0, 120)
      : "";
  // A city and region/country in the contact header is useful; street addresses
  // and unlabeled single words are deliberately not treated as locations.
  return !isSensitiveImportedLine(line) &&
    !rolePattern.test(line) &&
    !/\b(?:university|college|school|bsc|msc|beng|meng|ba|ma|phd)\b/i.test(
      line,
    ) &&
    /^[\p{L}\p{M} .’'-]{2,60},\s*[\p{L}\p{M} .’'-]{2,60}$/u.test(line)
    ? line.slice(0, 120)
    : "";
}

export function extractStudentProfile(input: string): {
  profile: StudentProfile;
  warnings: string[];
  method: "local";
  review: CvImportReview;
} {
  const warnings: string[] = [];
  const profile = emptyProfile();
  const review: CvImportReview = {
    counts: Object.fromEntries(
      studentCategories.map((category) => [category, 0]),
    ) as Record<StudentCategory, number>,
    sources: {},
    unclassified: [],
    needsReview: false,
  };
  if (typeof input !== "string" || !input.trim()) {
    return {
      profile,
      warnings: ["No CV text was supplied."],
      method: "local",
      review: { ...review, needsReview: true },
    };
  }
  const raw = input.slice(0, 40_000);
  if (input.length > raw.length)
    warnings.push("CV text was truncated at 40,000 characters.");
  // Inline headings are common in TXT files and in extracted PDF text.
  const lines = raw
    .replace(/\r/g, "")
    .split(/\n/)
    .flatMap((line) => {
      const trimmed = line.trim();
      const colon = trimmed.indexOf(":");
      return colon > 0 && isHeading(trimmed.slice(0, colon))
        ? [trimmed.slice(0, colon), trimmed.slice(colon + 1).trim()]
        : [trimmed];
    });
  const usable = lines.filter(Boolean);
  const sections = new Map<string, string[]>();
  let section = "";
  for (const [index, line] of lines.entries()) {
    if (isHeading(line)) {
      section = summaryHeading.test(headingValue(line))
        ? "summary"
        : categoryForHeading(line) ||
          (/^contact\b/i.test(headingValue(line)) ? "contact" : "ignored");
      if (sections.has(section)) sections.get(section)!.push("");
      else sections.set(section, []);
    } else if (
      section &&
      isUnclassifiedHeading(
        line,
        lines[index - 1] || "",
        lines[index + 1] || "",
      )
    ) {
      section = `unclassified-${review.unclassified.length + 1}`;
      review.unclassified.push({ id: section, heading: clean(line), text: "" });
      sections.set(section, []);
    } else if (section) sections.get(section)!.push(line);
  }
  const firstHeading = lines.findIndex(isHeading);
  const header = [
    ...(firstHeading < 0 ? lines : lines.slice(0, firstHeading)),
    ...(sections.get("contact") || []),
  ]
    .filter(Boolean)
    .slice(0, 24)
    .flatMap((line) => line.split(/\s*[|•·]\s*/))
    .map(clean)
    .filter(Boolean);
  const explicitName = header.find((line) =>
    /^(?:full name|name)\s*:/i.test(line),
  );
  const nameCandidate =
    explicitName?.replace(/^(?:full name|name)\s*:\s*/i, "") ||
    header.find(
      (line) =>
        !emailPattern.test(line) &&
        !line.match(urlPattern) &&
        !isHeading(line) &&
        !genericDocumentTitle.test(clean(line)) &&
        !explicitLocationPattern.test(line) &&
        !explicitHeadlinePattern.test(line) &&
        !rolePattern.test(line) &&
        !importedLocation(line) &&
        !isSensitiveImportedLine(line) &&
        /^[\p{L}][\p{L}\p{M} .’'-]{2,119}$/u.test(line),
    );
  if (nameCandidate) profile.name = clean(nameCandidate).slice(0, 120);
  const contactText = [...header, ...(sections.get("contact") || [])].join(
    "\n",
  );
  const email = contactText.match(emailPattern)?.[0];
  if (email) profile.email = email.slice(0, 254);
  const links = [...contactText.matchAll(urlPattern)]
    .map((match) => linkFromUrl(match[0]))
    .filter((link): link is { id: string; label: string; url: string } =>
      Boolean(link),
    );
  profile.links = deduplicateProfileLinks(links).slice(0, 20);
  profile.location = header.map(importedLocation).find(Boolean) || "";
  const headlineLine = header.find((line) =>
    explicitHeadlinePattern.test(line),
  );
  const shortHeadline = header.find(
    (line) =>
      line !== nameCandidate &&
      rolePattern.test(line) &&
      line.length <= 120 &&
      line.split(/\s+/).length <= 14 &&
      !emailPattern.test(line) &&
      !line.match(urlPattern) &&
      !isSensitiveImportedLine(line) &&
      !explicitLocationPattern.test(line) &&
      !descriptionStart.test(line) &&
      !/(?:[!?;]|\.(?:\s|$))/.test(line),
  );
  const introLines = header.filter(
    (line) =>
      line !== nameCandidate &&
      !explicitName?.includes(line) &&
      !explicitHeadlinePattern.test(line) &&
      !emailPattern.test(line) &&
      !line.match(urlPattern) &&
      !importedLocation(line) &&
      !explicitLocationPattern.test(line) &&
      !isSensitiveImportedLine(line) &&
      !genericDocumentTitle.test(line) &&
      !/^(?:(?:tel|telephone|phone|mobile)\s*:?\s*)?\+?[\d\s().-]{7,}$/i.test(
        line,
      ),
  );
  // PDF line breaks can split a sentence. Preserve it completely, then let
  // sanitisation keep that statement in the headline and the remaining prose in About.
  const introduction = sectionText(introLines);
  const openingSentence = introduction.match(/^.*?[.!?](?=\s|$)/)?.[0];
  const proseHeadline = openingSentence || introduction;
  profile.headline = (
    headlineLine?.match(explicitHeadlinePattern)?.[1] ||
    (sections.has("summary") && shortHeadline
      ? shortHeadline
      : proseHeadline.length <= 240 &&
          (openingSentence || rolePattern.test(proseHeadline))
        ? proseHeadline
        : shortHeadline) ||
    ""
  )
    .trim()
    .slice(0, 240);

  profile.bio = sectionText(sections.get("summary") || []);
  if (
    !profile.bio &&
    introduction.split(/\s+/).length >= 6 &&
    (introLines.length > 1 || introduction !== shortHeadline)
  )
    profile.bio = introduction;
  for (const category of studentCategories) {
    const content = sections.get(category);
    if (!content) continue;
    const entries = parseListSection(category, content, (entry, source) => {
      review.sources[entry.id] = source;
    });
    if (entries.length > 40)
      warnings.push(`${category} entries were limited to the first 40 items.`);
    profile[category] = entries.slice(0, 40);
  }
  // Recognise voluntary labels and common student/community participation
  // roles regardless of organisation. Ordinary tester and leadership jobs
  // remain experience; the review form allows any classification to be changed.
  const voluntary = profile.experience.filter(
    (entry) =>
      (/\b(?:volunteer|voluntary|unpaid)\b/i.test(entry.title) &&
        !/\bvolunteer\s+(?:coordinator|manager|management)\b/i.test(
          entry.title,
        )) ||
      /\b(?:course|class|student|faculty)\s+representative\b/i.test(
        entry.title,
      ) ||
      /\b(?:trusted|beta|community)\s+tester\s+program(?:me)?\b/i.test(
        entry.title,
      ),
  );
  if (voluntary.length) {
    profile.experience = profile.experience.filter(
      (entry) => !voluntary.includes(entry),
    );
    profile.volunteering = [...profile.volunteering, ...voluntary].slice(0, 40);
  }
  for (const item of review.unclassified) {
    item.text = (sections.get(item.id) || []).join("\n").trim().slice(0, 40000);
    warnings.push(
      `“${item.heading}” needs a category. Its text is kept below for review.`,
    );
  }
  if (
    !studentCategories.some((category) => profile[category].length) &&
    !review.unclassified.length
  ) {
    review.unclassified.push({
      id: "unclassified-cv",
      heading: "Unclassified CV content",
      text: lines
        .filter((line) => !isSensitiveImportedLine(line))
        .join("\n")
        .slice(0, 40000),
    });
  }
  if (
    lines.some(
      (line) =>
        !isHeading(line) &&
        /^(?:profile|education|experience|skills)\s+(?:profile|education|experience|skills)\b/i.test(
          line,
        ),
    )
  ) {
    warnings.push(
      "Some section headings appear joined together. Check the PDF reading order against the source.",
    );
  }
  if (!profile.name)
    warnings.push("Could not identify a name; review the imported details.");
  if (!profile.email && profile.links.length === 0)
    warnings.push("No email or web link was found.");
  if (!profile.bio) warnings.push("No summary/profile section was found.");
  if (!studentCategories.some((category) => profile[category].length > 0))
    warnings.push(
      "No recognised education, experience, project, skills, or activity sections were found.",
    );
  if (
    usable.some(
      (line) =>
        isSensitiveImportedLine(line) || sensitiveInlineLabel.test(line),
    )
  )
    warnings.push(
      "Private identity details, street addresses and dates of birth were left out of your imported details.",
    );
  const sanitized = sanitizeImportedStudentProfile(profile);
  for (const category of studentCategories)
    review.counts[category] = sanitized[category].length;
  review.needsReview =
    review.unclassified.length > 0 ||
    !sanitized.name ||
    !studentCategories.some((category) => sanitized[category].length) ||
    warnings.some((warning) =>
      /reading order|truncated|limited to/i.test(warning),
    );
  return {
    profile: sanitized,
    warnings: [...new Set(warnings)].slice(0, 20),
    method: "local",
    review,
  };
}

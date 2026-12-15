import { isCvHeading } from "../../shared/student";

export type CvReadResult = { text: string; warnings: string[] };
export type PdfTextItemLike = {
  str?: unknown;
  hasEOL?: unknown;
  transform?: unknown;
  width?: unknown;
  height?: unknown;
};
export type PdfAnnotationLike = { url?: unknown; rect?: unknown };

function pdfItemsWithLinks(
  items: readonly PdfTextItemLike[],
  annotations: readonly PdfAnnotationLike[],
): readonly PdfTextItemLike[] {
  const additions = new Map<number, Set<string>>();
  for (const annotation of annotations) {
    if (
      typeof annotation.url !== "string" ||
      annotation.url.length > 2048 ||
      !Array.isArray(annotation.rect) ||
      annotation.rect.length !== 4 ||
      !annotation.rect.every(
        (value) => typeof value === "number" && Number.isFinite(value),
      )
    )
      continue;
    let url: string;
    try {
      const parsed = new URL(annotation.url);
      if (!["https:", "http:"].includes(parsed.protocol)) continue;
      url = parsed.href;
    } catch {
      continue;
    }
    const [left, bottom, right, top] = annotation.rect as number[];
    let anchor = -1;
    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];
      if (typeof item.str !== "string" || !item.str.trim()) continue;
      const x = pdfCoordinate(item, 4);
      const y = pdfCoordinate(item, 5);
      const width = pdfNumber(item.width);
      const height = pdfNumber(item.height) ?? 10;
      if (
        x !== null &&
        y !== null &&
        width !== null &&
        Math.min(x + width, right) > Math.max(x, left) &&
        Math.min(y + height, top) > Math.max(y - height * 0.2, bottom)
      )
        anchor = index;
    }
    if (anchor < 0 || (items[anchor].str as string).includes(url)) continue;
    const urls = additions.get(anchor) || new Set<string>();
    urls.add(url);
    additions.set(anchor, urls);
  }
  // Keep annotation destinations next to their visible label. Appending every
  // link at the end of the PDF would attach project links to the wrong section.
  return items.map((item, index) =>
    additions.has(index)
      ? {
          ...item,
          str: `${item.str} (${[...additions.get(index)!].join(" ")})`,
        }
      : item,
  );
}

function pdfCoordinate(item: PdfTextItemLike, index: number): number | null {
  if (!Array.isArray(item.transform)) return null;
  const value = item.transform[index];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function pdfNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : null;
}

function prioritizePdfHeader(
  items: readonly PdfTextItemLike[],
): readonly PdfTextItemLike[] {
  const textItems = items.filter(
    (item) => typeof item.str === "string" && item.str.trim(),
  );
  const firstY = textItems
    .map((item) => pdfCoordinate(item, 5))
    .find((value): value is number => value !== null);
  const yValues = textItems
    .map((item) => pdfCoordinate(item, 5))
    .filter((value): value is number => value !== null);
  const maxY = yValues.length ? Math.max(...yValues) : null;
  // Some browser-generated PDFs expose body columns first and append the
  // header text last. Move only a clear top-of-page band to the front, keeping
  // item order inside and outside that band so columns are not re-sorted.
  if (firstY === undefined || maxY === null || maxY - firstY <= 80)
    return items;
  const cutoff = maxY - 80;
  const header: PdfTextItemLike[] = [];
  const body: PdfTextItemLike[] = [];
  for (const item of items) {
    const y = pdfCoordinate(item, 5);
    if (y !== null && y >= cutoff) header.push(item);
    else body.push(item);
  }
  return header.length && body.length ? [...header, ...body] : items;
}

/** Find a repeated gutter, not merely a large space on one line. Section
 * headings on both sides distinguish real columns from right-aligned dates. */
function orderPdfColumns(items: readonly PdfTextItemLike[]): {
  items: readonly PdfTextItemLike[];
  warnings: string[];
} {
  const positioned = items.filter(
    (item) =>
      typeof item.str === "string" &&
      item.str.trim() &&
      pdfCoordinate(item, 4) !== null &&
      pdfCoordinate(item, 5) !== null &&
      pdfNumber(item.width) !== null,
  );
  if (positioned.length < 8) return { items, warnings: [] };
  const rows: { y: number; height: number; items: PdfTextItemLike[] }[] = [];
  for (const item of [...positioned].sort(
    (a, b) =>
      pdfCoordinate(b, 5)! - pdfCoordinate(a, 5)! ||
      pdfCoordinate(a, 4)! - pdfCoordinate(b, 4)!,
  )) {
    const y = pdfCoordinate(item, 5)!;
    const height = pdfNumber(item.height) || 10;
    const row = rows.at(-1);
    if (row && Math.abs(row.y - y) <= Math.max(2, height * 0.3))
      row.items.push(item);
    else rows.push({ y, height, items: [item] });
  }
  const minX = Math.min(...positioned.map((item) => pdfCoordinate(item, 4)!));
  const candidates: { start: number; rows: Set<number> }[] = [];
  for (const row of rows) {
    row.items.sort((a, b) => pdfCoordinate(a, 4)! - pdfCoordinate(b, 4)!);
    for (let i = 1; i < row.items.length; i++) {
      const left = row.items[i - 1],
        right = row.items[i];
      const start = pdfCoordinate(right, 4)!;
      const gap = start - pdfCoordinate(left, 4)! - pdfNumber(left.width)!;
      if (gap < Math.max(24, row.height * 2) || start - minX < 140) continue;
      let candidate = candidates.find(
        (entry) => Math.abs(entry.start - start) < 12,
      );
      if (!candidate) {
        candidate = { start, rows: new Set() };
        candidates.push(candidate);
      }
      candidate.rows.add(row.y);
    }
  }
  let ambiguous = false;
  for (const candidate of candidates.sort(
    (a, b) => b.rows.size - a.rows.size,
  )) {
    if (candidate.rows.size < 3) continue;
    const cut = candidate.start - 12;
    const top = Math.max(...candidate.rows);
    const body = rows.filter((row) => row.y <= top + 2);
    const textOn = (row: (typeof rows)[number], right: boolean) =>
      row.items
        .filter((item) => pdfCoordinate(item, 4)! >= cut === right)
        .map((item) => item.str as string)
        .join(" ")
        .trim();
    const left = body.map((row) => textOn(row, false));
    const right = body.map((row) => textOn(row, true));
    const substantial = (lines: string[]) =>
      lines.filter((line) => line.length >= 18 && /[A-Za-z]{3}/.test(line))
        .length;
    if (substantial(left) < 3 || substantial(right) < 3) continue;
    const crossesGutter = body.some((row) =>
      row.items.some(
        (item) =>
          pdfCoordinate(item, 4)! < cut &&
          pdfCoordinate(item, 4)! + pdfNumber(item.width)! >
            candidate.start + 12,
      ),
    );
    if (!left.some(isCvHeading) || !right.some(isCvHeading) || crossesGutter) {
      ambiguous = true;
      continue;
    }
    const header = rows
      .filter((row) => row.y > top + 2)
      .flatMap((row) => row.items);
    const column = (isRight: boolean) =>
      body.flatMap((row) =>
        row.items.filter((item) => pdfCoordinate(item, 4)! >= cut === isRight),
      );
    return {
      items: [...header, ...column(false), ...column(true)],
      warnings: [],
    };
  }
  return {
    items,
    warnings: ambiguous
      ? [
          "This PDF has an uncertain column layout. Compare the imported sections with the source or paste its text in reading order.",
        ]
      : [],
  };
}

/**
 * Rebuilds readable lines from PDF.js text items. PDF.js exposes line
 * boundaries through hasEOL on some PDFs and through the baseline in transform
 * on others. Item order is retained within the source columns; only a clear
 * top-of-page header band is promoted when a browser PDF appends it last.
 */
function rebuildPdfText(items: readonly PdfTextItemLike[]): string {
  const lines: string[] = [];
  let line = "";
  let lineY: number | null = null;
  let lineHeight = 0;
  let lineEndX: number | null = null;
  let previousY: number | null = null;
  let previousHeight = 0;

  const flush = () => {
    if (line || lines.length === 0) lines.push(line.trimEnd());
    line = "";
    lineY = null;
    lineHeight = 0;
    lineEndX = null;
  };
  const addLineGap = (y: number | null, height: number) => {
    if (y === null || previousY === null || lines.length === 0) return;
    const gap = Math.abs(y - previousY);
    const threshold = Math.max(24, Math.max(previousHeight, height) * 2);
    if (gap > threshold && lines[lines.length - 1] !== "") lines.push("");
  };

  for (const item of items) {
    const value = typeof item.str === "string" ? item.str : "";
    const y = pdfCoordinate(item, 5);
    const x = pdfCoordinate(item, 4);
    const width = pdfNumber(item.width);
    const height = pdfNumber(item.height) ?? 0;
    const lineChanged =
      line &&
      y !== null &&
      lineY !== null &&
      Math.abs(y - lineY) > Math.max(2, Math.max(lineHeight, height) * 0.25);

    if (lineChanged) {
      flush();
      addLineGap(y, height);
      if (y !== null) {
        previousY = y;
        previousHeight = height;
      }
    } else if (!line) {
      addLineGap(y, height);
      if (y !== null) {
        previousY = y;
        previousHeight = height;
      }
    }

    if (value) {
      if (lineY === null) lineY = y;
      const separatedByPosition =
        x !== null && lineEndX !== null && x - lineEndX > 1;
      const separatedWithoutPosition = x === null || lineEndX === null;
      if (
        line &&
        !/[\s\u00a0]$/.test(line) &&
        !/^[\s\u00a0]/.test(value) &&
        (separatedByPosition || separatedWithoutPosition)
      )
        line += " ";
      line += value;
      if (x !== null && width !== null) lineEndX = x + width;
      else lineEndX = null;
      lineHeight = Math.max(lineHeight, height);
    }

    if (item.hasEOL === true) {
      if (line) flush();
      if (y !== null) previousY = y;
      previousHeight = height;
    }
  }
  if (line) flush();
  return lines
    .join("\n")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
}

export function pdfTextWithReview(
  items: readonly PdfTextItemLike[],
  annotations: readonly PdfAnnotationLike[] = [],
): CvReadResult {
  const ordered = orderPdfColumns(pdfItemsWithLinks(items, annotations));
  return {
    text: rebuildPdfText(prioritizePdfHeader(ordered.items)),
    warnings: ordered.warnings,
  };
}

export function pdfTextItemsToText(
  items: readonly PdfTextItemLike[],
  annotations: readonly PdfAnnotationLike[] = [],
): string {
  return pdfTextWithReview(items, annotations).text;
}

export async function readCv(file: File): Promise<string> {
  return (await readCvWithReview(file)).text;
}

export async function readCvWithReview(file: File): Promise<CvReadResult> {
  if (file.size > 10 * 1024 * 1024)
    throw new Error("Choose a CV smaller than 10 MB.");
  const extension = file.name.split(".").pop()?.toLowerCase();
  const bounded = (text: string, warnings: string[] = []): CvReadResult => ({
    text: text.slice(0, 40000),
    warnings: [
      ...new Set([
        ...warnings,
        ...(text.length > 40000
          ? ["CV text was truncated at 40,000 characters."]
          : []),
      ]),
    ],
  });
  if (extension === "txt") return bounded(await file.text());
  if (extension === "docx") {
    const mammoth = await import("mammoth");
    return bounded(
      (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() }))
        .value,
    );
  }
  if (extension === "pdf") {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url,
    ).href;
    const task = pdfjs.getDocument({ data: await file.arrayBuffer() });
    const pdf = await task.promise;
    try {
      const pages: string[] = [];
      const warnings: string[] = [];
      if (pdf.numPages > 20)
        warnings.push("Only the first 20 PDF pages were imported.");
      for (let i = 1; i <= Math.min(pdf.numPages, 20); i++) {
        const page = await pdf.getPage(i);
        const [content, annotations] = await Promise.all([
          page.getTextContent(),
          page.getAnnotations({ intent: "display" }).catch(() => []),
        ]);
        const result = pdfTextWithReview(
          content.items as unknown as PdfTextItemLike[],
          annotations as PdfAnnotationLike[],
        );
        pages.push(result.text);
        warnings.push(...result.warnings);
      }
      const text = pages.join("\n\n");
      if (!text.trim())
        throw new Error(
          "This PDF looks like a scan. Paste your CV text or enter your details instead.",
        );
      return bounded(text, warnings);
    } finally {
      await task.destroy();
    }
  }
  throw new Error("Choose a PDF, Word document (.docx) or plain text file.");
}
export async function readImage(file: File): Promise<string> {
  if (
    !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)
  )
    throw new Error("Choose a JPG, PNG, WebP or GIF image.");
  if (file.size > 15 * 1024 * 1024)
    throw new Error("Choose an image smaller than 15 MB.");
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error(
      "This image could not be opened. Choose a different image.",
    );
  });
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  let quality = 0.84;
  let data = canvas.toDataURL("image/webp", quality);
  while (data.length > 240000 && quality > 0.45) {
    quality -= 0.1;
    data = canvas.toDataURL("image/webp", quality);
  }
  if (data.length > 530000)
    throw new Error(
      "This image is too detailed to store. Try a smaller image.",
    );
  return data;
}

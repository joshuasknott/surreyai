import type {
  ElementPlacement,
  PortfolioDocument,
  PortfolioSection,
  SelectedElement,
} from "./portfolio";

export type CanvasDevice = "desktop" | "mobile";
export function elementKey(target: SelectedElement) {
  return target.itemId
    ? `item:${target.itemId}:${target.itemField || "record"}`
    : target.field;
}
export function elementPlacement(
  document: PortfolioDocument,
  target: SelectedElement,
  device: CanvasDevice,
): ElementPlacement {
  return (
    document.sections.find((section) => section.id === target.sectionId)
      ?.elementStyles?.[elementKey(target)]?.[device] || {}
  );
}
export function placementAtWidth(
  placement: ElementPlacement,
  width: number,
): ElementPlacement {
  const ratio = width / (placement.viewport || width);
  return {
    ...placement,
    ...(placement.x !== undefined ? { x: placement.x * ratio } : {}),
    ...(placement.width !== undefined
      ? { width: placement.width * ratio }
      : {}),
    viewport: width,
  };
}
export function placeElement(
  document: PortfolioDocument,
  target: SelectedElement,
  device: CanvasDevice,
  placement: ElementPlacement | null,
): PortfolioDocument {
  const next = structuredClone(document);
  const section = next.sections.find(
    (section) => section.id === target.sectionId,
  );
  if (!section) return next;
  const key = elementKey(target);
  const styles = (section.elementStyles ||= {});
  const entry = (styles[key] ||= {});
  if (placement) entry[device] = { ...entry[device], ...placement };
  else delete entry[device];
  if (!Object.keys(entry).length) delete styles[key];
  if (!Object.keys(styles).length) delete section.elementStyles;
  return next;
}
export function hasItemContent(item: PortfolioSection["items"][number]) {
  return Boolean(
    item.title.trim() ||
    item.subtitle.trim() ||
    item.description.trim() ||
    item.image ||
    item.date ||
    item.url ||
    item.tags.length,
  );
}
/** Canvas writing is independent from the original, private CV facts. */
export function editElement(
  document: PortfolioDocument,
  target: SelectedElement,
  value: string,
): PortfolioDocument {
  const next = structuredClone(document);
  const section = next.sections.find(
    (section) => section.id === target.sectionId,
  );
  if (!section) return next;
  const text = value.trim() ? value : "";
  if (target.itemId && target.itemField) {
    const item = section.items.find((item) => item.id === target.itemId);
    if (item) {
      item[target.itemField] = text;
      if (target.itemField === "image" && !text) item.imageAlt = "";
    }
    section.items = section.items.filter(hasItemContent);
  } else if (["title", "subtitle", "body", "image"].includes(target.field)) {
    section[target.field as "title" | "subtitle" | "body" | "image"] = text;
    if (target.field === "image" && !text) section.imageAlt = "";
  }
  if (!text && section.elementStyles)
    delete section.elementStyles[elementKey(target)];
  if (
    !text &&
    section.id.startsWith("element_") &&
    !section.title &&
    !section.subtitle &&
    !section.body &&
    !section.image &&
    !section.items.length &&
    !section.buttonLabel &&
    next.sections.length > 1
  )
    next.sections = next.sections.filter(
      (candidate) => candidate.id !== section.id,
    );
  return next;
}
export function removeElement(
  document: PortfolioDocument,
  target: SelectedElement,
): PortfolioDocument {
  if (target.field === "section") {
    const next = structuredClone(document);
    if (next.sections.length > 1)
      next.sections = next.sections.filter(
        (section) => section.id !== target.sectionId,
      );
    else
      next.sections[0] = {
        ...next.sections[0],
        title: "",
        subtitle: "",
        body: "",
        image: "",
        imageAlt: "",
        items: [],
        buttonLabel: "",
        buttonUrl: "",
        elementStyles: undefined,
      };
    return next;
  }
  if (target.itemId && !target.itemField) {
    const next = structuredClone(document);
    const section = next.sections.find(
      (section) => section.id === target.sectionId,
    );
    if (section) {
      section.items = section.items.filter((item) => item.id !== target.itemId);
      for (const key of Object.keys(section.elementStyles || {}))
        if (key.startsWith(`item:${target.itemId}:`))
          delete section.elementStyles![key];
    }
    return next;
  }
  return editElement(document, target, "");
}

const quote = (value: string) =>
  '"' +
  value.replace(
    /[\\"<>\r\n\f]/g,
    (character) => `\\${character.codePointAt(0)!.toString(16)} `,
  ) +
  '"';
export function elementSelector(target: SelectedElement) {
  const common = `[data-section-id=${quote(target.sectionId)}][data-field=${quote(target.field)}]`;
  return (
    common +
    (target.itemId
      ? `[data-item-id=${quote(target.itemId)}]${target.itemField ? `[data-item-field=${quote(target.itemField)}]` : ":not([data-item-field])"}`
      : ":not([data-item-id])")
  );
}
export function keySelection(
  sectionId: string,
  key: string,
): SelectedElement | undefined {
  if (["title", "subtitle", "body", "image", "section"].includes(key))
    return { sectionId, field: key as SelectedElement["field"] };
  const match = /^item:(.+):(record|title|subtitle|description|image)$/.exec(
    key,
  );
  if (match)
    return {
      sectionId,
      field: "item",
      itemId: match[1],
      ...(match[2] !== "record"
        ? { itemField: match[2] as SelectedElement["itemField"] }
        : {}),
    };
}
const stacks = {
  inter: "Inter,Arial,sans-serif",
  fraunces: "Fraunces,Georgia,serif",
  "space-grotesk": "'Space Grotesk',Arial,sans-serif",
  "plex-mono": "'IBM Plex Mono',monospace",
};
export function placementDeclarations(style: ElementPlacement, mobile = false) {
  const viewport = style.viewport || (mobile ? 390 : 1140);
  const declarations = [
    "position:relative!important",
    "box-sizing:border-box!important",
    "min-width:0!important",
    "max-width:calc(100vw - 32px)!important",
  ];
  if (style.x !== undefined || style.y !== undefined)
    declarations.push(
      `translate:${((style.x || 0) / viewport) * 100}vw ${style.y || 0}px!important`,
    );
  if (style.width !== undefined)
    declarations.push(
      `width:${(style.width / viewport) * 100}vw!important`,
      "display:block!important",
    );
  if (style.height !== undefined)
    declarations.push(`min-height:${style.height}px!important`);
  if (style.fontSize !== undefined)
    declarations.push(`font-size:${style.fontSize}px!important`);
  if (style.fontFamily)
    declarations.push(`font-family:${stacks[style.fontFamily]}!important`);
  if (style.fontWeight)
    declarations.push(`font-weight:${style.fontWeight}!important`);
  if (style.color) declarations.push(`color:${style.color}!important`);
  if (style.align) declarations.push(`text-align:${style.align}!important`);
  if (style.textTransform)
    declarations.push(`text-transform:${style.textTransform}!important`);
  if (style.lineHeight !== undefined)
    declarations.push(`line-height:${style.lineHeight}!important`);
  if (style.letterSpacing !== undefined)
    declarations.push(`letter-spacing:${style.letterSpacing}px!important`);
  if (style.layer !== undefined)
    declarations.push(`z-index:${style.layer}!important`);
  return declarations.join(";");
}
/** Pure CSS keeps exported and server-rendered sites independent of editor JavaScript. */
export function canvasStyles(document: PortfolioDocument) {
  let css = "";
  for (const section of document.sections)
    for (const [key, presentation] of Object.entries(
      section.elementStyles || {},
    )) {
      const target = keySelection(section.id, key);
      if (!target) continue;
      const selector = `:is(.studio-portfolio,.pf-site):is(.studio-portfolio,.pf-site) ${elementSelector(target)}`;
      if (presentation.desktop)
        css += `@media(min-width:761px){${selector}{${placementDeclarations(presentation.desktop)}}${presentation.desktop.height ? `${selector}:is(img){height:${presentation.desktop.height}px!important;max-height:none!important;object-fit:contain!important}` : ""}}`;
      if (presentation.desktop) {
        const {
          fontFamily,
          fontWeight,
          color,
          align,
          textTransform,
          lineHeight,
          letterSpacing,
          fontSize,
        } = presentation.desktop;
        const typography = {
          fontFamily,
          fontWeight,
          color,
          align,
          textTransform,
          lineHeight,
          letterSpacing,
        };
        if (
          Object.values(typography).some((value) => value !== undefined) ||
          fontSize !== undefined
        )
          css += `@media(max-width:760px){${selector}{${placementDeclarations(typography, true)}${fontSize !== undefined ? `;font-size:clamp(12px,12vw,${fontSize}px)!important` : ""}}}`;
      }
      if (presentation.mobile)
        css += `@media(max-width:760px){${selector}{${placementDeclarations(presentation.mobile, true)}}${presentation.mobile.height ? `${selector}:is(img){height:${presentation.mobile.height}px!important;max-height:none!important;object-fit:contain!important}` : ""}}`;
      // Desktop coordinates are deliberately absent on mobile: natural content flow is the fallback.
    }
  return css;
}

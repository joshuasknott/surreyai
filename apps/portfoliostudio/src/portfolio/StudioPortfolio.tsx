import type { CSSProperties, ReactNode } from "react";
import type {
  PortfolioItem,
  PortfolioSection,
  SelectedElement,
} from "../../shared/portfolio";
import type { PortfolioRendererProps } from "./PortfolioRenderer";
import type { StudioDesign } from "../data/studio-designs";
import { distinctIntroduction } from "../../shared/student";
import { hasItemContent } from "../../shared/canvas";
import { TextField } from "./PortfolioText";
import "./studio-compositions.css";
import "./studio.css";

type Editing = Pick<
  PortfolioRendererProps,
  "editable" | "selected" | "onSelect" | "onEdit"
>;
const anchor = (id: string) => `section-${id.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
const pick = (
  sectionId: string,
  field: SelectedElement["field"],
  itemId?: string,
  itemField?: SelectedElement["itemField"],
): SelectedElement => ({ sectionId, field, itemId, itemField });
const fonts = {
  inter: "Inter, Arial, sans-serif",
  fraunces: "Fraunces, Georgia, serif",
  "space-grotesk": "'Space Grotesk', Inter, sans-serif",
  "plex-mono": "'IBM Plex Mono', monospace",
};
function href(value: string) {
  if (/^#[A-Za-z][A-Za-z0-9_-]*$/.test(value)) return value;
  if (
    value.startsWith("/") &&
    !value.startsWith("//") &&
    !/[\r\n<>]/.test(value)
  )
    return value;
  try {
    return ["http:", "https:", "mailto:", "tel:"].includes(
      new URL(value).protocol,
    )
      ? value
      : undefined;
  } catch {
    return undefined;
  }
}

function Prose({
  value,
  expanded = false,
  sectionId,
  field,
  itemId,
  ...editing
}: Editing & {
  value: string;
  expanded?: boolean;
  sectionId: string;
  field: "body" | "item";
  itemId?: string;
}) {
  const full = (
    <TextField
      {...editing}
      editable={Boolean(editing.editable)}
      sectionId={sectionId}
      field={field}
      itemId={itemId}
      itemField={itemId ? "description" : undefined}
      value={value}
      className="description"
      as="p"
    />
  );
  if (!value && !editing.editable) return null;
  if (editing.editable || expanded || value.length <= 470) return full;
  const sentence = value
    .slice(0, 280)
    .match(/^.{60,}?[.!?](?:\s|$)/s)?.[0]
    ?.trim();
  const end = value.lastIndexOf(" ", 260);
  const excerpt = sentence || value.slice(0, end > 100 ? end : 260) + "…";
  return (
    <>
      <p className="description excerpt">{excerpt}</p>
      <details className="long-text">
        <summary>Read full description</summary>
        {full}
      </details>
    </>
  );
}

function Media({
  section,
  item,
  ...editing
}: Editing & { section: PortfolioSection; item?: PortfolioItem }) {
  const source = item || section;
  if (!source.image || (!item && section.style.imagePosition === "none"))
    return null;
  return (
    <figure
      className={
        editing.selected?.sectionId === section.id &&
        (item
          ? editing.selected.itemId === item.id &&
            editing.selected.itemField === "image"
          : editing.selected.field === "image")
          ? "is-selected"
          : undefined
      }
    >
      <img
        src={source.image}
        alt={source.imageAlt || source.title}
        loading={section.type === "hero" ? "eager" : "lazy"}
        data-section-id={section.id}
        data-field={item ? "item" : "image"}
        data-item-id={item?.id}
        data-item-field={item ? "image" : undefined}
        onClick={(event) => {
          if (editing.editable) {
            event.stopPropagation();
            editing.onSelect?.(
              pick(
                section.id,
                item ? "item" : "image",
                item?.id,
                item ? "image" : undefined,
              ),
            );
          }
        }}
      />
    </figure>
  );
}

function Record({
  section,
  item,
  index,
  ...editing
}: Editing & {
  section: PortfolioSection;
  item: PortfolioItem;
  index: number;
}) {
  const link = href(item.url);
  const title = (
    <TextField
      {...editing}
      editable={Boolean(editing.editable)}
      sectionId={section.id}
      field="item"
      itemId={item.id}
      itemField="title"
      value={item.title}
      as={link && !editing.editable ? "span" : "h3"}
    />
  );
  return (
    <article
      className={`record ${item.image ? "has-media" : "no-media"}`}
      data-entry={item.id}
      data-item-id={item.id}
      data-section-id={section.id}
      data-field="item"
      tabIndex={editing.editable ? 0 : undefined}
      onClick={(event) => {
        if (editing.editable) {
          event.stopPropagation();
          editing.onSelect?.(pick(section.id, "item", item.id));
        }
      }}
      onKeyDown={(event) => {
        if (
          editing.editable &&
          event.target === event.currentTarget &&
          ["Enter", " "].includes(event.key)
        ) {
          event.preventDefault();
          editing.onSelect?.(pick(section.id, "item", item.id));
        }
      }}
    >
      <span className="record-number" aria-hidden="true">
        {String(index + 1).padStart(2, "0")}
      </span>
      <Media section={section} item={item} {...editing} />
      <div className="record-date">{item.date}</div>
      <div className="record-copy">
        {link && !editing.editable ? (
          <h3>
            <a
              href={link}
              target={link.startsWith("http") ? "_blank" : undefined}
              rel="noopener noreferrer"
            >
              {title} <span aria-hidden="true">↗</span>
            </a>
          </h3>
        ) : (
          title
        )}
        {item.subtitle && (
          <TextField
            {...editing}
            editable={Boolean(editing.editable)}
            sectionId={section.id}
            field="item"
            itemId={item.id}
            itemField="subtitle"
            value={item.subtitle}
            className="subtitle"
            as="p"
          />
        )}
        <Prose
          {...editing}
          expanded={Boolean(section.elementStyles)}
          sectionId={section.id}
          field="item"
          itemId={item.id}
          value={item.description}
        />
        {item.tags.length > 0 && (
          <ul className="tags">
            {item.tags.map((tag, index) => (
              <li key={index}>{tag}</li>
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}

function isWords(section: PortfolioSection) {
  return (
    ["skills", "interests"].includes(section.type) &&
    section.items.every(
      (item) =>
        !item.description &&
        !item.subtitle &&
        !item.image &&
        !item.date &&
        !item.url &&
        !item.tags.length,
    )
  );
}
function Records({
  section,
  ...editing
}: Editing & { section: PortfolioSection }) {
  section = { ...section, items: section.items.filter(hasItemContent) };
  if (isWords(section))
    return (
      <ul className="word-list">
        {section.items.map((item) => (
          <li key={item.id} data-entry={item.id}>
            <TextField
              {...editing}
              editable={Boolean(editing.editable)}
              sectionId={section.id}
              field="item"
              itemId={item.id}
              itemField="title"
              value={item.title}
            />
          </li>
        ))}
      </ul>
    );
  const limit = editing.editable
    ? section.items.length
    : section.initialItemCount || section.items.length;
  const render = (item: PortfolioItem, index: number) => (
    <Record
      key={item.id}
      {...editing}
      section={section}
      item={item}
      index={index}
    />
  );
  return (
    <>
      {section.items.slice(0, limit).map(render)}
      {section.items.length > limit && (
        <details className="more-records">
          <summary>Show {section.items.length - limit} more entries</summary>
          {section.items
            .slice(limit)
            .map((item, index) => render(item, index + limit))}
        </details>
      )}
    </>
  );
}

function sectionStyle(section: PortfolioSection): CSSProperties {
  return {
    background: section.style.background,
    color: section.style.color,
    textAlign:
      section.style.textAlign !== "left" ? section.style.textAlign : undefined,
    "--accent": section.style.accent,
    "--studio-heading-size": section.style.headingSize
      ? `${section.style.headingSize}px`
      : undefined,
    "--studio-columns": section.style.columns,
    ...(section.style.paddingTop !== 44
      ? { paddingTop: section.style.paddingTop }
      : {}),
    ...(section.style.paddingBottom !== 56
      ? { paddingBottom: section.style.paddingBottom }
      : {}),
  } as CSSProperties;
}
function Action({
  section,
  editable,
}: {
  section: PortfolioSection;
  editable?: boolean;
}) {
  const link = href(section.buttonUrl);
  return section.buttonLabel && (link || editable) ? (
    <a className="studio-action" href={editable ? undefined : link}>
      {section.buttonLabel}
    </a>
  ) : null;
}

export function StudioPortfolio({
  document,
  design,
  editable = false,
  selected,
  onSelect,
  onEdit,
}: PortfolioRendererProps & { design: StudioDesign }) {
  const editing = { editable, selected, onSelect, onEdit };
  const { profile, theme } = document;
  const contact = (
    <div className="contact-links">
      {profile.email && <a href={`mailto:${profile.email}`}>{profile.email}</a>}
      {profile.links
        .filter((link) => href(link.url))
        .map((link) => (
          <a
            key={link.id}
            href={href(link.url)}
            target={link.url.startsWith("http") ? "_blank" : undefined}
            rel="noopener noreferrer"
          >
            {link.label || link.url} ↗
          </a>
        ))}
    </div>
  );
  const hasContact = Boolean(
    profile.email || profile.links.some((link) => href(link.url)),
  );
  const visible = document.sections.filter(
    (section) =>
      section.visible &&
      (section.items.some(hasItemContent) ||
        section.title.trim() ||
        section.body ||
        section.subtitle ||
        section.image ||
        section.buttonLabel ||
        (section.type === "contact" && hasContact)),
  );
  const hero = visible[0]?.type === "hero" ? visible[0] : undefined;
  const footer =
    visible.at(-1)?.type === "contact" ? visible.at(-1) : undefined;
  const sections = visible.filter(
    (section) => section !== hero && section !== footer,
  );
  const nav = (
    <nav className="section-nav" aria-label="Portfolio sections">
      {sections
        .filter((section) => section.title.trim())
        .map((section, index) => (
          <a key={section.id} href={`#${anchor(section.id)}`}>
            <span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
            {section.title || section.type}
          </a>
        ))}
    </nav>
  );
  const selectedSection = (section: PortfolioSection) =>
    editable &&
    selected?.sectionId === section.id &&
    selected.field === "section"
      ? " studio-selected-section"
      : "";
  const textOnly = !visible.some((section) =>
    section.items.some((item) => item.image),
  );
  const renderSection = (
    section: PortfolioSection,
    index: number,
  ): ReactNode => (
    <section
      key={section.id}
      id={anchor(section.id)}
      className={`section section-${section.sourceCategory || section.type} ${section.layout !== "editorial" ? `custom-layout custom-layout-${section.layout}` : ""} ${section.type === "text" && section.layout === "full" ? "is-free-element" : ""} ${isWords(section) ? "word-section" : ""}${selectedSection(section)} ${section.style.headingSize ? "custom-section-heading" : ""}`}
      data-section-id={section.id}
      data-source-category={section.sourceCategory}
      data-category={section.sourceCategory}
      data-field="section"
      style={sectionStyle(section)}
      onClick={() => onSelect?.(pick(section.id, "section"))}
    >
      {section.title.trim() && (
        <header className="section-heading">
          <span className="section-number" aria-hidden="true">
            {String(index + 1).padStart(2, "0")}
          </span>
          <TextField
            {...editing}
            sectionId={section.id}
            field="title"
            value={section.title}
            as="h2"
          />
        </header>
      )}
      <div className="records">
        {section.subtitle && (
          <TextField
            {...editing}
            sectionId={section.id}
            field="subtitle"
            value={section.subtitle}
            className="subtitle"
            as="p"
          />
        )}
        {section.body && (
          <Prose
            {...editing}
            expanded={Boolean(section.elementStyles)}
            sectionId={section.id}
            field="body"
            value={section.body}
          />
        )}
        <Media {...editing} section={section} />
        <Records {...editing} section={section} />
        <Action section={section} editable={editable} />
        {section.type === "contact" && hasContact && contact}
      </div>
    </section>
  );
  return (
    <div
      className={`studio-portfolio t-${design.slug} revised ${design.revision === 3 ? "edition-three" : ""} ${profile.name.length > 25 ? "long-name" : ""} ${sections[0]?.items.length >= 3 ? "dense-lead" : ""} ${textOnly ? "text-only" : ""} ${editable ? "pf-editing" : ""} ${theme.headingFont !== design.theme.headingFont ? "custom-heading-font" : ""} ${theme.bodyFont !== design.theme.bodyFont ? "custom-body-font" : ""} ${theme.fontSize !== design.theme.fontSize ? "custom-body-size" : ""}`}
      data-template={document.templateId}
      data-concept={design.slug}
      data-custom-width={theme.maxWidth !== design.theme.maxWidth || undefined}
      data-custom-weight={
        theme.headingWeight !== design.theme.headingWeight || undefined
      }
      data-custom-radius={theme.radius !== design.theme.radius || undefined}
      onClickCapture={
        editable
          ? (event) => {
              if ((event.target as HTMLElement).closest("a"))
                event.preventDefault();
            }
          : undefined
      }
      style={
        {
          "--bg": theme.background,
          "--ink": theme.color,
          "--muted": theme.muted,
          "--accent": theme.accent,
          "--rule": theme.border,
          "--studio-heading-font": fonts[theme.headingFont],
          "--studio-body-font": fonts[theme.bodyFont],
          "--studio-body-size": `${theme.fontSize}px`,
          "--studio-max-width": `${theme.maxWidth}px`,
          "--studio-heading-weight": theme.headingWeight,
          "--studio-radius": `${theme.radius}px`,
        } as CSSProperties
      }
    >
      <a className="studio-skip" href="#portfolio-content">
        Skip to content
      </a>
      {theme.showHeader !== false && (
        <div className="site-top">
          <a className="site-name" href="#top">
            Portfolio
          </a>
          <span>Personal portfolio</span>
        </div>
      )}
      <main id="top" className="portfolio-layout">
        {hero && (
          <header
            id={anchor(hero.id)}
            className={`hero${selectedSection(hero)} ${hero.layout !== "editorial" ? `custom-layout custom-layout-${hero.layout}` : ""} ${hero.style.headingSize ? "custom-section-heading" : ""}`}
            data-section-id={hero.id}
            data-field="section"
            style={sectionStyle(hero)}
            onClick={() => onSelect?.(pick(hero.id, "section"))}
          >
            <div className="hero-identity">
              {profile.location && (
                <p className="location">{profile.location}</p>
              )}
              <TextField
                {...editing}
                sectionId={hero.id}
                field="title"
                value={hero.title}
                as="h1"
              />
              {hero.subtitle && (
                <TextField
                  {...editing}
                  sectionId={hero.id}
                  field="subtitle"
                  value={hero.subtitle}
                  as="p"
                  className="headline"
                />
              )}
              <div
                className="studio-portrait"
                style={{ maxWidth: `${hero.style.imageWidth}%` }}
              >
                <Media {...editing} section={hero} />
              </div>
            </div>
            <div className="hero-context">
              <Prose
                {...editing}
                expanded={Boolean(hero.elementStyles)}
                sectionId={hero.id}
                field="body"
                value={distinctIntroduction(
                  hero.title,
                  distinctIntroduction(hero.subtitle, hero.body),
                )}
              />
              {hasContact && footer?.visible && contact}
              <Action section={hero} editable={editable} />
            </div>
            {theme.showSectionLinks !== false && nav}
            {hero.items.length > 0 && (
              <div className="records">
                <Records {...editing} section={hero} />
              </div>
            )}
          </header>
        )}
        <div
          id="portfolio-content"
          className="portfolio-sections"
          tabIndex={-1}
        >
          {sections.map(renderSection)}
        </div>
      </main>
      {footer && (
        <footer
          id={anchor(footer.id)}
          className={`portfolio-footer${selectedSection(footer)}`}
          data-section-id={footer.id}
          data-field="section"
          style={sectionStyle(footer)}
          onClick={() => onSelect?.(pick(footer.id, "section"))}
        >
          <div>
            <TextField
              {...editing}
              sectionId={footer.id}
              field="title"
              value={footer.title}
              as="p"
              className="studio-footer-title"
            />
            {footer.subtitle && (
              <TextField
                {...editing}
                sectionId={footer.id}
                field="subtitle"
                value={footer.subtitle}
                as="p"
              />
            )}
            {footer.body && (
              <Prose
                {...editing}
                expanded={Boolean(footer.elementStyles)}
                sectionId={footer.id}
                field="body"
                value={footer.body}
              />
            )}
            <Media {...editing} section={footer} />
            <Records {...editing} section={footer} />
            <Action section={footer} editable={editable} />
          </div>
          {hasContact && contact}
        </footer>
      )}
    </div>
  );
}

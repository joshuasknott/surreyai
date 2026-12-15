import type { FocusEvent } from "react";
import type { SelectedElement } from "../../shared/portfolio";
import type { PortfolioRendererProps } from "./PortfolioRenderer";
const selection = (
  sectionId: string,
  field: SelectedElement["field"],
  itemId?: string,
  itemField?: SelectedElement["itemField"],
): SelectedElement => ({ sectionId, field, itemId, itemField });
function editableText(element: HTMLElement): string {
  const walk = (node: Node): string => {
    let result = "";
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === 3) result += child.textContent || "";
      else if (child.nodeName === "BR") result += "\n";
      else {
        const block = /^(DIV|P)$/.test(child.nodeName);
        if (block && result && !result.endsWith("\n")) result += "\n";
        result += walk(child);
        if (block && !result.endsWith("\n")) result += "\n";
      }
    }
    return result;
  };
  return walk(element).replace(/\n+$/, "");
}
export function TextField({
  sectionId,
  field,
  value,
  className = "",
  editable,
  selected,
  onSelect,
  onEdit,
  itemId,
  itemField,
  as = "span",
}: {
  sectionId: string;
  field: SelectedElement["field"];
  value: string;
  className?: string;
  editable: boolean;
  selected?: SelectedElement | null;
  onSelect?: PortfolioRendererProps["onSelect"];
  onEdit?: PortfolioRendererProps["onEdit"];
  itemId?: string;
  itemField?: SelectedElement["itemField"];
  as?: "span" | "p" | "h1" | "h2" | "h3" | "div";
}) {
  const picked = selection(sectionId, field, itemId, itemField);
  const active =
    selected?.sectionId === sectionId &&
    selected.field === field &&
    selected.itemId === itemId &&
    selected.itemField === itemField;
  const Component = as;
  const blur = (event: FocusEvent<HTMLElement>) => {
    const raw = editableText(event.currentTarget);
    const next = raw.trim() ? raw : "";
    if (next !== value) onEdit?.(picked, next);
  };
  if (!value.trim()) return null;
  return (
    <Component
      className={"pf-editable " + className + (active ? " is-selected" : "")}
      data-section-id={sectionId}
      data-field={field}
      data-item-id={itemId}
      data-item-field={itemField}
      contentEditable={editable}
      suppressContentEditableWarning
      onPaste={
        editable
          ? (event) => {
              event.preventDefault();
              event.currentTarget.textContent =
                event.clipboardData.getData("text/plain");
            }
          : undefined
      }
      onClick={(event) => {
        event.stopPropagation();
        onSelect?.(picked);
      }}
      onFocus={editable ? () => onSelect?.(picked) : undefined}
      onBlur={editable ? blur : undefined}
      tabIndex={editable ? 0 : undefined}
    >
      {value}
    </Component>
  );
}

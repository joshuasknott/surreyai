import type { ElementPlacement, SelectedElement } from "../../shared/portfolio";
import { fontNames } from "../../shared/portfolio";
import type { CanvasDevice } from "../../shared/canvas";

export function ElementInspector({
  selection,
  placement,
  device,
  onChange,
  onReset,
  onRemove,
}: {
  selection: SelectedElement;
  placement: ElementPlacement;
  device: CanvasDevice;
  onChange: (value: ElementPlacement) => void;
  onReset: () => void;
  onRemove: () => void;
}) {
  const image = selection.field === "image" || selection.itemField === "image";
  const text =
    selection.field !== "section" &&
    !image &&
    !(selection.itemId && !selection.itemField);
  return (
    <fieldset className="canvas-element-inspector">
      <legend>Selected {image ? "image" : text ? "text" : "group"}</legend>
      <p className="panel-help">
        {device === "mobile"
          ? "Mobile layout. Desktop stays unchanged."
          : "Desktop layout. Mobile follows the content unless you customise it."}
      </p>
      <div className="canvas-property-grid">
        {(
          [
            ["x", "Move horizontally", -2000, 2000],
            ["y", "Move vertically", -10000, 10000],
            ["width", "Element width", 24, 2000],
            ["height", "Element height", 20, 4000],
          ] as const
        ).map(([key, label, min, max]) => (
          <label key={key}>
            {label}
            <input
              aria-label={label}
              type="number"
              min={min}
              max={max}
              step="1"
              placeholder="Auto"
              value={placement[key] ?? ""}
              onChange={(event) =>
                onChange({
                  [key]:
                    event.target.value === ""
                      ? undefined
                      : Math.max(
                          min,
                          Math.min(max, Number(event.target.value)),
                        ),
                })
              }
            />
          </label>
        ))}
      </div>
      {text && (
        <>
          <label>
            Text size
            <input
              aria-label="Element text size"
              type="number"
              min={12}
              max={240}
              placeholder="From design"
              value={placement.fontSize ?? ""}
              onChange={(event) =>
                onChange({
                  fontSize:
                    event.target.value === ""
                      ? undefined
                      : Math.max(12, Math.min(240, Number(event.target.value))),
                })
              }
            />
          </label>
          <label>
            Typeface
            <select
              aria-label="Element typeface"
              value={placement.fontFamily || ""}
              onChange={(event) =>
                onChange({
                  fontFamily:
                    (event.target.value as ElementPlacement["fontFamily"]) ||
                    undefined,
                })
              }
            >
              <option value="">From design</option>
              {fontNames.map((font) => (
                <option key={font} value={font}>
                  {font.replaceAll("-", " ")}
                </option>
              ))}
            </select>
          </label>
          <label>
            Weight
            <select
              aria-label="Element text weight"
              value={placement.fontWeight || ""}
              onChange={(event) =>
                onChange({
                  fontWeight: event.target.value
                    ? Number(event.target.value)
                    : undefined,
                })
              }
            >
              <option value="">From design</option>
              {[300, 400, 500, 600, 700, 800].map((weight) => (
                <option key={weight}>{weight}</option>
              ))}
            </select>
          </label>
          <label>
            Alignment
            <select
              aria-label="Element alignment"
              value={placement.align || ""}
              onChange={(event) =>
                onChange({
                  align:
                    (event.target.value as ElementPlacement["align"]) ||
                    undefined,
                })
              }
            >
              <option value="">From design</option>
              {["left", "center", "right"].map((align) => (
                <option key={align}>{align}</option>
              ))}
            </select>
          </label>
          <label>
            Letter case
            <select
              aria-label="Element letter case"
              value={placement.textTransform || ""}
              onChange={(event) =>
                onChange({
                  textTransform:
                    (event.target.value as ElementPlacement["textTransform"]) ||
                    undefined,
                })
              }
            >
              <option value="">From design</option>
              <option value="none">As typed</option>
              <option value="uppercase">Uppercase</option>
              <option value="lowercase">Lowercase</option>
            </select>
          </label>
          <div className="canvas-property-grid">
            <label>
              Line spacing
              <input
                aria-label="Element line spacing"
                type="number"
                min="0.8"
                max="3"
                step="0.1"
                placeholder="Auto"
                value={placement.lineHeight ?? ""}
                onChange={(event) =>
                  onChange({
                    lineHeight: event.target.value
                      ? Math.max(0.8, Math.min(3, Number(event.target.value)))
                      : undefined,
                  })
                }
              />
            </label>
            <label>
              Letter spacing
              <input
                aria-label="Element letter spacing"
                type="number"
                min="-10"
                max="30"
                step="0.5"
                placeholder="Auto"
                value={placement.letterSpacing ?? ""}
                onChange={(event) =>
                  onChange({
                    letterSpacing: event.target.value
                      ? Math.max(-10, Math.min(30, Number(event.target.value)))
                      : undefined,
                  })
                }
              />
            </label>
          </div>
          <div className="canvas-property-grid">
            <label>
              Text colour
              <input
                aria-label="Element text colour"
                type="color"
                value={placement.color || "#202220"}
                onInput={(event) =>
                  onChange({ color: event.currentTarget.value })
                }
              />
            </label>
            <label>
              Hex colour
              <input
                key={placement.color || "default"}
                aria-label="Element hex colour"
                type="text"
                defaultValue={placement.color || ""}
                placeholder="From design"
                maxLength={7}
                onBlur={(event) => {
                  const value = event.target.value.trim();
                  if (!value) onChange({ color: undefined });
                  else if (/^#[0-9a-f]{6}$/i.test(value))
                    onChange({ color: value });
                  else event.target.value = placement.color || "";
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur();
                }}
              />
            </label>
          </div>
        </>
      )}
      <div className="button-pair">
        <button
          type="button"
          className="button secondary small"
          onClick={() =>
            onChange({ layer: Math.min(100, (placement.layer || 0) + 1) })
          }
        >
          Bring forward
        </button>
        <button
          type="button"
          className="button secondary small"
          onClick={() =>
            onChange({ layer: Math.max(0, (placement.layer || 0) - 1) })
          }
        >
          Send backward
        </button>
      </div>
      <div className="button-pair">
        <button type="button" className="text-button" onClick={onReset}>
          Reset element
        </button>
        <button type="button" className="text-button danger" onClick={onRemove}>
          Remove element
        </button>
      </div>
    </fieldset>
  );
}

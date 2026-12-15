import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import type {
  ElementPlacement,
  PortfolioDocument,
  SelectedElement,
} from "../../shared/portfolio";
import {
  elementPlacement,
  elementSelector,
  placementDeclarations,
  placementAtWidth,
  type CanvasDevice,
} from "../../shared/canvas";

type Bounds = { left: number; top: number; width: number; height: number };
type Gesture = {
  element: HTMLElement;
  originalStyle: string;
  startX: number;
  startY: number;
  bounds: Bounds;
  initial: ElementPlacement;
  next: ElementPlacement;
  startScrollY: number;
  mode: "move" | "width" | "scale" | "height";
  fontSize: number;
};
export interface CanvasSelectionProps {
  host: Document;
  document: PortfolioDocument;
  selected: SelectedElement | null;
  width: number;
  onPlacement: (
    target: SelectedElement,
    placement: ElementPlacement | null,
    device: CanvasDevice,
  ) => void;
  onRemove: (target: SelectedElement) => void;
  onUndo?: () => void;
  onRedo?: () => void;
  onClear?: () => void;
}
const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));
export function CanvasSelection({
  host,
  document,
  selected,
  width,
  onPlacement,
  onRemove,
  onUndo,
  onRedo,
  onClear,
}: CanvasSelectionProps) {
  const [bounds, setBounds] = useState<Bounds | null>(null);
  const [moving, setMoving] = useState(false);
  const [guide, setGuide] = useState<number | null>(null);
  const gesture = useRef<Gesture | null>(null);
  const device: CanvasDevice = width <= 760 ? "mobile" : "desktop";
  const measure = useCallback(() => {
    const element = selected
      ? host.querySelector<HTMLElement>(elementSelector(selected))
      : null;
    const rect = element?.getBoundingClientRect();
    const next =
      rect && rect.width && rect.height
        ? {
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
          }
        : null;
    setBounds((previous) =>
      JSON.stringify(previous) === JSON.stringify(next) ? previous : next,
    );
  }, [host, selected]);
  useLayoutEffect(() => {
    if (!selected) return;
    const element = host.querySelector<HTMLElement>(elementSelector(selected));
    if (!element) return;
    const reveal = () => {
      const rect = element.getBoundingClientRect();
      const viewportHeight = host.defaultView?.innerHeight || 900;
      if (rect.top < 0 || rect.bottom > viewportHeight)
        element.scrollIntoView({
          block: rect.height > viewportHeight - 100 ? "start" : "center",
          inline: "nearest",
        });
    };
    reveal();
    element.addEventListener("load", reveal);
    return () => element.removeEventListener("load", reveal);
  }, [host, selected]);
  useLayoutEffect(() => {
    const win = host.defaultView;
    if (!win) return;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host.body);
    const selectedNode = selected
      ? host.querySelector(elementSelector(selected))
      : null;
    if (selectedNode) observer.observe(selectedNode);
    win.addEventListener("scroll", measure, true);
    win.addEventListener("resize", measure);
    const frame = win.requestAnimationFrame(measure);
    return () => {
      observer.disconnect();
      win.cancelAnimationFrame(frame);
      win.removeEventListener("scroll", measure, true);
      win.removeEventListener("resize", measure);
    };
  }, [host, document, measure, selected, width]);
  const cancel = useCallback(() => {
    if (gesture.current) {
      gesture.current.element.style.cssText = gesture.current.originalStyle;
      gesture.current = null;
      setMoving(false);
      setGuide(null);
      measure();
    }
  }, [measure]);
  useLayoutEffect(() => {
    const keyboard = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      const typing =
        target.isContentEditable || target.matches("input,textarea,select");
      if (event.key === "Escape") {
        event.preventDefault();
        if (gesture.current) cancel();
        else {
          target.blur();
          onClear?.();
        }
        return;
      }
      if (typing) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) onRedo?.();
        else onUndo?.();
      }
      if (selected && ["Delete", "Backspace"].includes(event.key)) {
        event.preventDefault();
        onRemove(selected);
      }
    };
    host.addEventListener("keydown", keyboard);
    return () => host.removeEventListener("keydown", keyboard);
  }, [host, selected, cancel, onRemove, onUndo, onRedo, onClear]);
  useLayoutEffect(
    () => () => {
      if (gesture.current)
        gesture.current.element.style.cssText = gesture.current.originalStyle;
    },
    [],
  );
  if (!selected || !bounds) return null;
  const target = selected;
  const placement = placementAtWidth(
    elementPlacement(document, target, device),
    width,
  );
  const start = (
    event: PointerEvent<HTMLButtonElement>,
    mode: Gesture["mode"],
  ) => {
    if (event.button !== 0) return;
    const element = host.querySelector<HTMLElement>(elementSelector(target));
    if (!element) return;
    event.preventDefault();
    event.stopPropagation();
    // Finish any active text edit before starting a separate, undoable gesture.
    const active = host.activeElement as HTMLElement | null;
    if (active?.isContentEditable) active.blur();
    const rect = element.getBoundingClientRect();
    const initial = { ...placement, viewport: width };
    gesture.current = {
      element,
      originalStyle: element.style.cssText,
      startX: event.clientX,
      startY: event.clientY,
      startScrollY: host.defaultView!.scrollY,
      bounds: {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
      },
      initial,
      next: initial,
      mode,
      fontSize: Number.parseFloat(
        host.defaultView!.getComputedStyle(element).fontSize,
      ),
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setMoving(true);
  };
  const move = (event: PointerEvent<HTMLButtonElement>) => {
    const active = gesture.current;
    if (!active) return;
    event.preventDefault();
    const win = host.defaultView!;
    if (active.mode === "move") {
      if (event.clientY > win.innerHeight - 45) win.scrollBy(0, 18);
      else if (event.clientY < 45) win.scrollBy(0, -18);
    }
    // A resize can shorten the page and clamp scrollY. That automatic scroll
    // must not feed back into the gesture and collapse the image further.
    let dx = event.clientX - active.startX,
      dy =
        event.clientY -
        active.startY +
        (active.mode === "move" ? win.scrollY - active.startScrollY : 0);
    const next = { ...active.initial };
    if (active.mode === "move") {
      if (event.shiftKey) {
        if (Math.abs(dx) > Math.abs(dy)) dy = 0;
        else dx = 0;
      }
      let x = active.bounds.left + dx;
      const middle = (width - active.bounds.width) / 2;
      const snaps = [16, middle, width - active.bounds.width - 16];
      const snap = !event.altKey
        ? snaps.find((point) => Math.abs(x - point) < 7)
        : undefined;
      if (snap !== undefined) {
        x = snap;
        setGuide(snap === middle ? width / 2 : snap);
      } else setGuide(null);
      x = clamp(x, 8, Math.max(8, width - active.bounds.width - 8));
      next.x = Math.round((active.initial.x || 0) + (x - active.bounds.left));
      next.y = Math.round(
        clamp(
          (active.initial.y || 0) + dy,
          (active.initial.y || 0) - active.bounds.top - active.startScrollY + 8,
          10000,
        ),
      );
      next.layer = active.initial.layer ?? 1;
    } else {
      if (active.mode !== "height")
        next.width = Math.round(
          clamp(
            active.bounds.width + dx,
            24,
            Math.max(24, width - active.bounds.left - 16),
          ),
        );
      if (active.mode === "height")
        next.height = Math.round(clamp(active.bounds.height + dy, 20, 4000));
      if (active.mode === "scale") {
        const requestedRatio =
          Math.abs(dx) >= Math.abs(dy)
            ? (active.bounds.width + dx) / active.bounds.width
            : (active.bounds.height + dy) / active.bounds.height;
        next.width = Math.round(
          clamp(
            active.bounds.width * Math.max(0.2, requestedRatio),
            24,
            Math.max(24, width - active.bounds.left - 16),
          ),
        );
        const ratio = (next.width || active.bounds.width) / active.bounds.width;
        if (active.element.tagName === "IMG")
          next.height = Math.round(
            clamp(active.bounds.height * ratio, 20, 4000),
          );
        else
          next.fontSize = Math.round(clamp(active.fontSize * ratio, 12, 240));
      }
    }
    active.next = next;
    active.element.style.cssText =
      active.originalStyle +
      ";" +
      placementDeclarations(next, device === "mobile");
    if (active.element.tagName === "IMG" && next.height) {
      active.element.style.setProperty(
        "height",
        `${next.height}px`,
        "important",
      );
      active.element.style.setProperty("max-height", "none", "important");
      active.element.style.setProperty("object-fit", "contain", "important");
    }
    measure();
  };
  const finish = (event: PointerEvent<HTMLButtonElement>) => {
    const active = gesture.current;
    if (!active) return;
    gesture.current = null;
    active.element.style.cssText = active.originalStyle;
    setMoving(false);
    setGuide(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    if (JSON.stringify(active.initial) !== JSON.stringify(active.next))
      onPlacement(target, active.next, device);
    measure();
  };
  const nudge = (event: React.KeyboardEvent, mode: "move" | "resize") => {
    if (
      !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)
    )
      return;
    event.preventDefault();
    event.stopPropagation();
    const amount = event.shiftKey ? 10 : 1;
    const horizontal = event.key === "ArrowLeft" || event.key === "ArrowRight";
    const delta =
      (event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1) * amount;
    const next = { ...placement, viewport: width };
    if (mode === "move") {
      if (horizontal)
        next.x = clamp(
          (next.x || 0) + delta,
          (next.x || 0) - bounds.left + 8,
          (next.x || 0) + width - bounds.left - bounds.width - 8,
        );
      else next.y = clamp((next.y || 0) + delta, -10000, 10000);
    } else if (horizontal)
      next.width = clamp((next.width || bounds.width) + delta, 24, width - 16);
    else next.height = clamp((next.height || bounds.height) + delta, 20, 4000);
    onPlacement(target, next, device);
  };
  const gestures = {
    onPointerMove: move,
    onPointerUp: finish,
    onPointerCancel: cancel,
    onLostPointerCapture: () => {
      if (gesture.current) cancel();
    },
  };
  return (
    <div className="canvas-selection-ui" data-canvas-controls="true">
      {guide !== null && (
        <div className="canvas-align-guide" style={{ left: guide }} />
      )}
      <div
        className={`canvas-element-outline ${moving ? "is-moving" : ""}`}
        style={{
          left: bounds.left,
          top: bounds.top,
          width: bounds.width,
          height: bounds.height,
        }}
      >
        <div
          className="canvas-element-tools"
          style={{
            top: bounds.top < 48 ? 0 : -44,
            left: Math.max(
              0,
              Math.min(bounds.width - 176, width - bounds.left - 176),
            ),
          }}
          role="toolbar"
          aria-label="Selected element controls"
        >
          <button
            type="button"
            className="canvas-move-handle"
            aria-label="Move selected element"
            title="Drag to move. Arrow keys nudge; Shift moves 10px."
            onPointerDown={(event) => start(event, "move")}
            onKeyDown={(event) => nudge(event, "move")}
            {...gestures}
          >
            ✥
          </button>
          <button
            type="button"
            aria-label="Reset element layout"
            title="Reset this element’s layout"
            onClick={() => onPlacement(target, null, device)}
          >
            ↺
          </button>
          <button
            type="button"
            aria-label="Remove selected element"
            title="Remove element · Delete"
            onClick={() => onRemove(target)}
          >
            ×
          </button>
          <span aria-hidden="true">
            {Math.round(bounds.width)} × {Math.round(bounds.height)}
          </span>
        </div>
        <button
          type="button"
          className="canvas-resize-handle east"
          aria-label="Resize element width"
          title="Drag to wrap text or resize an image"
          onPointerDown={(event) => start(event, "width")}
          onKeyDown={(event) => nudge(event, "resize")}
          {...gestures}
        />
        <button
          type="button"
          className="canvas-resize-handle south"
          aria-label="Resize element height"
          onPointerDown={(event) => start(event, "height")}
          onKeyDown={(event) => nudge(event, "resize")}
          {...gestures}
        />
        <button
          type="button"
          className="canvas-resize-handle southeast"
          aria-label="Scale selected element"
          title="Drag to scale text or image"
          onPointerDown={(event) => start(event, "scale")}
          onKeyDown={(event) => nudge(event, "resize")}
          {...gestures}
        />
      </div>
      <div className="canvas-gesture-help" aria-live="polite">
        {moving
          ? "Release to place · Shift locks direction · Esc cancels"
          : "Drag the move handle · Resize from the edges · Delete removes"}
      </div>
    </div>
  );
}

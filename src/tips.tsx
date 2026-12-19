import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const help: Record<string, string> = {
  Templates: "Replace the current page with an editable design.",
  Elements: "Browse shapes, lines, icons and tables.",
  Text: "Add a text box or choose a font.",
  Images: "Upload an image or reuse one from this page.",
  Tables: "Paste a spreadsheet or build a table cell by cell.",
  Frames: "Add a photo in a shape or build a collage from a grid.",
  Brand: "Save colours, typography and logos with this project.",
  "Bulk create": "Make a page for each row of a spreadsheet.",
  "Layout guides": "Set up a grid, margins and gutters on this page.",
  "Toggle rulers and guides":
    "Drag out a guide from a ruler. Press Shift + R to hide or show rulers.",
  "Copy style":
    "Pick up this layer’s formatting, then click a layer to apply it.",
  Draw: "Draw with a brush, erase ink or lasso layers.",
  Charts: "Choose a chart and paste your data.",
  Layers: "Reorder, hide, lock or delete objects.",
  Watermark: "Place text or a logo on one page or across your design.",
  Resize: "Change the page size and preview how your design will fit.",
  Download: "Export a PNG, JPG, SVG or PDF.",
  "Text effects":
    "Add a shadow, outline, glow or highlight without flattening the text.",
  "Edit frame": "Replace a photo, change the mask or adjust the crop.",
  "Edit table": "Edit data, row colours and column count.",
  "Copy image": "Copy the current page as a PNG.",
  "Snap to guides":
    "Align edges and centres. Hold Shift while dragging to reverse this setting.",
  Freehand:
    "Hold Shift to preview a line. Release to recover your freehand stroke.",
  Line: "Draw straight lines. Hold Shift to turn snapping off.",
  Free: "Keep the line at any angle.",
  "15°": "Snap lines in 15° steps.",
  "45°": "Snap horizontally, vertically or diagonally.",
  Pen: "Draw smooth strokes with pressure-sensitive ink.",
  Marker: "Draw bold strokes with flat ends.",
  Pencil: "Sketch with lighter, variable-width strokes.",
  Calligraphy: "Draw flowing strokes with tapered ends.",
  Highlighter: "Add translucent strokes over your design.",
  Eraser: "Erase entire strokes or remove part of a line.",
  Single: "Position one watermark using the nine placement points.",
  Repeat: "Tile the watermark across the page.",
  Fit: "Show the entire design with space around it if needed.",
  Fill: "Fill the page, cropping any overflow.",
  "Canvas only": "Keep layers at their current size.",
  PNG: "Full-quality image with optional transparency.",
  JPG: "Compressed image with an opaque background.",
  SVG: "Scalable shapes and text with embedded images.",
  PDF: "Print a page or combine visible pages in one document.",
  "Opacity and effects": "Adjust transparency or add a shadow.",
  Position: "Align, reorder, flip or rotate this layer.",
  Properties: "Edit exact dimensions, position and angle.",
  "Actual size": "Zoom to 100%.",
};

function Bubble({ anchor, label }: { anchor: HTMLElement; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [, name, shortcut] = label.match(/^(.*?) \(([⇧⌘]*[A-Z])\)$/) ?? [
    null,
    label,
  ];
  const detail =
    anchor.dataset.tip ||
    (Object.hasOwn(help, label) ? help[label] : undefined);
  useLayoutEffect(() => {
    const tip = ref.current!;
    const box = anchor.getBoundingClientRect();
    const { width, height } = tip.getBoundingClientRect();
    const centre = box.left + box.width / 2;
    const left = Math.max(
      8,
      Math.min(centre - width / 2, innerWidth - width - 8),
    );
    const above = box.top >= height + 14;
    tip.dataset.side = above ? "top" : "bottom";
    tip.style.left = left + "px";
    tip.style.top = (above ? box.top - height - 9 : box.bottom + 9) + "px";
    tip.style.setProperty(
      "--arrow",
      Math.max(14, Math.min(width - 14, centre - left)) + "px",
    );
    const prior = anchor.getAttribute("aria-describedby");
    anchor.setAttribute(
      "aria-describedby",
      [prior, tip.id].filter(Boolean).join(" "),
    );
    return () => {
      if (prior) anchor.setAttribute("aria-describedby", prior);
      else anchor.removeAttribute("aria-describedby");
    };
  }, [anchor, label]);
  return createPortal(
    <div className="tip" role="tooltip" id="studio-tip" ref={ref}>
      <div className="row">
        {name}
        {shortcut && <kbd>{shortcut}</kbd>}
      </div>
      {detail && detail !== label && <span>{detail}</span>}
    </div>,
    anchor.closest("dialog") || document.getElementById("app")!,
  );
}

// One listener set handles dynamically mounted controls, including popups.
export function Tooltips() {
  const [tip, show] = useState<{ anchor: HTMLElement; label: string }>();
  useEffect(() => {
    let timer = 0;
    let current: HTMLElement | null = null;
    let title = "";
    function hide() {
      if (!current) return;
      clearTimeout(timer);
      if (title && !current.title) current.title = title;
      title = "";
      current = null;
      show(undefined);
    }
    function enter(event: PointerEvent | FocusEvent) {
      if (!(event.target instanceof Element)) return;
      const focus = event.type === "focusin";
      if (focus && !event.target.matches(":focus-visible")) return;
      if (
        "pointerType" in event &&
        (event.pointerType === "touch" || event.buttons)
      )
        return;
      const anchor = event.target.closest<HTMLElement>(
        "button, [data-tip], label[title], input[aria-label], [title]",
      );
      if (!anchor || current === anchor) return;
      hide();
      const label =
        anchor.getAttribute("aria-label") ||
        anchor.title ||
        anchor.innerText.trim().replace(/\n+/g, " · ");
      if (
        !label ||
        anchor.matches(".pagePreview, .fontlist button, .layer .grow")
      )
        return;
      current = anchor;
      // Preserve the native title as a fallback without showing two tips.
      title = anchor.title;
      if (title) anchor.title = "";
      timer = window.setTimeout(
        () => {
          if (
            anchor.isConnected &&
            anchor.matches(focus ? ":focus-visible" : ":hover")
          )
            show({ anchor, label });
          else hide();
        },
        focus ? 200 : 520,
      );
    }
    function leave(event: PointerEvent | FocusEvent) {
      if (
        event.relatedTarget instanceof Node &&
        current?.contains(event.relatedTarget)
      )
        return;
      hide();
    }
    const controller = new AbortController();
    const options = { capture: true, signal: controller.signal };
    document.addEventListener("pointerover", enter, options);
    document.addEventListener("pointerout", leave, options);
    document.addEventListener("focusin", enter, options);
    document.addEventListener("focusout", leave, options);
    for (const name of [
      "keydown",
      "pointerdown",
      "pointercancel",
      "scroll",
      "resize",
      "blur",
    ])
      window.addEventListener(name, hide, options);
    return () => {
      controller.abort();
      hide();
    };
  }, []);
  return tip && tip.anchor.isConnected ? <Bubble {...tip} /> : null;
}

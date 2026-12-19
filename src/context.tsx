import { isComponent } from "./editor";
import { useLayoutEffect, useRef } from "react";
import { Group, ActiveSelection, Point } from "fabric";
import {
  ArrowDownToLine,
  ArrowUpToLine,
  ClipboardPaste,
  Command,
  Copy,
  CopyPlus,
  Files,
  Group as GroupIcon,
  Image,
  Layers,
  Lock,
  LockOpen,
  MousePointer2,
  PaintRoller,
  Palette,
  Ruler,
  Scissors,
  Trash2,
  Type,
  type LucideIcon,
} from "lucide-react";
import type { Editor, Layer } from "./editor";

export type MenuLocation = {
  x: number;
  y: number;
  point?: Point;
  behind?: Layer;
};
export function contextualSelection(
  ed: Editor,
  event: MouseEvent,
): MenuLocation {
  const location: MenuLocation = { x: event.clientX, y: event.clientY };
  const inside = event.target === ed.c.upperCanvasEl;
  if (ed.page.locked) return location;
  if (inside) {
    location.point = ed.c.getScenePoint(event);
    const point = location.point;
    const layers = ed.items.filter(
      (o) => o.visible && o.selectable && o.evented,
    );
    const hit = ed.c.searchPossibleTargets(layers, point).target;
    if (hit) {
      const selected = ed.c.getActiveObjects();
      const current = selected.find(
        (o) =>
          layers.includes(o) && ed.c.searchPossibleTargets([o], point).target,
      );
      if (!current) ed.select([hit]);
      const index = layers.indexOf(current ?? hit);
      // Cycle through the stack of objects under this exact pixel.
      const others = layers.slice(index + 1).concat(layers.slice(0, index));
      location.behind = ed.c.searchPossibleTargets(others, point).target;
      return location;
    }
  }
  ed.select([]);
  return location;
}
export function ContextMenu({
  ed,
  location,
  close,
  go,
  modal,
}: {
  ed: Editor;
  location: MenuLocation;
  close: () => void;
  go: (s: string) => void;
  modal: (s: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.style.left =
      Math.max(8, Math.min(location.x, innerWidth - el.offsetWidth - 8)) + "px";
    el.style.top =
      Math.max(8, Math.min(location.y, innerHeight - el.offsetHeight - 8)) +
      "px";
    const buttons = Array.from(
      el.querySelectorAll<HTMLButtonElement>("button:enabled"),
    );
    buttons[0]?.focus({ preventScroll: true });
    const outside = (e: Event) => {
      if (!el.contains(e.target as Node)) close();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Tab") {
        e.preventDefault();
        close();
        return;
      }
      const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const idx = (
        {
          ArrowDown: i + 1,
          ArrowUp: i - 1,
          Home: 0,
          End: buttons.length - 1,
        } as Record<string, number>
      )[e.key];
      if (typeof idx === "number") {
        e.preventDefault();
        buttons[(idx + buttons.length) % buttons.length]?.focus();
      }
    };
    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("scroll", outside, true);
    window.addEventListener("resize", close);
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("scroll", outside, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("keydown", key, true);
    };
  }, [location]);
  const a = ed.active,
    multi = a instanceof ActiveSelection;
  function item(
    I: LucideIcon,
    label: string,
    run: () => unknown,
    shortcut = "",
    disabled = false,
  ) {
    return (
      <button
        role="menuitem"
        type="button"
        disabled={disabled}
        className={label === "Delete" ? "danger" : ""}
        onClick={() => {
          close();
          run();
        }}
      >
        <I size={16} />
        {label}
        {shortcut && <kbd aria-hidden="true">{shortcut}</kbd>}
      </button>
    );
  }
  return (
    <div
      ref={ref}
      role="menu"
      aria-label="Canvas actions"
      className="popup canvasMenu"
      onContextMenu={(e) => e.preventDefault()}
    >
      {ed.page.locked ? (
        item(LockOpen, "Unlock page", () =>
          ed.run(() => ed.changePage("lock", ed.index)),
        )
      ) : (
        <>
          {a && (
            <>
              {item(
                Scissors,
                "Cut",
                () => {
                  ed.copy();
                  ed.remove();
                },
                "⌘X",
              )}
              {item(
                Copy,
                "Copy",
                () => {
                  ed.copy();
                  ed.tick();
                },
                "⌘C",
              )}
            </>
          )}
          {item(
            ClipboardPaste,
            location.point ? "Paste here" : "Paste",
            () => ed.run(() => ed.paste(false, location.point)),
            "",
            !ed.clipboard,
          )}
          {a ? (
            <>
              {item(
                CopyPlus,
                "Duplicate",
                () => ed.run(() => ed.duplicate()),
                "⌘D",
              )}
              {item(Image, "Copy as PNG", () => ed.copyImage(true))}
              <hr />
              {item(
                PaintRoller,
                "Copy style",
                () => ed.copyStyle(),
                "⌥⌘C",
                multi,
              )}
              {item(
                Palette,
                "Paste style",
                () => ed.run(() => ed.pasteStyle()),
                "⌥⌘V",
                !ed.styleClipboard,
              )}
              <hr />
              {!isComponent(a) &&
                a instanceof Group &&
                item(
                  GroupIcon,
                  multi ? "Group" : "Ungroup",
                  () => ed.group(),
                  multi ? "⌘G" : "⇧⌘G",
                )}
              {item(ArrowUpToLine, "Bring to front", () => ed.reorder(2), "⌘]")}
              {item(
                ArrowDownToLine,
                "Send to back",
                () => ed.reorder(-2),
                "⌘[",
              )}
              {location.behind &&
                item(MousePointer2, "Select behind", () =>
                  ed.select([location.behind!]),
                )}
              {item(Layers, "Show layers", () => go("Layers"))}
              <hr />
              {!multi && item(Lock, "Lock", () => ed.lock())}
              {item(Trash2, "Delete", () => ed.remove(), "⌫")}
            </>
          ) : (
            <>
              {item(
                Type,
                "Add text",
                () =>
                  ed.addText(
                    "Your text",
                    Math.round(Math.min(ed.w, ed.h) * 0.08),
                  ),
                "T",
              )}
              {item(
                MousePointer2,
                "Select all",
                () =>
                  ed.select(ed.items.filter((o) => o.selectable && o.visible)),
                "⌘A",
              )}
              <hr />
              {item(Ruler, "Layout guides", () => modal("Layout guides"))}
              {item(Files, "Bulk create", () => go("Bulk create"))}
              {item(CopyPlus, "Duplicate page", () =>
                ed.run(() => ed.changePage("copy")),
              )}
              {item(Command, "Commands", () => modal("Commands"), "⌘K")}
            </>
          )}
        </>
      )}
    </div>
  );
}

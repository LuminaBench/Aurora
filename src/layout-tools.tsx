import { useState, type PointerEvent } from "react";
import { Check, Lock, Ruler, Trash2 } from "lucide-react";
import { Dialog, Icon } from "./controls";
import type { Editor } from "./editor";
import { gridLines, emptyLayout, rulerStep } from "./guides";

type Axis = "x" | "y";
const axes = ["x", "y"] as const;
const position = (axis: Axis, fraction: number) => ({
  [axis === "x" ? "left" : "top"]: fraction * 100 + "%",
});
function Ticks({ size, zoom }: { size: number; zoom: number }) {
  const step = rulerStep(zoom);
  return (
    <>
      {Array.from({ length: Math.ceil(size / step) }, (_, i) => (
        <span key={i} style={{ left: i * step * zoom, width: step * zoom }}>
          {i * step}
        </span>
      ))}
    </>
  );
}
type Drag = { axis: Axis; index: number; value: number };

export function Rulers({
  ed,
  configure,
}: {
  ed: Editor;
  configure: () => void;
}) {
  const [drag, move] = useState<Drag>();
  const layout = ed.page.layout ?? emptyLayout;
  const frozen = layout.locked || !!ed.page.locked;
  const grid = gridLines(ed.page);
  const size = (axis: Axis) => (axis === "x" ? ed.w : ed.h);
  function value(e: PointerEvent, axis: Axis) {
    const box = ed.c.upperCanvasEl.getBoundingClientRect();
    return Math.round(
      (axis === "x" ? e.clientX - box.left : e.clientY - box.top) / ed.zoom,
    );
  }
  function start(e: PointerEvent, axis: Axis, index = -1) {
    if (frozen || e.button !== 0 || drag) return;
    if (index < 0 && layout[axis].length >= 64)
      return ed.toast("Up to 64 guides per axis");
    e.currentTarget.setPointerCapture(e.pointerId);
    move({ axis, index, value: value(e, axis) });
  }
  function place(axis: Axis, index: number, v: number) {
    if (frozen) return;
    const fraction = v / size(axis),
      next = layout[axis].filter((_, i) => i !== index);
    if (fraction > 0 && fraction < 1 && !next.includes(fraction))
      next.push(fraction);
    next.sort((a, b) => a - b);
    if (
      next.length === layout[axis].length &&
      next.every((v, i) => v === layout[axis][i])
    )
      return;
    ed.metadata({ layout: { ...layout, [axis]: next } });
  }
  return (
    <div
      className="layoutOverlay"
      onPointerMove={(e) => {
        if (drag) move({ ...drag, value: value(e, drag.axis) });
      }}
      onPointerUp={(e) => {
        if (drag) place(drag.axis, drag.index, value(e, drag.axis));
        move(undefined);
      }}
      onPointerCancel={() => move(undefined)}
    >
      <Icon
        title="Layout guides"
        icon={frozen ? Lock : Ruler}
        disabled={!!ed.page.locked}
        onClick={configure}
      />
      {axes.map((axis) => {
        const vertical = axis === "x",
          dir = vertical ? "Vertical" : "Horizontal";
        return (
          <div key={axis} className={"axis axis-" + axis}>
            <div
              className="measure"
              data-tip={
                frozen
                  ? "Guides are locked."
                  : "Drag onto the page to add a " +
                    (vertical ? "horizontal" : "vertical") +
                    " guide."
              }
              aria-label={vertical ? "Top ruler" : "Left ruler"}
              style={{ width: size(axis) * ed.zoom }}
              onPointerDown={(e) => start(e, vertical ? "y" : "x")}
            >
              <Ticks size={size(axis)} zoom={ed.zoom} />
            </div>
            {grid[axis].map((v, i) => (
              <div
                className="layoutLine gridLine"
                key={i}
                style={position(axis, v / size(axis))}
              />
            ))}
            {layout[axis].map((fraction, i) => {
              const v = Math.round(fraction * size(axis));
              return (
                <div
                  className="layoutLine"
                  key={"pin" + i}
                  style={position(axis, fraction)}
                >
                  <button
                    className="guidePin"
                    aria-label={dir + " guide at " + v + " px"}
                    disabled={frozen}
                    data-tip="Drag to move. Drag outside the page or press Delete to remove."
                    onPointerDown={(e) => start(e, axis, i)}
                    onKeyDown={(e) => {
                      if (
                        e.key !== "Delete" &&
                        e.key !== "Backspace" &&
                        !e.key.startsWith("Arrow")
                      )
                        return;
                      e.stopPropagation();
                      const delta = e.shiftKey ? 10 : 1;
                      if (e.key === "Delete" || e.key === "Backspace")
                        place(axis, i, 0);
                      else if (e.key.startsWith("Arrow")) {
                        e.preventDefault();
                        place(
                          axis,
                          i,
                          Math.max(
                            1,
                            Math.min(
                              size(axis) - 1,
                              v + (/Right|Down/.test(e.key) ? delta : -delta),
                            ),
                          ),
                        );
                      }
                    }}
                  />
                </div>
              );
            })}
            {drag?.axis === axis && (
              <div
                className="layoutLine dragging"
                style={position(
                  axis,
                  Math.min(1, Math.max(0, drag.value / size(axis))),
                )}
              >
                <b>
                  {drag.value <= 0 || drag.value >= size(axis)
                    ? drag.index === -1
                      ? "Drag onto page"
                      : "Remove"
                    : drag.value + " px"}
                </b>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function GuideSettings({
  ed,
  close,
}: {
  ed: Editor;
  close: () => void;
}) {
  const [settings, set] = useState(ed.page.layout ?? emptyLayout);
  const [show, toggle] = useState(ed.guidesOn || !ed.page.layout);
  const { w, h } = ed.page,
    unit = Math.min(w, h);
  const grid = gridLines({ w, h, layout: settings });
  const scale = Math.min(268 / w, 125 / h);
  const fields = [
    ["columns", "Columns", 1, 24],
    ["rows", "Rows", 1, 24],
    ["margin", "Margin (px)", 0, Math.floor(unit * 0.45)],
    ["gap", "Gutter (px)", 0, Math.floor(unit * 0.5)],
  ] as const;
  const custom = settings.x.length + settings.y.length;
  return (
    <Dialog title="Layout guides" close={close}>
      <div className="layoutPreview">
        <div style={{ width: w * scale, height: h * scale }}>
          {axes.map((axis) => (
            <div key={axis} className={"axis axis-" + axis}>
              {grid[axis].map((v, i) => (
                <div
                  className="layoutLine gridLine"
                  key={i}
                  style={position(axis, v / (axis === "x" ? w : h))}
                />
              ))}
              {settings[axis].map((v, i) => (
                <div
                  className="layoutLine"
                  key={"pin" + i}
                  style={position(axis, v)}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="layoutPresets">
        {(
          [
            ["Clear grid", 1, 1],
            ["Thirds", 3, 3],
            ["Columns", 3, 1],
            ["Editorial", 12, 1],
          ] as const
        ).map(([name, columns, rows]) => (
          <button
            key={name}
            className={
              settings.columns === columns && settings.rows === rows
                ? "chosen"
                : ""
            }
            onClick={() => {
              set({
                ...settings,
                columns,
                rows,
                margin: columns === 12 ? 0.05 : 0,
                gap: columns === 12 ? 0.015 : 0,
              });
              toggle(true);
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="fieldGrid">
        {fields.map(([k, name, min, max]) => {
          const divisor = min === 1 ? 1 : unit;
          return (
            <label key={k}>
              {name}
              <input
                type="number"
                min={min}
                max={max}
                value={Math.round(settings[k] * divisor)}
                onFocus={(e) => e.target.select()}
                onChange={(e) => {
                  set({
                    ...settings,
                    [k]:
                      Math.min(
                        max,
                        Math.max(min, Math.round(+e.target.value)),
                      ) / divisor,
                  });
                  toggle(true);
                }}
              />
            </label>
          );
        })}
      </div>
      <div className="row">
        <label className="row">
          <input
            type="checkbox"
            checked={show}
            onChange={(e) => toggle(e.target.checked)}
          />
          Show rulers
        </label>
        <label className="row">
          <input
            type="checkbox"
            checked={settings.locked}
            onChange={(e) => set({ ...settings, locked: e.target.checked })}
          />
          Lock guides
        </label>
        <span className="grow" />
        <Icon
          icon={Trash2}
          title="Remove manual guides"
          disabled={!custom}
          onClick={() => set({ ...settings, x: [], y: [] })}
        />
      </div>
      <p className="layoutHint" aria-live="polite">
        {grid.valid
          ? "Drag from either ruler to add guides. Guides stay out of downloads."
          : "Reduce the margin, gutter or number of divisions to fit this page."}
      </p>
      <button
        className="primary wide"
        disabled={!grid.valid}
        onClick={() => {
          ed.guidesOn = show;
          if (settings !== (ed.page.layout ?? emptyLayout))
            ed.metadata({ layout: settings });
          close();
        }}
      >
        <Check size={17} />
        Apply guides
      </button>
    </Dialog>
  );
}

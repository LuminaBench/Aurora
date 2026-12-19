import { gridLines } from "./guides";
import { FabricObject, Path, Point } from "fabric";
import type { Editor } from "./editor";

export type Guides = { x?: number; y?: number };
export type Modifiers = { shiftKey: boolean; altKey: boolean };

// Keep the attraction distance constant in screen pixels at every zoom.
export function landmarks(ed: Editor, moving?: FabricObject) {
  const x = [ed.w / 2, 0, ed.w],
    y = [ed.h / 2, 0, ed.h];
  if (ed.guidesOn && ed.page.layout) {
    const grid = gridLines(ed.page);
    x.push(...grid.x, ...ed.page.layout.x.map((v) => v * ed.w));
    y.push(...grid.y, ...ed.page.layout.y.map((v) => v * ed.h));
  }
  for (const o of ed.items) {
    if (o === moving || o.group || !o.visible || !o.selectable || !o.opacity)
      continue;
    // While drawing, join strokes at the actual endpoints, even after a
    // rotation or resize. The outside of a rounded cap is a poor anchor.
    const points = o.ink?.points;
    if (!moving && o instanceof Path && points?.length) {
      const transform = o.calcTransformMatrix();
      for (const [px, py] of [points[0], points[points.length - 1]]) {
        const p = new Point(px, py).subtract(o.pathOffset).transform(transform);
        x.push(p.x);
        y.push(p.y);
      }
      continue;
    }
    const b = o.getBoundingRect();
    x.push(b.left + b.width / 2, b.left, b.left + b.width);
    y.push(b.top + b.height / 2, b.top, b.top + b.height);
  }
  return { x, y };
}

function nearest(
  values: number[],
  positions: number[],
  zoom: number,
  held?: number,
) {
  let best = 5,
    delta = 0,
    guide: number | undefined;
  for (const v of values) {
    for (const p of positions) {
      const distance = Math.abs(v - p) * zoom;
      // A slightly wider release threshold avoids flicker between close guides.
      if (held === v && distance <= 7) return { delta: v - p, guide: v };
      if (distance < best) {
        best = distance;
        delta = v - p;
        guide = v;
      }
    }
  }
  return { delta, guide };
}

export function snapPoint(
  zoom: number,
  targets: ReturnType<typeof landmarks>,
  p: Point,
  start?: Point,
  step = 0,
) {
  const guides: Guides = {};
  if (!start || !step) {
    const x = nearest(targets.x, [p.x], zoom);
    const y = nearest(targets.y, [p.y], zoom);
    return {
      point: new Point(p.x + x.delta, p.y + y.delta),
      guides: { x: x.guide, y: y.guide },
    };
  }
  const unit = (step * Math.PI) / 180;
  const angle =
    Math.round(Math.atan2(p.y - start.y, p.x - start.x) / unit) * unit;
  const dx = Math.cos(angle),
    dy = Math.sin(angle);
  const length = p.distanceFrom(start);
  let adjustment = 0,
    best = 5 / zoom;
  // Snap along the ray. Independent x/y rounding would bend the chosen angle.
  for (const axis of ["x", "y"] as const) {
    const direction = axis === "x" ? dx : dy;
    if (Math.abs(direction) < 1e-6) continue;
    for (const v of targets[axis]) {
      const d = (v - start[axis]) / direction;
      if (d > 0 && Math.abs(d - length) < best) {
        adjustment = d - length;
        best = Math.abs(adjustment);
      }
    }
  }
  const point = start.add(
    new Point(dx, dy).scalarMultiply(length + adjustment),
  );
  for (const axis of ["x", "y"] as const)
    guides[axis] = targets[axis].find((v) => Math.abs(v - point[axis]) < 1e-6);
  return { point, guides };
}

export function dragSnapping(ed: Editor) {
  let drag:
    | {
        target: FabricObject;
        left: number;
        top: number;
        targets: ReturnType<typeof landmarks>;
      }
    | undefined;
  function align(e: Modifiers) {
    if (!drag) return;
    const { target, left, top, targets } = drag;
    // Fabric fires object:moving before refreshing its cached corners.
    // Always start from the actual pointer position, including on modifier changes.
    target.set({ left, top });
    target.setCoords();
    if (e.altKey || e.shiftKey === ed.snapping) {
      ed.guides = {};
    } else {
      const b = target.getBoundingRect();
      const x = nearest(
        targets.x,
        [b.left + b.width / 2, b.left, b.left + b.width],
        ed.zoom,
        ed.guides.x,
      );
      const y = nearest(
        targets.y,
        [b.top + b.height / 2, b.top, b.top + b.height],
        ed.zoom,
        ed.guides.y,
      );
      ed.guides = { x: x.guide, y: y.guide };
      target.set({ left: left + x.delta, top: top + y.delta });
      target.setCoords();
    }
    ed.c.requestRenderAll();
    ed.tick();
  }
  ed.c.on("object:moving", ({ target, e }) => {
    drag = {
      target,
      left: target.left,
      top: target.top,
      targets: drag?.target === target ? drag.targets : landmarks(ed, target),
    };
    align(e);
  });
  ed.c.on("mouse:up", () => {
    drag = undefined;
    ed.guides = {};
  });
  return align;
}

import { Path, PencilBrush, Point, util } from "fabric";
import { getStroke } from "perfect-freehand";
import type { Editor, Layer } from "./editor";

export type Sample = [number, number, number];
export type Ink = {
  points: Sample[];
  size: number;
  kind: string;
  smooth: number;
};
export function outline(
  points: Sample[],
  size: number,
  kind = "Pen",
  smooth = 0.55,
) {
  const pts = getStroke(points, {
    size,
    streamline: smooth,
    smoothing: smooth,
    thinning:
      kind === "Calligraphy"
        ? 0.85
        : kind === "Pencil"
          ? 0.64
          : kind === "Pen"
            ? 0.35
            : 0,
    simulatePressure: points.every((p) => p[2] === 0.5),
    last: true,
    start: {
      cap: kind !== "Marker",
      taper: kind === "Calligraphy" ? size * 2 : 0,
    },
    end: {
      cap: kind !== "Marker",
      taper: kind === "Calligraphy" ? size * 2 : 0,
    },
  });
  if (!pts.length) return "";
  return (
    "M" + pts.map(([x, y]) => x.toFixed(2) + " " + y.toFixed(2)).join("L") + "Z"
  );
}
function stroke(ink: Ink, color: string) {
  const p = new Path(outline(ink.points, ink.size, ink.kind, ink.smooth), {
    fill: color,
    stroke: null,
    strokeWidth: 0,
  });
  p.set({ ink, brushStroke: true, perPixelTargetFind: true, name: ink.kind });
  return p;
}
export class StudioPen extends PencilBrush {
  samples: Sample[] = [];
  constructor(private ed: Editor) {
    super(ed.c);
  }
  collect(p: Point, e: Event) {
    this.samples.push([
      p.x,
      p.y,
      e instanceof PointerEvent && e.pointerType === "pen"
        ? e.pressure || 0.5
        : 0.5,
    ]);
  }
  onMouseDown(p: Point, o: Parameters<PencilBrush["onMouseDown"]>[1]) {
    this.samples = [];
    this.collect(p, o.e);
    super.onMouseDown(p, o);
  }
  onMouseMove(p: Point, o: Parameters<PencilBrush["onMouseMove"]>[1]) {
    if (o.e.shiftKey && this.samples.length) {
      // Fabric previews with _points. The pressure brush finalises from samples.
      // Collapse both to the anchor even when Shift is pressed mid-stroke.
      this.samples.splice(1);
      const [x, y] = this.samples[0];
      this._points = [new Point(x, y), new Point(x, y)];
    }
    this.collect(p, o.e);
    super.onMouseMove(p, o);
  }
  onMouseUp(o: Parameters<PencilBrush["onMouseUp"]>[0]) {
    if (o.e.shiftKey && this.samples.length > 2)
      this.samples.splice(1, this.samples.length - 2);
    return super.onMouseUp(o);
  }
  createPath() {
    const pts = this.samples;
    if (this.ed.straight && pts.length > 2) {
      const [x, y] = pts[0],
        [a, b] = pts.at(-1)!,
        d = Math.hypot(a - x, b - y);
      if (
        d > 10 &&
        pts.every(
          ([m, n]) =>
            Math.abs((m - x) * (b - y) - (n - y) * (a - x)) <
            d * Math.max(this.width, d * 0.035),
        )
      )
        pts.splice(1, pts.length - 2);
    }
    return stroke(
      {
        points: pts,
        kind: this.ed.brush,
        size: this.width,
        smooth: this.ed.smoothing,
      },
      this.color,
    );
  }
}
export function erasePart(ed: Editor, o: Layer, p: Point) {
  if (!(o instanceof Path) || !(o as Layer).ink) return false;
  const ink: Ink = (o as Layer).ink!,
    mat = o.calcTransformMatrix(),
    offset = o.pathOffset;
  const pt = p.transform(util.invertTransform(mat)).add(offset);
  const radius = ed.thickness / (2 * o.getObjectScaling().x) + ink.size / 2;
  const chunks: Sample[][] = [[]];
  let hit = false;
  ink.points.forEach(([x, y, pressure], i) => {
    const [a, b, old] = ink.points[i - 1] ?? ink.points[i];
    const steps = Math.min(
      512,
      Math.max(
        1,
        Math.ceil(Math.hypot(x - a, y - b) / Math.max(radius * 0.65, 1)),
      ),
    );
    for (let k = 1; k <= steps; k++) {
      const f = k / steps,
        px = a + (x - a) * f,
        py = b + (y - b) * f;
      if (Math.hypot(pt.x - px, pt.y - py) < radius) {
        hit = true;
        if (chunks.at(-1)!.length) chunks.push([]);
      } else chunks.at(-1)!.push([px, py, old + (pressure - old) * f]);
    }
  });
  if (!hit) return false;
  const idx = ed.items.indexOf(o);
  ed.c.remove(o);
  for (const points of chunks.filter((c) => c.length)) {
    const path = stroke({ ...ink, points }, String(o.fill));
    const center = path.pathOffset.subtract(offset).transform(mat);
    path.set({
      left: center.x,
      top: center.y,
      scaleX: o.scaleX,
      scaleY: o.scaleY,
      angle: o.angle,
      flipX: o.flipX,
      flipY: o.flipY,
      opacity: o.opacity,
    });
    ed.c.insertAt(idx, path);
  }
  return true;
}
export function lasso(ed: Editor) {
  let pts: Point[] = [];
  const c = ed.c;
  c.on("mouse:down", (e) => {
    if (ed.tool === "Lasso") pts = [e.scenePoint];
  });
  c.on("mouse:move", (e) => {
    if (!pts.length) return;
    pts.push(e.scenePoint);
    const ctx = c.contextTop;
    c.clearContext(ctx);
    ctx.save();
    ctx.transform(...c.viewportTransform);
    ctx.strokeStyle = "#8875ff";
    ctx.lineWidth = 1.5 / ed.zoom;
    ctx.beginPath();
    pts.forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  });
  c.on("mouse:up", () => {
    if (!pts.length) return;
    const selected = ed.items.filter((o) => {
      if (!o.selectable || !o.visible) return false;
      const { x, y } = o.getCenterPoint();
      let inside = false;
      pts.forEach(({ x: a, y: b }, i) => {
        const { x: d, y: f } = pts[(i + 1) % pts.length];
        if (b > y !== f > y && x < ((d - a) * (y - b)) / (f - b) + a)
          inside = !inside;
      });
      return inside;
    });
    c.clearContext(c.contextTop);
    pts = [];
    ed.select(selected);
  });
}

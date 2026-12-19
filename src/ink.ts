import { Path, BaseBrush, Point, util } from "fabric";
import { landmarks, snapPoint, type Guides, type Modifiers } from "./snapping";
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
          : kind === "Pen" && points.some((p) => p[2] !== 0.5)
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
type BrushEvent = Parameters<BaseBrush["onMouseUp"]>[0];

export class StudioPen extends BaseBrush {
  private samples: Sample[] = [];
  private hover?: Point;
  private keys: Modifiers = { shiftKey: false, altKey: false };
  private frame = 0;
  private targets?: ReturnType<typeof landmarks>;
  private revision = -1;
  invalidateTargets() {
    this.targets = undefined;
  }
  private snapTo(p: Point, start?: Point) {
    if (!this.targets || this.revision !== this.ed.revision) {
      this.targets = landmarks(this.ed);
      this.revision = this.ed.revision;
    }
    return snapPoint(
      this.ed.zoom,
      this.ed.snapping ? this.targets : { x: [], y: [] },
      p,
      start,
      this.ed.angleStep,
    );
  }
  constructor(private ed: Editor) {
    super(ed.c);
  }
  private collect(p: Point, e: Event) {
    const last = this.samples.at(-1);
    if (last && last[0] === p.x && last[1] === p.y) return;
    this.samples.push([
      p.x,
      p.y,
      e instanceof PointerEvent && e.pointerType === "pen"
        ? e.pressure || last?.[2] || 0.5
        : 0.5,
    ]);
  }
  private get line() {
    return this.ed.lineMode || this.keys.shiftKey;
  }
  private get snap() {
    return (
      this.line &&
      !this.keys.altKey &&
      !(this.ed.lineMode && this.keys.shiftKey)
    );
  }
  private guide(guides: Guides) {
    if (this.ed.guides.x !== guides.x || this.ed.guides.y !== guides.y) {
      this.ed.guides = guides;
      this.ed.tick();
    }
  }
  private points(): Sample[] {
    const first = this.samples[0],
      last = this.samples.at(-1)!;
    if (this.line) {
      const start = new Point(first[0], first[1]);
      const end = new Point(last[0], last[1]);
      const a = this.snap ? this.snapTo(start).point : start;
      if (this.samples.length === 1) {
        this.guide({});
        return [[a.x, a.y, first[2]]];
      }
      const { point: b, guides } = this.snap
        ? this.snapTo(end, a)
        : { point: end, guides: {} };
      this.guide(guides);
      const result: Sample[] = [[a.x, a.y, first[2]]];
      if (!a.eq(b)) result.push([b.x, b.y, last[2]]);
      return result;
    }
    this.guide({});
    if (this.ed.straight && this.samples.length > 2) {
      const [x, y] = first,
        [a, b] = last,
        d = Math.hypot(a - x, b - y);
      const tolerance = Math.min(5 / this.ed.zoom, d * 0.025);
      if (
        d * this.ed.zoom > 18 &&
        this.samples.every(
          ([u, v]) =>
            Math.abs((u - x) * (b - y) - (v - y) * (a - x)) <= d * tolerance &&
            (u - x) * (u - a) + (v - y) * (v - b) <= tolerance * tolerance,
        )
      )
        return [first, last];
    }
    return this.samples;
  }
  // Use the same pressure outline for the live preview and the saved layer.
  _render() {
    const ctx = this.canvas.contextTop;
    this.canvas.clearContext(ctx);
    this._saveAndTransform(ctx);
    if (this.samples.length) {
      const points = this.points();
      ctx.fillStyle = this.color;
      ctx.fill(
        new Path2D(
          outline(points, this.width, this.ed.brush, this.ed.smoothing),
        ),
      );
      if (this.line && points.length === 2) this.measure(ctx, points);
    } else if (this.hover) {
      const { point, guides } = this.snap
        ? this.snapTo(this.hover)
        : { point: this.hover, guides: {} };
      this.guide(guides);
      ctx.beginPath();
      ctx.arc(
        point.x,
        point.y,
        Math.max(3 / this.ed.zoom, this.width / 2),
        0,
        2 * Math.PI,
      );
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 3 / this.ed.zoom;
      ctx.stroke();
      ctx.strokeStyle = this.snap ? "#8141ef" : "#33333d";
      ctx.lineWidth = 1.25 / this.ed.zoom;
      ctx.stroke();
    } else this.guide({});
    ctx.restore();
  }
  // Measurements live on the temporary overlay and never enter exported art.
  private measure(ctx: CanvasRenderingContext2D, [[x, y], [a, b]]: Sample[]) {
    const z = this.ed.zoom,
      length = Math.hypot(b - y, a - x);
    const { width, height } = this.canvas;
    if (length * z < 16 || width < 155 || height < 60) return;
    const degrees = Math.round((Math.atan2(b - y, a - x) * 180) / Math.PI);
    const label = degrees + "°  ·  " + Math.round(length) + " px";
    ctx.scale(1 / z, 1 / z);
    ctx.font = "550 12px Inter, sans-serif";
    const w = Math.ceil(ctx.measureText(label).width) + 18;
    const left = Math.max(5, Math.min(width - w - 5, a * z - w / 2));
    const top = Math.max(
      5,
      Math.min(
        height - 30,
        b * z + ((b < y && b * z > 45) || b * z > height - 45 ? -40 : 15),
      ),
    );
    ctx.fillStyle = "#252332ed";
    ctx.beginPath();
    ctx.roundRect(left, top, w, 25, 7);
    ctx.fill();
    ctx.fillStyle = "white";
    ctx.fillText(label, left + 9, top + 17);
  }
  private preview() {
    if (!this.frame)
      this.frame = requestAnimationFrame(() => {
        this.frame = 0;
        this._render();
      });
  }
  modifiers(e: Modifiers) {
    this.keys = e;
    if (this.samples.length || this.hover) this.preview();
  }
  moveCursor(p?: Point, e?: Modifiers) {
    if (this.samples.length) return;
    this.hover = p;
    if (e) this.keys = e;
    this.preview();
  }
  cancel() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.hover = undefined;
    this.samples = [];
    this.canvas.clearContext(this.canvas.contextTop);
    this.guide({});
  }
  onMouseDown(p: Point, { e }: BrushEvent) {
    if (!this.canvas._isMainEvent(e)) return;
    this.samples = [];
    this.hover = undefined;
    this.keys = e;
    this.collect(p, e);
    this.preview();
  }
  onMouseMove(p: Point, { e }: BrushEvent) {
    if (!this.canvas._isMainEvent(e) || !this.samples.length) return;
    this.keys = e;
    this.collect(p, e);
    this.preview();
  }
  onMouseUp({ e, pointer }: BrushEvent) {
    if (!this.canvas._isMainEvent(e)) return true;
    if (!this.samples.length) return false;
    this.keys = e;
    this.collect(pointer, e);
    const path = stroke(
      {
        points: this.points(),
        kind: this.ed.brush,
        size: this.width,
        smooth: this.ed.smoothing,
      },
      this.color,
    );
    this.cancel();
    this.canvas.fire("before:path:created", { path });
    this.canvas.add(path);
    this.canvas.fire("path:created", { path });
    this.canvas.requestRenderAll();
    return false;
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
    if (ed.tool === "Lasso" && !(e.e as PointerEvent).button)
      pts = [e.scenePoint];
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

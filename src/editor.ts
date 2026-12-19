import { appearance } from "./appearance";
import { readLayout, type Layout } from "./guides";
import { exportDesign } from "./export";
import { Chart, chart } from "./charts";
import {
  newSuite,
  parseSuite,
  uid,
  pack,
  unpack,
  type Suite,
  type Link,
} from "./project";
import { checkpoint } from "./recovery";
import { dragSnapping, type Modifiers } from "./snapping";
import { StudioPen, erasePart, lasso, type Ink } from "./ink";
import {
  Path,
  Canvas,
  FabricObject,
  FabricImage,
  InteractiveFabricObject,
  IText,
  Textbox,
  ActiveSelection,
  Group,
  Point,
  Color,
  Gradient,
  loadSVGFromString,
  util,
  config,
  filters,
} from "fabric";
import {
  registerFont,
  compose,
  loadFont,
  shape,
  templateSize,
  Template,
  fonts,
} from "./library";

FabricObject.customProperties = [
  "selectable",
  "evented",
  "name",
  "backdrop",
  "chart",
  "brushStroke",
  "perPixelTargetFind",
  "symbol",
  "uid",
  "ink",
  "role",
  "watermark",
  "sourceRole",
  "photoFrame",
  "tableData",
  "dataField",
  "photoLook",
  "typeEffect",
];
Object.assign(InteractiveFabricObject.ownDefaults, {
  cornerStyle: "circle",
  cornerSize: 11,
  transparentCorners: false,
  cornerColor: "#ffffff",
  cornerStrokeColor: "#8c73ff",
  borderColor: "#9272ff",
  borderScaleFactor: 1.5,
  padding: 2,
});
Object.assign(IText.ownDefaults, { objectCaching: false });
config.enableGLFiltering = false;
config.NUM_FRACTION_DIGITS = 6;
export type Page = {
  layout?: Layout;
  id: string;
  hidden?: boolean;
  locked?: boolean;
  deck?: string;
  name?: string;
  speaker?: string;
  link?: Link;
  w: number;
  h: number;
  json: any;
  thumb?: string;
};
export type State = {
  suite: Suite;
  pages: Page[];
  index: number;
  title: string;
};
export type Layer = FabricObject & {
  name?: string;
  uid?: string;
  ink?: Ink;
  role?: string;
  photoLook?: unknown;
  typeEffect?: unknown;
  dataField?: { key: string; width: number };
  watermark?: import("./watermark").Mark;
  sourceRole?: string;
  chart?: Chart;
  backdrop?: boolean;
  brushStroke?: boolean;
  symbol?: boolean;
};
export const isComponent = (o: Layer) =>
  !!o.chart ||
  o.role === "table" ||
  o.role === "photo-frame" ||
  o.role === "watermark";
const blank = (w = 1600, h = 900): Page => ({
  id: uid(),
  w,
  h,
  json: { objects: [], background: "#ffffff" },
});
export function saveBlob(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export function dataURL(file: Blob) {
  return new Promise<string>((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = fail;
    r.readAsDataURL(file);
  });
}
export function usedFonts(json: any, set = new Set<string>()) {
  if (json?.fontFamily) set.add(json.fontFamily);
  if (Array.isArray(json?.styles))
    for (const run of json.styles)
      if (run?.style?.fontFamily) set.add(run.style.fontFamily);
  json?.objects?.forEach((o: any) => usedFonts(o, set));
  return [...set];
}
export const preload = (json: any) =>
  Promise.all(usedFonts(json).map(loadFont));
export const canExportBitmap = (w: number, h: number, scale: number) =>
  w * h * scale * scale <= 50000000 && Math.max(w, h) * scale <= 16384;
const validSize = (n: number) => Number.isInteger(n) && n >= 16 && n <= 8192;
function validate(data: any) {
  if (
    ![1, 2].includes(data?.version) ||
    !Array.isArray(data.pages) ||
    !data.pages.length ||
    data.pages.length > 500 ||
    !data.pages[data.index] ||
    typeof data.title !== "string" ||
    !Number.isInteger(data.index)
  )
    throw Error("Invalid Aurora project");
  for (const p of data.pages) {
    if (
      !validSize(p.w) ||
      !validSize(p.h) ||
      !Array.isArray(p.json?.objects) ||
      Object.keys(p.json).some(
        (k) => !["objects", "version", "background"].includes(k),
      )
    )
      throw Error("Invalid page");
  }
  // Reject external media and unsafe keys before handing any file to Fabric.
  JSON.stringify(data.pages, (key, v) => {
    if (
      key === "type" &&
      typeof v === "string" &&
      ![
        "Rect",
        "Ellipse",
        "Triangle",
        "Circle",
        "Path",
        "Polygon",
        "Polyline",
        "Line",
        "Group",
        "Image",
        "IText",
        "Text",
        "Textbox",
        "shadow",
        "linear",
        "radial",
        "layoutManager",
        "fit-content",
        "Grayscale",
        "ColorMatrix",
        "RemoveColor",
        "Brightness",
        "Contrast",
        "Saturation",
        "Blur",
      ].includes(v)
    )
      throw Error("Unsupported layer type: " + v);
    if (
      typeof v === "string" &&
      [
        "fill",
        "stroke",
        "background",
        "backgroundColor",
        "color",
        "textBackgroundColor",
      ].includes(key) &&
      /[<>";]|url\s*\(/i.test(v)
    )
      throw Error("Invalid paint");
    if (
      [
        "__proto__",
        "constructor",
        "prototype",
        "canvas",
        "group",
        "clipPathId",
        "toObject",
        "render",
        "get",
        "set",
        "_objects",
        "lowerCanvasEl",
        "upperCanvasEl",
      ].includes(key)
    )
      throw Error("Unsupported property");
    if (
      ["src", "source"].includes(key) &&
      typeof v === "string" &&
      !/^data:image\/(png|jpe?g|webp|gif|avif);base64,/i.test(v)
    )
      throw Error("Only embedded images are supported");
    if (key === "fontFamily" && !Object.hasOwn(fonts, v))
      throw Error("Unsupported font");
    return v;
  });
}
export class Editor {
  c: Canvas;
  suite = newSuite();
  stay = false;
  showInspector = () => {};
  home = true;
  started = false;
  projectKey = uid();

  revision = 0;
  recovery = false;
  private rulers = false;
  get guidesOn() {
    return this.rulers;
  }
  set guidesOn(show: boolean) {
    this.rulers = show;
    if (this.c.freeDrawingBrush instanceof StudioPen)
      this.c.freeDrawingBrush.invalidateTargets();
  }
  smoothing = 0.55;
  straight = false;
  snapping = true;
  lineMode = false;
  angleStep = 15;
  private alignDrag: (keys: Modifiers) => void;
  modifiers(keys: Modifiers) {
    this.alignDrag(keys);
    if (this.tool === "Draw" && this.c.freeDrawingBrush instanceof StudioPen)
      this.c.freeDrawingBrush.modifiers(keys);
  }
  partial = false;

  pinned: string[] = [];
  recent: string[] = [];
  lastExport?: [string, number, boolean, string];
  private backupTimer = 0;
  private thumbTimer = 0;
  private mergeKey = "";
  private mergeTime = 0;
  enter() {
    this.home = false;
    this.started = true;
    this.tick();
  }
  get drawing() {
    return !this.home;
  }
  mark() {
    this.dirty = true;
    this.revision++;
    clearTimeout(this.backupTimer);
    if (this.recovery)
      this.backupTimer = window.setTimeout(
        () =>
          checkpoint("save", this.pack()).catch(() =>
            this.toast("Recovery copy failed. Save a project file."),
          ),
        1200,
      );
    this.tick();
  }
  history(prev: State, key = "") {
    if (
      !key ||
      this.mergeKey !== key ||
      performance.now() - this.mergeTime > 750
    )
      this.undoStack = [...this.undoStack.slice(-79), prev];
    this.mergeKey = key;
    this.mergeTime = performance.now();
    this.redoStack = [];
    this.mark();
  }
  patch(change: Partial<Suite>, key = "") {
    const before = this.state;
    this.suite = { ...this.suite, ...change };
    this.history(before, key);
  }
  metadata(change: Partial<Page>, key = "") {
    const prev = this.state;
    this.setPage({ ...this.page, ...change });
    this.history(prev, key);
  }
  pack() {
    return pack({
      ...this.state,
      version: 2,
      mode: "Design",
      pages: this.pages.map(({ thumb, ...p }) => p),
    });
  }
  pages = [blank()];
  index = 0;
  title = "Untitled design";
  undoStack: State[] = [];
  redoStack: State[] = [];
  dirty = false;
  busy = false;
  zoom = 1;
  fit = 1;
  manual = false;
  tool = "Select";
  ink = "#000000";
  brush = "Pen";
  private widths: Record<string, number> = {
    Pen: 7,
    Marker: 20,
    Highlighter: 35,
    Eraser: 28,
    Pencil: 4,
    Calligraphy: 22,
  };
  get thickness() {
    return this.widths[this.tool === "Eraser" ? "Eraser" : this.brush];
  }
  set thickness(value: number) {
    this.widths[this.tool === "Eraser" ? "Eraser" : this.brush] = value;
  }
  guides: { x?: number; y?: number } = {};
  clipboard: Promise<FabricObject> | undefined;
  toast: (msg: string) => void = () => {};
  onInsert: () => void = () => {};
  tick: () => void = () => {};
  constructor(el: HTMLCanvasElement) {
    const c = (this.c = new Canvas(el, {
      width: 800,
      height: 450,
      preserveObjectStacking: true,
      selectionColor: "#9272ff26",
      selectionBorderColor: "#9272ff",
      backgroundColor: "#ffffff",
      enablePointerEvents: true,
      targetFindTolerance: 2,
    }));
    lasso(this);
    c.on("object:added", ({ target }) => {
      const o = target as Layer;
      if (!o.uid || this.items.some((v) => v !== o && v.uid === o.uid))
        o.uid = uid();
    });
    c.on("text:selection:changed", () => this.tick());
    c.on("selection:created", () => this.tick());
    c.on("selection:updated", () => this.tick());
    c.on("selection:cleared", () => this.tick());
    c.on("object:modified", () => this.commit());
    c.on("path:created", ({ path }) => {
      path.set({
        name: this.brush,
        brushStroke: true,
        perPixelTargetFind: true,
      });
      this.commit();
    });
    this.alignDrag = dragSnapping(this);
    let erasing = false;
    const erase = (p: Point) => {
      const strokes = this.items.filter(
        (o) => o.brushStroke && o.selectable && o.visible,
      );
      if (this.partial) {
        for (const o of strokes) {
          if (!o.ink) continue;
          const b = o.getBoundingRect(),
            r = this.thickness / 2;
          if (
            p.x < b.left - r ||
            p.x > b.left + b.width + r ||
            p.y < b.top - r ||
            p.y > b.top + b.height + r
          )
            continue;
          if (erasePart(this, o, p)) erasing = true;
        }
      }
      const { target } = c.searchPossibleTargets(
        this.partial ? strokes.filter((o) => !o.ink) : strokes,
        p,
      );
      if (target) {
        c.remove(target);
        erasing = true;
      }
    };
    c.on("mouse:down", (e) => {
      if (this.tool === "Eraser" && !(e.e as PointerEvent).button)
        erase(e.scenePoint);
    });
    c.on("mouse:move", (e) => {
      if (this.tool === "Draw" && c.freeDrawingBrush instanceof StudioPen)
        c.freeDrawingBrush.moveCursor(e.scenePoint, e.e);
      if (this.tool === "Eraser" && (e.e as PointerEvent).buttons & 1)
        erase(e.scenePoint);
    });
    c.on("mouse:out", () => {
      if (this.tool === "Draw" && c.freeDrawingBrush instanceof StudioPen)
        c.freeDrawingBrush.moveCursor();
    });
    c.on("mouse:up", () => {
      this.guides = {};
      if (erasing) {
        erasing = false;
        this.commit();
      }
      this.tick();
    });
  }
  get page() {
    return this.pages[this.index];
  }
  get currentSet() {
    return this.pages;
  }
  get position() {
    return this.currentSet.indexOf(this.page);
  }
  get w() {
    return this.page.w;
  }
  get h() {
    return this.page.h;
  }
  get active() {
    return this.c.getActiveObject() as Layer | undefined;
  }
  get items() {
    return this.c.getObjects() as Layer[];
  }
  get state(): State {
    return {
      suite: this.suite,
      index: this.index,
      pages: this.pages,
      title: this.title,
    };
  }
  setPage(page: Page) {
    this.pages = this.pages.map((p, i) => (i === this.index ? page : p));
  }
  async run(task: () => Promise<void>) {
    if (this.busy) return;
    this.busy = true;
    this.tick();
    try {
      await task();
    } catch (e) {
      console.error(e);
      this.toast(
        e instanceof Error ? e.message : "Could not complete that action",
      );
    } finally {
      this.busy = false;
      this.tick();
    }
  }
  view(z: number, manual = true) {
    this.manual = manual;
    this.zoom = z;
    this.c.setDimensions({
      width: Math.max(1, Math.round(this.w * z)),
      height: Math.max(1, Math.round(this.h * z)),
    });
    this.c.setZoom(z);
    this.c.calcOffset();
    this.tick();
  }
  viewWidth = 800;
  viewHeight = 450;
  pageZoom(p: Page) {
    return this.manual
      ? this.zoom
      : Math.max(0.01, Math.min(this.viewWidth / p.w, this.viewHeight / p.h));
  }
  setFit(width: number, height: number) {
    this.viewWidth = width;
    this.viewHeight = height;
    this.fit = Math.max(0.01, Math.min(width / this.w, height / this.h));
    if (!this.manual) this.view(this.fit, false);
    else this.tick();
  }
  capture(immediate = true) {
    clearTimeout(this.thumbTimer);
    const json = this.c.toObject();
    // Fabric temporarily disables selection while its text input is open.
    // Checkpoints and undo must not turn that transient state into a lock.
    if (this.active instanceof IText && this.active.isEditing) {
      const editing = json.objects.find(
        (obj: Layer) => obj.uid === this.active?.uid,
      );
      if (editing) editing.selectable = true;
    }
    this.setPage({ ...this.page, json });
    const page = this.page;
    const refresh = () => {
      if (this.page !== page) return;
      const thumb = this.bitmap(
        Math.min(0.25, 150 / this.w, 110 / this.h),
      ).toDataURL("image/png");
      page.thumb = thumb;
      this.tick();
    };
    if (immediate) refresh();
    else this.thumbTimer = window.setTimeout(refresh, 160);
  }
  commit(before = this.state, key = "") {
    if (this.loading) return;
    this.c.requestRenderAll();
    this.capture(false);
    this.history(before, key);
  }
  loading = false;
  async restore(s: State, reset = false) {
    this.loading = true;
    try {
      const page = s.pages[s.index];
      const resized = reset || this.w !== page.w || this.h !== page.h;
      if (page.json === this.page.json && !reset) {
        this.pages = s.pages;
        this.suite = s.suite;
        this.index = s.index;
        this.title = s.title;
        return;
      }
      await preload(page.json);
      this.c.discardActiveObject();
      await this.c.loadFromJSON(page.json);
      this.suite = s.suite;
      this.pages = s.pages;
      this.index = s.index;
      this.title = s.title;
      this.setTool("Select");
      if (resized && !this.stay) this.manual = false;
      this.c.requestRenderAll();
      if (!page.thumb) this.capture();
    } finally {
      this.loading = false;
      this.tick();
    }
  }
  async undo(redo = false) {
    const from = redo ? this.redoStack : this.undoStack,
      to = redo ? this.undoStack : this.redoStack;
    if (!from.length) return;
    const prev = this.state;
    await this.restore(from.at(-1)!);
    from.pop();
    to.push(prev);
    this.mergeKey = "";
    this.mark();
    this.tick();
  }
  movePage(from: number, to: number) {
    if (!this.pages[from] || !this.pages[to] || from === to) return;
    const prev = this.state,
      current = this.page,
      list = this.pages.slice();
    const [item] = list.splice(from, 1);
    list.splice(to, 0, item);
    this.index = list.indexOf(current);
    this.pages = list;
    this.history(prev);
  }
  async changePage(
    action:
      | "add"
      | "copy"
      | "delete"
      | "goto"
      | "new"
      | "up"
      | "down"
      | "hide"
      | "lock",
    index = 0,
    w = this.w,
    h = this.h,
  ) {
    if (this.active instanceof IText && this.active.isEditing)
      this.active.exitEditing();
    const prev = this.state,
      pages = this.pages.slice();
    if (
      action === "up" ||
      action === "down" ||
      action === "hide" ||
      action === "lock"
    ) {
      if (action === "up" || action === "down") {
        const to = index + (action === "up" ? -1 : 1);
        this.movePage(index, to);
        return;
      } else {
        const key = action === "hide" ? "hidden" : "locked";
        if (key === "locked" && index === this.index) {
          this.c.discardActiveObject();
          this.c.requestRenderAll();
          this.setTool("Select");
        }
        pages[index] = { ...pages[index], [key]: !pages[index][key] };
      }
      this.pages = pages;
      this.history(prev);
      return;
    }
    if (action === "goto") {
      if (index === this.index) {
        this.stay = false;
        return;
      }
      const manual = this.manual;
      await this.restore({ ...prev, index }, true);
      if (manual) this.view(this.zoom);
      return;
    }
    if (action === "new") {
      if (!validSize(w) || !validSize(h))
        throw Error("Choose 16–8192 pixels per side");
      await this.restore(
        {
          suite: newSuite(),
          index: 0,
          pages: [blank(w, h)],
          title: "Untitled design",
        },
        true,
      );
      this.projectKey = uid();
      this.enter();
      this.onInsert();
    } else {
      if (action === "delete") {
        if (pages.length === 1 || this.page.locked) return;
        pages.splice(this.index, 1);
        index = Math.min(pages.length - 1, this.index);
        if (index < 0) return;
      } else {
        index = this.index + 1;
        pages.splice(
          index,
          0,
          action === "copy"
            ? { ...this.page, id: uid() }
            : { ...blank(w, h), deck: this.page.deck },
        );
      }
      await this.restore({ ...prev, pages, index }, true);
    }
    this.commit(prev);
  }
  async applyTemplate(t: Template, fromHome = false) {
    const objects = await compose(t);
    const [tw, th] = templateSize(t);
    if (fromHome) await this.changePage("new", 0, tw, th);
    const prev = this.state,
      w = this.w,
      h = this.h;
    this.setTool("Select");
    this.c.clear();
    this.c.backgroundColor = "#ffffff";
    this.setPage({
      ...blank(w, h),
      id: this.page.id,
      hidden: this.page.hidden,
      layout: this.page.layout,
      name: t[0],
    });
    for (const o of objects) {
      const ratio = ((o as Layer).backdrop ? Math.max : Math.min)(
        w / tw,
        h / th,
      );
      const p = o.getCenterPoint();
      o.set({ scaleX: o.scaleX * ratio, scaleY: o.scaleY * ratio });
      o.setPositionByOrigin(
        new Point(
          w / 2 + (p.x - tw / 2) * ratio,
          h / 2 + (p.y - th / 2) * ratio,
        ),
        "center",
        "center",
      );
      o.setCoords();
    }
    this.c.add(...objects);
    if (fromHome || this.title === "Untitled design") this.title = t[0];
    this.commit(prev);
    this.onInsert();
  }
  async init() {
    await Promise.all([
      loadFont("Inter"),
      loadFont("Manrope"),
      loadFont("Instrument Serif"),
    ]);
    this.capture();
  }
  resize(w: number, h: number, mode: string) {
    if (!validSize(w) || !validSize(h)) {
      this.toast("Choose 16–8192 pixels per side");
      return false;
    }
    const prev = this.state;
    this.c.discardActiveObject();
    this.items.forEach((o) => {
      const scale =
        mode === "Canvas only"
          ? 1
          : mode === "Fill" || o.backdrop
            ? Math.max(w / this.w, h / this.h)
            : Math.min(w / this.w, h / this.h);
      const p = o.getCenterPoint();
      o.set({ scaleX: o.scaleX * scale, scaleY: o.scaleY * scale });
      o.setPositionByOrigin(
        new Point(
          w / 2 + (p.x - this.w / 2) * scale,
          h / 2 + (p.y - this.h / 2) * scale,
        ),
        "center",
        "center",
      );
      o.setCoords();
    });
    this.setPage({ ...this.page, w, h });
    this.manual = false;
    this.commit(prev);
    return true;
  }
  setTool(tool: string) {
    if (this.tool === "Draw" && this.c.freeDrawingBrush instanceof StudioPen)
      this.c.freeDrawingBrush.cancel();
    this.tool = tool;
    const draw = tool === "Draw",
      erase = tool === "Eraser";
    if (tool !== "Select" && tool !== "Style") this.c.discardActiveObject();
    this.c.isDrawingMode = draw;
    this.c.selection = !erase && tool !== "Lasso";
    this.c.skipTargetFind = draw || erase || tool === "Lasso";
    this.c.defaultCursor = erase ? "crosshair" : "default";
    if (draw) {
      const brush = new StudioPen(this);
      brush.width = this.thickness;
      brush.color = new Color(this.ink)
        .setAlpha(
          this.brush === "Highlighter"
            ? 0.36
            : this.brush === "Pencil"
              ? 0.68
              : 1,
        )
        .toRgba();
      brush.strokeLineCap = this.brush === "Marker" ? "square" : "round";
      this.c.freeDrawingBrush = brush;
    }
    this.c.requestRenderAll();
    this.tick();
  }
  select(objs: FabricObject[]) {
    this.setTool("Select");
    this.c.discardActiveObject();
    if (objs.length)
      this.c.setActiveObject(
        objs.length === 1
          ? objs[0]
          : new ActiveSelection(objs, { canvas: this.c }),
      );
    this.c.requestRenderAll();
    this.tick();
  }
  insert(o: FabricObject) {
    this.c.add(o);
    o.setPositionByOrigin(
      new Point(this.w / 2, this.h / 2),
      "center",
      "center",
    );
    o.setCoords();
    this.select([o]);
    this.commit();
    this.onInsert();
  }
  addText(
    str: string,
    size: number,
    font = "Inter",
    weight = 500,
    fill?: string,
  ) {
    const light =
      new Color(
        typeof this.c.backgroundColor === "string"
          ? this.c.backgroundColor
          : "#777777",
      )
        .getSource()
        .slice(0, 3)
        .reduce((x, y) => x + y, 0) < 330;
    const t = new Textbox(str, {
      fontFamily: font,
      fontWeight: weight,
      fontSize: size,
      width: Math.min(
        this.w * 0.94,
        Math.max(this.w * 0.32, str.length * size * 0.65),
      ),
      textAlign: "center",
      fill: fill || (light ? "#ffffff" : "#000000"),
    });
    this.insert(t);
    t.enterEditing();
    t.selectAll();
    this.c.requestRenderAll();
  }
  addSymbol(id: string, d: string, color = "#000000", weight = 1.8) {
    const p = new Path(d, {
      fill: null,
      stroke: color,
      strokeWidth: weight,
      strokeLineCap: "round",
      strokeLineJoin: "round",
    });
    p.set({ symbol: true, name: id });
    p.scale((Math.min(this.w, this.h) * 0.23) / Math.max(p.width, p.height, 1));
    this.insert(p);
  }
  addShape(id: string, color = "#000000", hollow = false, weight = 4) {
    const o = shape(id, color, Math.min(this.w, this.h) * 0.29);
    if (hollow)
      o.set({
        fill: null,
        stroke: color,
        strokeWidth: weight,
        strokeLineJoin: "round",
      });
    this.insert(o);
  }
  update(props: Record<string, unknown>, o = this.active, save = true) {
    if (!o) return;
    o.set(props);
    o.setCoords();
    if (save) this.commit();
    else {
      this.c.requestRenderAll();
      this.tick();
    }
  }
  remove() {
    const a = this.c.getActiveObjects();
    if (!a.length) return;
    this.c.discardActiveObject();
    this.c.remove(...a);
    this.commit();
  }
  lock(o = this.active) {
    if (!o) return;
    this.c.discardActiveObject();
    this.update({ selectable: !o.selectable, evented: !o.selectable }, o);
  }
  reorder(dir: -2 | -1 | 1 | 2) {
    const selection = new Set(this.c.getActiveObjects());
    if (!selection.size || this.page.locked) return;
    const layers = this.items.filter((o) => selection.has(o));
    const initial = this.items;
    this.c.discardActiveObject();
    // Step across unselected neighbours only. A selection already at an
    // edge must not reverse itself on another Forward or Backward click.
    if (dir === 2) for (const o of layers) this.c.bringObjectToFront(o);
    else if (dir === -2)
      for (const o of [...layers].reverse()) this.c.sendObjectToBack(o);
    else {
      const order = initial.slice();
      for (const o of dir === 1 ? [...layers].reverse() : layers) {
        const i = order.indexOf(o),
          j = i + dir;
        if (!order[j] || selection.has(order[j])) continue;
        this.c.moveObjectTo(o, j);
        [order[i], order[j]] = [order[j], o];
      }
    }
    this.select(layers);
    if (this.items.some((o, i) => o !== initial[i])) this.commit();
  }
  group() {
    const a = this.active;
    if (!a || isComponent(a) || !(a instanceof Group)) return;
    const objs = a.getObjects();
    this.c.discardActiveObject();
    if (a instanceof ActiveSelection) {
      this.c.remove(...objs);
      const g = new Group(objs);
      this.c.add(g);
      this.select([g]);
    } else {
      this.c.remove(a);
      a.removeAll();
      this.c.add(...objs);
      this.select(objs);
    }
    this.commit();
  }
  copy() {
    if (this.active) this.clipboard = this.active.clone();
  }
  styleClipboard?: ReturnType<typeof appearance>;
  copyStyle(painter = false) {
    if (!this.active || this.active instanceof ActiveSelection) return;
    this.styleClipboard = appearance(this.active);
    if (painter) this.setTool("Style");
    this.toast(
      painter
        ? "Click a layer to apply the style · Esc to cancel"
        : "Style copied",
    );
    this.tick();
  }
  async pasteStyle() {
    const apply = this.styleClipboard,
      targets = this.c.getActiveObjects();
    if (this.page.locked || !apply || !targets.length) return;
    this.c.discardActiveObject();
    for (const o of targets) await apply(o);
    this.select(targets);
    this.commit();
  }
  async paste(inPlace = false, at?: Point) {
    const obj = await this.clipboard;
    if (!obj) return;
    const o = await obj.clone();
    this.c.discardActiveObject();
    if (at) o.setPositionByOrigin(at, "center", "center");
    else if (!inPlace) o.set({ left: o.left + 16, top: o.top + 16 });
    if (o instanceof ActiveSelection) {
      o.canvas = this.c;
      o.forEachObject((x) => this.c.add(x));
    } else this.c.add(o);
    this.c.setActiveObject(o);
    o.setCoords();
    this.copy();
    this.commit();
  }
  async duplicate() {
    this.copy();
    await this.paste();
  }
  align(i: number, selection = false) {
    if (selection && this.active instanceof ActiveSelection) {
      const objects = this.c.getActiveObjects();
      this.c.discardActiveObject();
      const pos = i < 3 ? "left" : "top",
        size = i < 3 ? "width" : "height";
      const bounds = objects.map((o) => o.getBoundingRect());
      const start = Math.min(...bounds.map((b) => b[pos])),
        end = Math.max(...bounds.map((b) => b[pos] + b[size]));
      objects.forEach((o, index) => {
        const b = bounds[index];
        o[pos] += start + ((end - start - b[size]) * (i % 3)) / 2 - b[pos];
        o.setCoords();
      });
      this.select(objects);
      this.commit();
      return;
    }
    const o = this.active;
    if (!o) return;
    const b = o.getBoundingRect();
    if (i < 3) o.left += ((this.w - b.width) * i) / 2 - b.left;
    else o.top += ((this.h - b.height) * (i - 3)) / 2 - b.top;
    o.setCoords();
    this.commit();
  }
  putChart(spec: Chart) {
    const g = chart(spec),
      a = this.active;
    if (a?.chart) {
      g.set({
        left: a.left,
        top: a.top,
        angle: a.angle,
        scaleX: (a.scaleX * a.width) / g.width,
        scaleY: (a.scaleY * a.height) / g.height,
        uid: a.uid,
        flipX: a.flipX,
        flipY: a.flipY,
        shadow: a.shadow,
        opacity: a.opacity,
      });
      const i = this.items.indexOf(a);
      this.c.remove(a);
      this.c.insertAt(i, g);
      this.select([g]);
      this.commit();
    } else {
      g.scaleToWidth(Math.min(this.w * 0.75, this.h * 1.17));
      this.insert(g);
    }
  }
  async importImage(file: File) {
    let obj: FabricObject;
    if (file.type === "image/svg+xml" || file.name.endsWith(".svg")) {
      const xml = await file.text();
      if (
        /<\s*(?:script|image|foreignObject|use|style|text|a)\b|href\s*=|url\(\s*[^#]/i.test(
          xml,
        )
      )
        throw Error("Use an SVG with plain shapes or paths");
      const svg = await loadSVGFromString(xml);
      const items = svg.objects.filter((o) => !!o);
      if (!items.length) throw Error("No vector paths found");
      obj = util.groupSVGElements(items);
    } else {
      if (!/^image\/(png|jpe?g|gif|webp|avif)$/i.test(file.type))
        throw Error("Choose a PNG, JPEG, WebP, GIF, AVIF or SVG");
      obj = await FabricImage.fromURL(await dataURL(file));
    }
    obj.set("name", file.name);
    obj.scale(
      Math.min((this.w * 0.85) / obj.width, (this.h * 0.85) / obj.height),
    );
    this.insert(obj);
  }
  async open(file: File) {
    const raw = unpack(await file.text());
    const suite = raw.version === 2 ? parseSuite(raw.suite) : newSuite();
    if (suite.movie !== undefined) {
      const { readMovie } = await import("./sequence");
      suite.movie = readMovie(suite.movie);
    }
    for (const [name, src] of Object.entries(suite.fonts))
      await registerFont(name, src);

    validate(raw);
    // Older template illustrations were locked, transparent 1600 × 900 images.
    // Newly locked artwork has per-pixel picking set, so keep that lock intact.
    for (const page of raw.pages) {
      for (const o of page.json.objects) {
        if (
          o.type === "Image" &&
          o.name === "Illustration" &&
          !o.backdrop &&
          o.width === 1600 &&
          o.height === 900 &&
          o.selectable === false &&
          o.evented === false &&
          !o.perPixelTargetFind
        ) {
          o.selectable = o.evented = o.perPixelTargetFind = true;
        }
      }
    }
    const prev = this.state;
    await this.restore(
      {
        suite,
        index: raw.index,
        pages: raw.pages.map(
          ({
            id,
            w,
            h,
            json,
            name,
            speaker,
            layout,
            link,
            deck,
            locked,
            hidden,
          }: Page) => ({
            layout: readLayout(layout),
            locked: !!locked,
            hidden: !!hidden,
            id: typeof id === "string" ? id : uid(),
            deck: typeof deck === "string" ? deck : undefined,
            w,
            h,
            json,
            name: typeof name === "string" ? name : undefined,
            speaker: typeof speaker === "string" ? speaker : undefined,
            link: typeof link?.from === "string" ? link : undefined,
          }),
        ),
        title: raw.title,
      },
      true,
    );
    this.commit(prev);
    this.projectKey = uid();
    this.dirty = false;
    this.enter();
    if (raw.mode && raw.mode !== "Design")
      this.toast(
        "Design pages opened. Older workspace data stays in the project file.",
      );
    this.onInsert();
  }
  save() {
    this.capture();
    saveBlob(
      new Blob([this.pack()], { type: "application/json" }),
      this.title + ".aurora",
    );
    this.dirty = false;
    this.toast("Editable project downloaded");
  }
  bitmap(scale = 1, transparent = false) {
    const bg = this.c.backgroundColor;
    if (transparent) this.c.backgroundColor = "";
    try {
      return this.c.toCanvasElement(scale / this.zoom, {
        width: this.w * this.zoom + 0.000001,
        height: this.h * this.zoom + 0.000001,
        filter: (o) => !transparent || !(o as Layer).backdrop,
      });
    } finally {
      this.c.backgroundColor = bg;
    }
  }
  async copyImage(selection = false, transparent = false) {
    try {
      const png = new Promise<Blob>((ok, fail) =>
        (selection && this.active
          ? this.active.toCanvasElement({ multiplier: 1 })
          : this.bitmap(1, transparent)
        ).toBlob((b) => (b ? ok(b) : fail())),
      );
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": png }),
      ]);
      this.toast("Image copied • Paste with ⌘V or Ctrl+V");
    } catch {
      this.toast(
        "Clipboard unavailable. Allow clipboard access or download PNG.",
      );
    }
  }
  async download(
    format: string,
    scale: number,
    transparent: boolean,
    scope: string,
  ) {
    this.capture(false);
    await exportDesign(this, format, scale, transparent, scope);
    this.lastExport = [format, scale, transparent, scope];
  }
}
export function gradient(
  from: string,
  to: string,
  width: number,
  height: number,
) {
  return new Gradient({
    type: "linear",
    coords: { x1: 0, y1: 0, x2: width, y2: height },
    colorStops: [
      { offset: 0, color: from },
      { offset: 1, color: to },
    ],
  });
}
export function filterImage(
  o: FabricImage,
  light: number,
  contrast: number,
  saturation: number,
  blur: number,
) {
  o.filters = [
    new filters.Brightness({ brightness: light }),
    new filters.Contrast({ contrast }),
    new filters.Saturation({ saturation }),
    new filters.Blur({ blur }),
    ...o.filters.filter((f) =>
      ["Grayscale", "RemoveColor", "ColorMatrix"].includes(f.type),
    ),
  ];
  o.applyFilters();
}

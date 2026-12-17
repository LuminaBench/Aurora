import { useState, useEffect } from "react";
import {
  Copy,
  Stamp,
  ScanEye,
  Boxes,
  Trash2,
  Download,
  ChevronRight,
  Maximize2,
  Film,
  FileUp,
  Network,
  Presentation,
  Layers,
  CircleDot,
  Camera,
} from "lucide-react";
import {
  Rect,
  Ellipse,
  FabricImage,
  IText,
  ActiveSelection,
  Group,
  Shadow,
  Color,
  StaticCanvas,
  filters,
  Point,
} from "fabric";
import { Editor, Layer, dataURL, saveBlob } from "./editor";
import { noteGroup, studyCards, useNotes, stage, renderPage } from "./links";
import { uid, Step, steps, Recipe, recipe } from "./project";
import { Dialog, Swatch, Options, Icon, Slider } from "./controls";
import { checkpoint } from "./recovery";

export function distribute(ed: Editor, vertical: boolean) {
  const a = ed.c.getActiveObjects();
  if (a.length < 3) return;
  ed.c.discardActiveObject();
  const pos = vertical ? "top" : "left",
    size = vertical ? "height" : "width";
  a.sort((a, b) => a.getBoundingRect()[pos] - b.getBoundingRect()[pos]);
  const first = a[0].getBoundingRect(),
    last = a.at(-1)!.getBoundingRect();
  const gap =
    (last[pos] +
      last[size] -
      first[pos] -
      a.reduce((s, o) => s + o.getBoundingRect()[size], 0)) /
    (a.length - 1);
  let p = first[pos];
  for (const o of a) {
    const b = o.getBoundingRect();
    o[pos] += p - b[pos];
    o.setCoords();
    p += gap + b[size];
  }
  ed.select(a);
  ed.commit();
}
export function Inspector({ ed }: { ed: Editor }) {
  const a = ed.active;
  if (!a)
    return (
      <>
        <p>
          Select a layer to change its dimensions or use the canvas tools below.
        </p>
        <button
          className="outline"
          onClick={() => {
            ed.guidesOn = !ed.guidesOn;
            ed.tick();
          }}
        >
          {ed.guidesOn ? "Hide" : "Show"} rulers &amp; guides
        </button>
      </>
    );
  const box = a.getBoundingRect();
  return (
    <>
      <input
        key={a.uid || "selection"}
        defaultValue={a.name || a.type}
        aria-label="Layer name"
        onBlur={(e) => {
          if (e.target.value !== a.name) ed.update({ name: e.target.value });
        }}
      />
      <div className="fieldGrid">
        {["X", "Y", "Width", "Height", "Angle", "Opacity"].map((k, i) => {
          const v =
            Math.round(
              [
                box.left,
                box.top,
                a.getScaledWidth(),
                a.getScaledHeight(),
                a.angle,
                a.opacity * 100,
              ][i] * 10,
            ) / 10;
          return (
            <label key={k}>
              {k}
              <input
                type="number"
                key={v}
                defaultValue={v}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                }}
                onBlur={(e) => {
                  const val = Number(e.target.value);
                  if (v === val || !isFinite(val) || Math.abs(val) > 20000)
                    return;
                  if (i < 2)
                    ed.update(
                      i
                        ? { top: a.top + val - box.top }
                        : { left: a.left + val - box.left },
                    );
                  else if (i < 4 && val > 0)
                    ed.update(
                      i === 2
                        ? { scaleX: (a.scaleX * val) / a.getScaledWidth() }
                        : { scaleY: (a.scaleY * val) / a.getScaledHeight() },
                    );
                  else if (i === 4) {
                    a.rotate(val);
                    ed.commit();
                  } else if (i === 5)
                    ed.update({ opacity: Math.max(0, Math.min(1, val / 100)) });
                }}
              />
            </label>
          );
        })}
      </div>
      {a instanceof ActiveSelection && (
        <>
          <h3>Distribute spacing</h3>
          <div className="row">
            {["Horizontal", "Vertical"].map((label, i) => (
              <button
                key={i}
                className="outline grow"
                disabled={a.size() < 3}
                onClick={() => distribute(ed, !!i)}
              >
                {label}
              </button>
            ))}
          </div>
        </>
      )}
      {a instanceof Group && !(a instanceof ActiveSelection) && (
        <>
          <h3>Inside group</h3>
          {a.getObjects().map((o: Layer, i) => (
            <button
              key={i}
              onClick={() => {
                ed.group();
                ed.select([o]);
              }}
            >
              {o.name || o.type} · Ungroup &amp; edit
            </button>
          ))}
        </>
      )}
      {a instanceof IText && (
        <>
          <Slider
            title="Font weight"
            min={100}
            max={900}
            step={50}
            value={Number(a.fontWeight) || 400}
            set={(fontWeight) => ed.update({ fontWeight }, a)}
          />
          <p>Continuous weights are available on variable fonts.</p>
        </>
      )}
      {a instanceof FabricImage && (
        <>
          <h3>Mask</h3>
          <Options
            items={["None", "Oval", "Rounded"]}
            value={
              !a.clipPath
                ? "None"
                : a.clipPath instanceof Ellipse
                  ? "Oval"
                  : "Rounded"
            }
            set={(s) =>
              ed.update({
                clipPath:
                  s === "None"
                    ? undefined
                    : s === "Oval"
                      ? new Ellipse({ rx: a.width / 2, ry: a.height / 2 })
                      : new Rect({
                          width: a.width,
                          height: a.height,
                          rx: a.width * 0.1,
                          ry: a.width * 0.1,
                        }),
              })
            }
          />
          <button
            className="outline"
            onClick={() =>
              ed.run(async () => {
                const el = a.getElement() as HTMLImageElement,
                  c = document.createElement("canvas");
                c.width = a.getOriginalSize().width;
                c.height = a.getOriginalSize().height;
                const ctx = c.getContext("2d")!;
                ctx.drawImage(el, 0, 0);
                const data = ctx.getImageData(0, 0, c.width, c.height),
                  p = data.data;
                const [r, g, b] = p.slice(0, 3);
                for (let i = 0; i < p.length; i += 4) {
                  const d = Math.hypot(p[i] - r, p[i + 1] - g, p[i + 2] - b);
                  p[i + 3] *= Math.min(1, Math.max(0, (d - 22) / 36));
                }
                ctx.putImageData(data, 0, 0);
                const src = c.toDataURL();
                const img = await FabricImage.fromURL(src);
                a.setElement(img.getElement());
                ed.commit();
              })
            }
          >
            Remove flat background
          </button>
          <p>Uses the top-left pixel as a colour key. Undo to restore.</p>
        </>
      )}
      <button className="outline" onClick={() => ed.copyImage(true)}>
        <Copy size={15} />
        Copy selection as PNG
      </button>
      <button
        className="outline"
        onClick={() => {
          ed.guidesOn = !ed.guidesOn;
          ed.tick();
        }}
      >
        {ed.guidesOn ? "Hide" : "Show"} rulers &amp; guides
      </button>
    </>
  );
}

export type Mark = {
  text: string;
  color: string;
  opacity: number;
  size: number;
  margin: number;
  corner: string;
  logo?: string;
};
export const defaultMark: Mark = {
  text: "© Studio",
  color: "#ffffff",
  opacity: 70,
  size: 4,
  margin: 4,
  corner: "Bottom right",
};
export async function stampCanvas(
  c: StaticCanvas,
  w: number,
  h: number,
  m: Mark,
) {
  const { size, margin, corner, logo } = m;
  const height = (Math.min(w, h) * size) / 100;
  const base = logo
    ? await FabricImage.fromURL(logo)
    : new IText(m.text || "©", {
        fontSize: height,
        fontFamily: "Inter",
        fontWeight: 600,
        fill: m.color,
        strokeWidth: 0,
      });
  if (logo) base.scaleToHeight(height * 2);
  if (base.getScaledWidth() > w * 0.84) base.scaleToWidth(w * 0.84);
  const x = (Math.min(w, h) * margin) / 100 + base.getScaledWidth() / 2,
    y = (Math.min(w, h) * margin) / 100 + base.getScaledHeight() / 2;
  const positions =
    corner === "Tile"
      ? Array.from({ length: 12 }, (_, i) => [
          (((i % 3) + 0.5) * w) / 3,
          ((Math.floor(i / 3) + 0.5) * h) / 4,
        ])
      : [
          [
            corner.includes("left") ? x : w - x,
            corner.startsWith("Top") ? y : h - y,
          ],
        ];
  for (const [left, top] of positions) {
    const o = await base.clone();
    o.set({
      left,
      top,
      angle: positions.length > 1 ? -22 : 0,
      uid: uid(),
      name: "Watermark",
      role: "watermark",
      opacity: m.opacity / 100,
    });
    c.add(o);
  }
}
export async function markPages(
  ed: Editor,
  m: Mark,
  all: boolean,
  output: boolean,
) {
  const before = ed.state,
    list = before.pages.slice(),
    files: Record<string, Uint8Array> = {};
  for (const [i, p] of ed.pages.entries()) {
    if (all ? p.deck !== ed.page.deck : i !== ed.index) continue;
    const sc = await stage(p);
    await stampCanvas(sc, p.w, p.h, m);
    sc.renderAll();
    if (output) {
      const data = sc.toDataURL({ format: "png", multiplier: 1 }).split(",")[1];
      files["Page-" + (i + 1) + ".png"] = Uint8Array.from(atob(data), (c) =>
        c.charCodeAt(0),
      );
    } else list[i] = { ...p, json: sc.toObject(), thumb: undefined };
    await sc.dispose();
  }
  if (output) {
    await downloadBatch(files, ed.title);
    return;
  }
  await ed.restore({ ...before, pages: list });
  ed.commit(before);
}
export async function downloadBatch(
  files: Record<string, Uint8Array>,
  name: string,
) {
  const entries = Object.values(files);
  if (entries.length === 1)
    saveBlob(
      new Blob([new Uint8Array(entries[0])], { type: "image/png" }),
      name + ".png",
    );
  else {
    const { zipSync } = await import("fflate");
    saveBlob(
      new Blob([new Uint8Array(zipSync(files, { level: 0 }))]),
      name + ".zip",
    );
  }
}
export async function doStep(
  ed: Editor,
  step: Step,
  canvas: StaticCanvas = ed.c,
  active?: Layer,
  mark = defaultMark,
) {
  const o = active;
  if (step === "Watermark") {
    await stampCanvas(canvas, ed.w, ed.h, mark);
    return;
  }
  if (step === "Redact") {
    const b = o?.getBoundingRect() || {
      left: ed.w * 0.25,
      top: ed.h * 0.45,
      width: ed.w * 0.5,
      height: ed.h * 0.1,
    };
    canvas.add(
      new Rect({
        ...b,
        originX: "left",
        originY: "top",
        fill: "#111111",
        strokeWidth: 0,
      }).set({ name: "Cover", uid: uid() }),
    );
    return;
  }
  if (!o) throw Error("Select a layer first");
  if (step === "Frame") {
    canvas.backgroundColor = "#d9e4ff";
    o.scale(Math.min((ed.w * 0.8) / o.width, (ed.h * 0.8) / o.height));
    o.set({
      left: ed.w / 2,
      top: ed.h / 2,
      shadow: new Shadow({ color: "#11173945", blur: 50, offsetY: 24 }),
      clipPath: new Rect({
        width: o.width,
        height: o.height,
        rx: o.width * 0.025,
        ry: o.width * 0.025,
      }),
    });
  }
  if (step === "Shadow")
    o.set("shadow", new Shadow({ color: "#00000065", blur: 22, offsetY: 12 }));
  if (step === "Outline") o.set({ stroke: "#191821", strokeWidth: 3 });
  if (step === "Centre")
    o.setPositionByOrigin(new Point(ed.w / 2, ed.h / 2), "center", "center");
  if (step === "Contrast")
    o.set(
      "fill",
      new Color(String(canvas.backgroundColor)).toGrayscale().getSource()[0] <
        142
        ? "#ffffff"
        : "#12121a",
    );
  if (step === "Round")
    o.set({
      clipPath: new Rect({
        width: o.width,
        height: o.height,
        rx: o.width * 0.12,
        ry: o.height * 0.12,
      }),
    });
  if (step === "Front") canvas.bringObjectToFront(o);
  if (step === "Fit image") {
    o.scale(Math.min(ed.w / o.width, ed.h / o.height));
    o.setPositionByOrigin(new Point(ed.w / 2, ed.h / 2), "center", "center");
  }
  if (step === "Greyscale") {
    if (!(o instanceof FabricImage)) throw Error("Select a photo first");
    o.filters.push(new filters.Grayscale());
    o.applyFilters();
  }
  if (step === "Duplicate") {
    const copy = await o.clone();
    copy.set({ left: o.left + 36, top: o.top + 36, uid: uid() });
    canvas.add(copy);
  }
  o.setCoords();
}
function Watermark({ ed }: { ed: Editor }) {
  const [m, M] = useState({ ...defaultMark, text: "© " + ed.title }),
    [all, A] = useState(false),
    [output, O] = useState(false),
    [preview, P] = useState("");
  const update = (v: Partial<Mark>) => M({ ...m, ...v });
  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      const sc = await stage(ed.page);
      await stampCanvas(sc, ed.w, ed.h, m);
      if (active)
        P(
          sc.toDataURL({
            format: "png",
            multiplier: Math.min(440 / ed.w, 360 / ed.h),
          }),
        );
      sc.dispose();
    }, 80);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [m, ed.page]);
  return (
    <>
      {preview && (
        <img className="markPreview" alt="Watermark preview" src={preview} />
      )}
      <div className="row">
        <input
          className="grow"
          placeholder="Watermark"
          aria-label="Watermark text"
          value={m.text}
          onChange={(e) => update({ text: e.target.value, logo: undefined })}
        />
        <Swatch color={m.color} set={(color) => update({ color })} />
      </div>
      <label className="importBtn">
        <FileUp size={16} />
        Use a logo
        <input
          type="file"
          hidden
          accept="image/png,image/jpeg,image/webp"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f && /^image\/(png|jpeg|webp)$/.test(f.type))
              update({ logo: await dataURL(f) });
          }}
        />
      </label>
      <select
        aria-label="Watermark placement"
        value={m.corner}
        onChange={(e) => update({ corner: e.target.value })}
      >
        {["Bottom right", "Bottom left", "Top right", "Top left", "Tile"].map(
          (o) => (
            <option key={o}>{o}</option>
          ),
        )}
      </select>
      <Slider
        title="Size"
        min={1}
        max={15}
        value={m.size}
        set={(size) => update({ size })}
      />
      <Slider
        title="Margin"
        max={20}
        value={m.margin}
        set={(margin) => update({ margin })}
      />
      <Slider
        title="Opacity"
        value={m.opacity}
        set={(opacity) => update({ opacity })}
      />
      <label>
        <input
          type="checkbox"
          checked={all}
          onChange={(e) => A(e.target.checked)}
        />{" "}
        All pages
      </label>
      <label>
        <input
          type="checkbox"
          checked={output}
          onChange={(e) => O(e.target.checked)}
        />{" "}
        Export only
      </label>
      <button
        className="primary wide"
        onClick={() => ed.run(() => markPages(ed, m, all, output))}
      >
        {output ? "Export marked PNGs" : "Add watermark"}
      </button>
      <button
        className="outline"
        onClick={() => {
          ed.c.discardActiveObject();
          ed.c.remove(...ed.items.filter((o) => o.role === "watermark"));
          ed.commit();
        }}
      >
        Remove from current page
      </button>
    </>
  );
}
export function Skills({ ed }: { ed: Editor }) {
  const [tool, U] = useState(""),
    [name, N] = useState("My workflow"),
    [input, I] = useState<Recipe>(),
    [preview, P] = useState(""),
    [param, V] = useState("© Studio");
  const notes = noteGroup(ed),
    sel = ed.active;
  const [plan, B] = useState<Step[]>([]);
  async function run(list: Step[], test = false) {
    if (ed.active instanceof ActiveSelection)
      throw Error("Choose a single layer");
    const c = test ? await stage(ed.page) : ed.c,
      o = c.getObjects()[ed.items.indexOf(ed.active!)] as Layer;
    try {
      for (const step of list)
        await doStep(ed, step, c, o, { ...defaultMark, text: param });
      if (test)
        P(
          c.toDataURL({
            format: "png",
            multiplier: Math.min(440 / ed.w, 400 / ed.h),
          }),
        );
      else ed.commit();
    } catch (e) {
      if (!test) await ed.restore(ed.state, true);
      throw e;
    } finally {
      if (test) c.dispose();
    }
  }
  const items = [
    ["Watermark", "Text, logos and tiled marks", Stamp],
    ["Screenshot studio", "Frame, shadow and crop", Camera],
    ["Design review", "Bounds, contrast and spacing", ScanEye],
    ["Size variants", "Resize and batch download", Maximize2],
    ["Motion graphics", "Animate this design", Film],
    ["Custom skills", "Record, import and share", Boxes],
  ] as const;
  const issues = ed.items.flatMap((o) => {
    const b = o.getBoundingRect(),
      v = [];
    if (!o.backdrop && o.visible) {
      if (
        b.left < -0.5 ||
        b.top < -0.5 ||
        b.left + b.width > ed.w + 0.5 ||
        b.top + b.height > ed.h + 0.5
      )
        v.push({ o, issue: "Outside page", step: "Fit image" as Step });
      if (
        o instanceof IText &&
        typeof o.fill === "string" &&
        typeof ed.c.backgroundColor === "string" &&
        !ed.items.some((t) => t.backdrop && t.visible)
      ) {
        const luminance = (v: string) =>
          new Color(v)
            .getSource()
            .slice(0, 3)
            .map((k) => k / 255)
            .map((k) =>
              k <= 0.04045 ? k / 12.92 : ((k + 0.055) / 1.055) ** 2.4,
            )
            .reduce((a, b, i) => a + b * [0.2126, 0.7152, 0.0722][i], 0);
        const a = luminance(o.fill),
          b = luminance(ed.c.backgroundColor);
        if ((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) < 4.5)
          v.push({ o, issue: "Low contrast", step: "Contrast" as Step });
      }
    }
    return v;
  });
  return !tool ? (
    <>
      <p>
        Run on your selection or create a reusable workflow. These tools run
        locally.
      </p>
      <div className="skillItems">
        {items.map(([t, d, Ic]) => (
          <button
            key={t}
            onClick={() =>
              t === "Motion graphics" ? ed.switch("Motion") : U(t)
            }
          >
            <Ic size={20} />
            <span>
              {t}
              <small>{d}</small>
            </span>
            <ChevronRight size={14} />
          </button>
        ))}
      </div>
      {notes.length > 0 && (
        <>
          <h3>From {notes[0].section}</h3>
          <button
            className="outline"
            onClick={() => useNotes(ed, notes, "Board")}
          >
            <Network size={15} />
            Map concepts
          </button>
          <button
            className="outline"
            onClick={() => useNotes(ed, notes, "Slides")}
          >
            <Presentation size={15} />
            Build slides
          </button>
          <button className="outline" onClick={() => studyCards(ed, notes)}>
            <Layers size={15} />
            Make cards
          </button>
        </>
      )}
    </>
  ) : (
    <>
      <button className="backBtn" onClick={() => U("")}>
        ← All skills
      </button>
      <h2>{tool}</h2>
      {tool === "Watermark" ? (
        <Watermark ed={ed} />
      ) : tool === "Screenshot studio" ? (
        <>
          <p>
            Select a screenshot or image. Place an opaque cover over sensitive
            areas, then export the flattened PNG.
          </p>
          {(
            ["Frame", "Shadow", "Fit image", "Greyscale", "Redact"] as Step[]
          ).map((step) => (
            <button
              key={step}
              className="outline"
              disabled={!sel && step !== "Redact"}
              onClick={() => ed.run(() => run([step]))}
            >
              {step === "Redact" ? "Add movable cover" : step}
            </button>
          ))}
          <button
            className="primary wide"
            onClick={() => ed.run(() => ed.download("PNG", 1, false, false))}
          >
            Flatten to PNG
          </button>
          <p>The editable project still contains the original image.</p>
        </>
      ) : tool === "Design review" ? (
        <>
          <p>
            {issues.length} findings · Bounds and text on solid page
            backgrounds. Inspect photographic backgrounds manually.
          </p>
          {issues.map(({ o, issue, step }, i) => (
            <div key={i} className="row">
              <button className="grow" onClick={() => ed.select([o])}>
                {issue}
              </button>
              <button
                className="outline"
                onClick={() => {
                  ed.select([o]);
                  ed.run(() => run([step]));
                }}
              >
                Fix
              </button>
            </div>
          ))}
          <button
            className="outline"
            disabled={ed.c.getActiveObjects().length < 3}
            onClick={() => distribute(ed, false)}
          >
            Even horizontal spacing
          </button>
        </>
      ) : tool === "Size variants" ? (
        <Variants ed={ed} />
      ) : (
        <>
          <button
            className="outline"
            onClick={() => {
              ed.recording = !ed.recording;
              ed.recorded = [];
              ed.tick();
            }}
          >
            <CircleDot size={15} />
            {ed.recording ? "Finish recording" : "Record steps"}
          </button>
          <p>
            {ed.recording
              ? "Choose actions below to apply and record them."
              : "Choose steps to build a recipe. Preview it on a copy."}
          </p>
          <div className="stepBtns">
            {steps.map((s) => (
              <button
                key={s}
                onClick={() => {
                  P("");
                  if (ed.recording)
                    ed.run(async () => {
                      await run([s]);
                      B([...plan, s]);
                    });
                  else B([...plan, s]);
                }}
              >
                {s}
              </button>
            ))}
          </div>
          {plan.includes("Watermark") && (
            <input
              placeholder="Watermark text"
              value={param}
              onChange={(e) => V(e.target.value)}
            />
          )}
          {plan.length > 0 && (
            <>
              <input
                placeholder="Recipe name"
                aria-label="Recipe name"
                value={name}
                onChange={(e) => N(e.target.value)}
              />
              {plan.map((step, i) => (
                <div className="row" key={i}>
                  {i + 1}. {step}
                  <span className="grow" />
                  <Icon
                    title="Remove step"
                    icon={Trash2}
                    onClick={() => B(plan.filter((_, j) => j !== i))}
                  />
                </div>
              ))}
              {preview && (
                <img alt="Preview" className="markPreview" src={preview} />
              )}
              <div className="row">
                <button
                  className="outline grow"
                  onClick={() => ed.run(() => run(plan, true))}
                >
                  Preview
                </button>
                <button
                  className="primary grow"
                  onClick={() => ed.run(() => run(plan))}
                >
                  Run
                </button>
              </div>
              <button
                className="outline"
                onClick={() =>
                  ed.run(async () => {
                    const r = recipe.parse({ name, steps: plan, version: 1 });
                    ed.patch({ recipes: [...ed.suite.recipes, r] });
                    B([]);
                    P("");
                    ed.recording = false;
                  })
                }
              >
                Save to project
              </button>
            </>
          )}
          <label className="importBtn">
            Import recipe or SKILL.md
            <input
              type="file"
              hidden
              accept=".md,.json"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f)
                  ed.run(async () => {
                    if (f.size > 64000)
                      throw Error("Choose a small instruction or recipe file");
                    const raw = await f.text();
                    let payload;
                    try {
                      payload = f.name.toLowerCase().endsWith(".md")
                        ? {
                            name: f.name.slice(0, 80),
                            author: "Imported",
                            steps: [],
                            version: 1,
                            instructions: raw,
                          }
                        : JSON.parse(raw);
                    } catch {
                      throw Error("This file is not a JSON recipe");
                    }
                    const result = recipe.safeParse(payload);
                    if (!result.success) {
                      ed.toast(
                        "Unsupported recipe · Check the version, size and steps",
                      );
                      return;
                    }
                    I(result.data);
                  });
                e.target.value = "";
              }}
            />
          </label>
          {input && (
            <Dialog title={input.name} close={() => I(undefined)}>
              <p>
                {input.author} ·{" "}
                {input.instructions
                  ? "Instructions only. Scripts and external tools are unsupported."
                  : "Page and selected layer · " + input.steps.join(" → ")}
              </p>
              <p className="reviewText">{input.instructions}</p>
              <button
                className="primary"
                onClick={() => {
                  ed.patch({ recipes: [...ed.suite.recipes, input] });
                  I(undefined);
                }}
              >
                Add to project
              </button>
            </Dialog>
          )}
          {ed.suite.recipes.map((r, i) => (
            <div className="row" key={i}>
              <button
                className="grow"
                onClick={() => {
                  if (r.instructions) {
                    navigator.clipboard
                      .writeText(r.instructions)
                      .then(() =>
                        ed.toast("Instructions copied for your AI client"),
                      );
                    return;
                  }
                  B(r.steps);
                  N(r.name);
                  P("");
                }}
              >
                {r.instructions ? "Copy " : ""}
                {r.name}
              </button>
              <Icon
                icon={Download}
                title="Export recipe"
                onClick={() =>
                  saveBlob(
                    new Blob([JSON.stringify(r, null, 2)]),
                    "recipe.json",
                  )
                }
              />
              <Icon
                icon={Trash2}
                title="Remove recipe"
                onClick={() =>
                  ed.patch({ recipes: ed.suite.recipes.filter((v) => v !== r) })
                }
              />
            </div>
          ))}
        </>
      )}
    </>
  );
}
const sizes = [
  [1080, 1080],
  [1080, 1350],
  [1080, 1920],
  [1600, 900],
  [1280, 720],
  [1500, 500],
];
function Variants({ ed }: { ed: Editor }) {
  const [which, W] = useState([0, 2]),
    [mode, M] = useState("Fit");
  async function create(download: boolean) {
    const before = ed.state,
      pages = before.pages.slice(),
      files: Record<string, Uint8Array> = {};
    for (const i of which) {
      const [w, h] = sizes[i],
        name = w + " × " + h,
        sc = await stage(ed.page);
      sc.getObjects().forEach((o: Layer) => {
        const k = (o.backdrop || mode === "Fill" ? Math.max : Math.min)(
          w / ed.w,
          h / ed.h,
        );
        const pt = o.getCenterPoint();
        o.set({ scaleX: o.scaleX * k, scaleY: o.scaleY * k });
        o.setPositionByOrigin(
          new Point(
            w / 2 + (pt.x - ed.w / 2) * k,
            h / 2 + (pt.y - ed.h / 2) * k,
          ),
          "center",
          "center",
        );
        o.setCoords();
      });
      const page = { id: uid(), w, h, json: sc.toObject(), name };
      if (download) {
        const png = await renderPage(page, Math.max(w, h));
        files[name + ".png"] = Uint8Array.from(atob(png.split(",")[1]), (c) =>
          c.charCodeAt(0),
        );
      } else pages.push(page);
      await sc.dispose();
    }
    if (download) await downloadBatch(files, ed.title);
    else {
      await ed.restore({ ...before, pages, index: before.pages.length }, true);
      ed.commit(before);
    }
  }
  return (
    <>
      <Options value={mode} set={M} items={["Fit", "Fill"]} />
      {sizes.map(([w, h], i) => (
        <label key={i}>
          <input
            type="checkbox"
            checked={which.includes(i)}
            onChange={() =>
              W(
                which.includes(i)
                  ? which.filter((v) => v !== i)
                  : [...which, i],
              )
            }
          />{" "}
          {w} × {h}
        </label>
      ))}
      <button
        className="wide primary"
        disabled={!which.length}
        onClick={() => ed.run(() => create(false))}
      >
        Add editable pages
      </button>
      <button
        className="outline"
        disabled={!which.length}
        onClick={() => ed.run(() => create(true))}
      >
        Download PNG set
      </button>
    </>
  );
}

export function Recovery({ ed, close }: { ed: Editor; close: () => void }) {
  const [data, D] = useState<string>();
  useEffect(() => {
    checkpoint("read")
      .then(D)
      .catch(() => ed.toast("Browser storage unavailable"));
  }, []);
  return (
    <Dialog title="Local recovery" close={close}>
      <p>
        Aurora normally keeps your work in memory. Enable one automatic
        checkpoint for this session on this device. The latest edit replaces the
        previous checkpoint, including across tabs.
      </p>
      <label>
        <input
          type="checkbox"
          checked={ed.recovery}
          onChange={() => {
            ed.recovery = !ed.recovery;
            ed.mark();
          }}
        />{" "}
        Save a recovery copy in this browser
      </label>
      {data && (
        <>
          <p>Recovery copy · {(new Blob([data]).size / 1e6).toFixed(2)} MB</p>
          <button
            className="primary"
            onClick={() => {
              close();
              ed.run(async () => {
                await ed.open(new File([data], "recovered.aurora"));
                ed.mark();
              });
            }}
          >
            Restore copy
          </button>
        </>
      )}
      <button
        className="outline"
        onClick={() => {
          ed.recovery = false;
          ed.mark();
          checkpoint("clear").then(() => {
            D(undefined);
            ed.toast("Recovery copy deleted");
          });
        }}
      >
        Disable and delete recovery copy
      </button>
    </Dialog>
  );
}

import { useEffect, useState } from "react";
import {
  FabricImage,
  FabricText,
  IText,
  Group,
  StaticCanvas,
  FabricObject,
} from "fabric";
import { FileUp, RotateCcw, Trash2, Check } from "lucide-react";
import { z } from "zod";
import { Editor, Layer, type Page, dataURL, saveBlob } from "./editor";
import { uid } from "./project";
import { stage } from "./render";
import { Options, Slider, Swatch, Icon } from "./controls";

const schema = z.object({
  text: z.string().max(200),
  color: z.string().regex(/^#[\da-f]{6}$/i),
  opacity: z.number().min(0).max(100),
  size: z.number().min(1).max(25),
  margin: z.number().min(0).max(20),
  angle: z.number().min(-90).max(90),
  spacing: z.number().min(2).max(60),
  position: z.number().int().min(0).max(8),
  tiled: z.boolean(),
  stagger: z.boolean(),
  logo: z
    .string()
    .regex(/^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/)
    .optional(),
});
export type Mark = z.infer<typeof schema>;
export const defaultMark: Mark = {
  text: "© Studio",
  color: "#000000",
  opacity: 60,
  size: 5,
  margin: 4,
  position: 8,
  angle: 0,
  tiled: false,
  spacing: 14,
  stagger: true,
};
const positions = [
  "Top left",
  "Top centre",
  "Top right",
  "Middle left",
  "Centre",
  "Middle right",
  "Bottom left",
  "Bottom centre",
  "Bottom right",
];
function withoutMarks(p: Page): Page {
  const objects = p.json.objects.filter(
    (o: { role?: string }) => o.role !== "watermark",
  );
  return { ...p, json: { ...p.json, objects }, thumb: undefined };
}
export async function stampCanvas(
  sc: StaticCanvas,
  w: number,
  h: number,
  input: Mark,
) {
  const mark = await createMark(w, h, input);
  sc.remove(
    ...sc.getObjects().filter((o) => (o as Layer).role === "watermark"),
  );
  sc.add(mark);
}
async function createMark(w: number, h: number, input: Mark) {
  const m = schema.parse(input);
  if (!m.logo && !m.text.trim())
    throw Error("Enter some text or choose a logo.");
  const unit = Math.min(w, h) / 100,
    height = unit * m.size;
  const image = m.logo ? await FabricImage.fromURL(m.logo) : null;
  const options = {
    fontFamily: "Inter",
    fontSize: height,
    fontWeight: 600,
    fill: m.color,
    strokeWidth: 0,
  };
  const element = () => {
    if (image) return new FabricImage(image.getElement());
    return m.tiled
      ? new FabricText(m.text.trim(), options)
      : new IText(m.text.trim(), options);
  };
  const base = element();
  if (image) base.scaleToHeight(height);
  const angle = (m.angle * Math.PI) / 180,
    cos = Math.cos(angle),
    sin = Math.sin(angle);
  const bw = base.getScaledWidth(),
    bh = base.getScaledHeight(),
    mw = Math.abs(bw * cos) + Math.abs(bh * sin),
    mh = Math.abs(bw * sin) + Math.abs(bh * cos);
  const margin = unit * m.margin;
  let mark: FabricObject;
  if (!m.tiled) {
    const scale = Math.min(1, (w - 2 * margin) / mw, (h - 2 * margin) / mh);
    const dx = margin + (mw * scale) / 2,
      dy = margin + (mh * scale) / 2;
    base.scale(base.scaleX * scale);
    base.set({
      left: [dx, w / 2, w - dx][m.position % 3],
      top: [dy, h / 2, h - dy][Math.floor(m.position / 3)],
      angle: m.angle,
    });
    mark = base;
  } else {
    // Place a staggered grid in the mark's own axes. Transform each centre
    // into page coordinates so changing the angle rotates the entire pattern.
    const factor = Math.min(1, (w * 0.68) / bw, (h * 0.68) / bh);
    const sx = w * Math.abs(cos) + h * Math.abs(sin),
      sy = h * Math.abs(cos) + w * Math.abs(sin);
    const gap = unit * m.spacing;
    let dx = bw * factor + gap,
      dy = bh * factor + gap;
    const density = Math.max(1, Math.sqrt((w * h) / (dx * dy * 190)));
    dx *= density;
    dy *= density;
    const tiles: FabricObject[] = [];
    const rows = Math.ceil((sy + bh * factor) / (2 * dy)),
      cols = Math.ceil((sx + bw * factor) / (2 * dx)) + 1;
    for (let j = -rows; j <= rows; j++) {
      const v = j * dy;
      // Restrict columns to the visible interval, even on very wide canvases.
      let lo = -cols,
        hi = cols;
      const shift = m.stagger && j % 2 !== 0 ? 0.5 : 0;
      function clip(d: number, offset: number, limit: number) {
        if (Math.abs(d) < 1e-8) {
          if (Math.abs(offset) > limit) hi = lo - 1;
          return;
        }
        const a = (-limit - offset) / d - shift,
          b = (limit - offset) / d - shift;
        lo = Math.max(lo, Math.ceil(Math.min(a, b)));
        hi = Math.min(hi, Math.floor(Math.max(a, b)));
      }
      clip(dx * cos, -v * sin, (w + mw * factor) / 2);
      clip(dx * sin, v * cos, (h + mh * factor) / 2);
      for (let i = lo; i <= hi; i++) {
        const u = (i + shift) * dx;
        const tile = element();
        tile.scale(base.scaleX * factor);
        tile.set({
          left: w / 2 + u * cos - v * sin,
          top: h / 2 + u * sin + v * cos,
          angle: m.angle,
        });
        tiles.push(tile);
      }
    }
    mark = new Group(tiles, {
      selectable: false,
      evented: false,
      objectCaching: false,
    });
  }
  mark.set({
    name: m.tiled ? "Watermark pattern" : "Watermark",
    role: "watermark",
    uid: uid(),
    opacity: m.opacity / 100,
    watermark: m,
  });
  return mark;
}
async function batch(files: Record<string, Uint8Array>, name: string) {
  const entries = Object.values(files);
  if (!entries.length) throw Error("No visible, unlocked pages to export.");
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
async function changeWatermarks(
  ed: Editor,
  m: Mark | null,
  all: boolean,
  output = false,
) {
  const before = ed.state,
    pages = before.pages.slice(),
    files: Record<string, Uint8Array> = {};
  let changed = 0;
  for (const [i, p] of before.pages.entries()) {
    if (all ? p.hidden || p.locked : i !== before.index) continue;
    const page = withoutMarks(p);
    if (!m && page.json.objects.length === p.json.objects.length) continue;
    changed++;
    // Preserve all other layers verbatim. Only an export needs to render every page.
    if (!output) {
      if (m) {
        const mark = await createMark(p.w, p.h, m);
        page.json.objects.push(mark.toObject());
        mark.dispose();
      }
      pages[i] = page;
      continue;
    }
    const sc = await stage(page);
    try {
      if (m) sc.add(await createMark(p.w, p.h, m));
      const raw = sc.toDataURL({ format: "png", multiplier: 1 }).split(",")[1];
      files["Page-" + (i + 1) + ".png"] = Uint8Array.from(atob(raw), (ch) =>
        ch.charCodeAt(0),
      );
    } finally {
      await sc.dispose();
    }
  }
  if (!changed)
    throw Error(
      m
        ? "No visible, unlocked pages found."
        : "No watermarks on the selected pages.",
    );
  if (output) {
    await batch(files, ed.title);
    return changed === 1
      ? "Marked PNG downloaded"
      : changed + " marked PNGs downloaded";
  }
  await ed.restore({ ...before, pages });
  ed.commit(before);
  return (
    (m ? "Watermark applied" : "Watermark removed") +
    (all ? " · " + changed + " of " + pages.length + " pages" : "")
  );
}
export function Watermark({ ed }: { ed: Editor }) {
  const original = ed.items.find((o) => o.role === "watermark");
  const [m, M] = useState<Mark>(() => ({
    ...defaultMark,
    text:
      ed.title === "Untitled design"
        ? defaultMark.text
        : "© " + ed.title.slice(0, 190),
  }));
  const [status, report] = useState("");
  const [all, A] = useState(false),
    [output, O] = useState(false),
    [preview, P] = useState("");
  const update = (v: Partial<Mark>) => M((prev) => ({ ...prev, ...v }));
  useEffect(() => {
    const parsed = schema.safeParse(original?.watermark);
    if (parsed.success) {
      const existing = parsed.data;
      if (original instanceof IText) existing.text = original.text;
      M(existing);
    }
  }, [original]);
  const valid = !!m.logo || !!m.text.trim();
  useEffect(() => {
    let live = true;
    const page = ed.page;
    const timer = setTimeout(async () => {
      let sc: StaticCanvas | undefined;
      try {
        sc = await stage(
          withoutMarks(page),
          Math.min(600 / page.w, 360 / page.h),
        );
        if (!live) return;
        if (valid) sc.add(await createMark(page.w, page.h, m));
        if (live) P(sc.toDataURL({ format: "png", multiplier: 1 }));
      } catch {
        if (live) {
          P("");
          report("Could not preview this watermark.");
        }
      } finally {
        await sc?.dispose();
      }
    }, 65);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [m, ed.page, valid]);
  useEffect(() => {
    if (!status) return;
    const timer = window.setTimeout(() => report(""), 3100);
    return () => clearTimeout(timer);
  }, [status]);
  useEffect(() => report(""), [ed.index, ed.projectKey]);
  function apply(input: Mark | null) {
    ed.run(async () => {
      try {
        report(await changeWatermarks(ed, input, all, output));
      } catch (err) {
        report(
          err instanceof Error ? err.message : "Could not apply watermark.",
        );
      }
    });
  }
  function choose(tiled: boolean) {
    if (tiled === m.tiled) return;
    update({ tiled, angle: tiled ? -30 : 0, opacity: tiled ? 18 : 60 });
  }
  async function logo(f?: File) {
    if (!f) return;
    try {
      if (!/^image\/(png|jpeg|webp)$/.test(f.type)) throw Error();
      const src = await dataURL(f);
      const image = await FabricImage.fromURL(src);
      image.dispose();
      update({
        logo: src,
        size: !m.logo && m.size === defaultMark.size ? 10 : m.size,
      });
    } catch {
      report("Choose a PNG, JPEG or WebP logo.");
    }
  }
  return (
    <div className="waterTool">
      <div className="markPreview">
        {preview && <img alt="Watermark preview" src={preview} />}
      </div>
      <Options
        items={["Single", "Repeat"]}
        value={m.tiled ? "Repeat" : "Single"}
        set={(v) => choose(v === "Repeat")}
      />
      <div className="row">
        {m.logo ? (
          <>
            <img className="logoSample" alt="Logo" src={m.logo} />
            <button
              className="outline grow"
              onClick={() => update({ logo: undefined })}
            >
              Use text
            </button>
          </>
        ) : (
          <>
            <input
              className="grow"
              aria-label="Watermark text"
              placeholder="Watermark text"
              maxLength={200}
              value={m.text}
              onChange={(e) => update({ text: e.target.value })}
            />
            <Swatch
              title="Watermark colour"
              color={m.color}
              set={(color) => update({ color })}
            />
          </>
        )}
        <label className="logoImport" title="Upload logo">
          <FileUp size={17} />
          <input
            type="file"
            aria-label="Upload logo"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              void logo(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      {m.tiled ? (
        <div className="patternOptions">
          <Slider
            title="Spacing"
            min={2}
            max={60}
            suffix="%"
            value={m.spacing}
            set={(spacing) => update({ spacing })}
          />
          <label>
            <input
              type="checkbox"
              checked={m.stagger}
              onChange={(e) => update({ stagger: e.target.checked })}
            />{" "}
            Stagger rows
          </label>
        </div>
      ) : (
        <div className="markPlacement">
          <div className="markPositions">
            {positions.map((name, i) => (
              <button
                key={name}
                title={name}
                aria-label={name}
                aria-pressed={m.position === i}
                onClick={() => update({ position: i })}
              >
                {m.position === i ? <Check size={14} /> : <i />}
              </button>
            ))}
          </div>
          <div>
            <b>{positions[m.position]}</b>
            <Slider
              title="Margin"
              max={20}
              suffix="%"
              value={m.margin}
              set={(margin) => update({ margin })}
            />
          </div>
        </div>
      )}
      <Slider
        title="Size"
        min={1}
        max={25}
        suffix="%"
        value={m.size}
        set={(size) => update({ size })}
      />
      <Slider
        title="Opacity"
        min={1}
        suffix="%"
        value={m.opacity}
        set={(opacity) => update({ opacity })}
      />
      <Slider
        title="Angle"
        min={-90}
        max={90}
        suffix="°"
        value={m.angle}
        set={(angle) => update({ angle })}
      />
      <div className="markFooter">
        <div className="markOptions">
          <label title="Applies to visible, unlocked pages">
            <input
              type="checkbox"
              checked={all}
              onChange={(e) => A(e.target.checked)}
            />{" "}
            All pages
          </label>
          <label data-tip="Download a marked copy and leave the design unchanged.">
            <input
              type="checkbox"
              checked={output}
              onChange={(e) => O(e.target.checked)}
            />{" "}
            Export only
          </label>
        </div>
        <div className="row markApply">
          <button
            className="primary grow"
            disabled={!valid}
            onClick={() => apply(m)}
          >
            {output
              ? all
                ? "Export marked PNGs"
                : "Export marked PNG"
              : original
                ? "Update watermark"
                : "Add watermark"}
          </button>
          <Icon
            title="Reset settings"
            icon={RotateCcw}
            onClick={() => M(defaultMark)}
          />
          <Icon
            disabled={output || (!original && !all)}
            title={all ? "Remove from all pages" : "Remove from current page"}
            icon={Trash2}
            onClick={() => apply(null)}
          />
        </div>
        <div className="markStatus" role="status">
          {status || (!valid ? "Enter some text or upload a logo." : "")}
        </div>
      </div>
    </div>
  );
}

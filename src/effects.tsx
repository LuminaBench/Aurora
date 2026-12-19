import { useMemo } from "react";
import { FabricImage, filters, IText, Shadow } from "fabric";
import type { Editor, Layer } from "./editor";
import { Slider, Swatch } from "./controls";
import { z } from "zod";

const neutral = new filters.ColorMatrix().matrix;
const looks = {
  Original: neutral,
  Mono: [
    0.21, 0.72, 0.07, 0, 0, 0.21, 0.72, 0.07, 0, 0, 0.21, 0.72, 0.07, 0, 0, 0,
    0, 0, 1, 0,
  ],
  Fade: new filters.Vintage().matrix,
  Sepia: new filters.Sepia().matrix,
  Amber: [
    1.08, 0.03, 0, 0, 0.04, 0, 1, 0.02, 0, 0, 0, 0, 0.86, 0, 0.02, 0, 0, 0, 1,
    0,
  ],
  Ice: [
    0.84, 0, 0, 0, 0, 0, 0.97, 0.02, 0, 0.02, 0, 0.04, 1.1, 0, 0.02, 0, 0, 0, 1,
    0,
  ],
  Vivid: new filters.Polaroid().matrix,
  Umber: new filters.Brownie().matrix,
};
type Look = keyof typeof looks;
const names = Object.keys(looks) as Look[];
const photoSchema = z.object({
  name: z.enum(names),
  amount: z.int().min(0).max(100),
});
function filter(name: Look, amount = 100) {
  const matrix = neutral.map(
    (v, i) => v + ((looks[name][i] - v) * amount) / 100,
  ) as typeof neutral;
  return new filters.ColorMatrix({ matrix, colorsOnly: true });
}

// Generate small previews once from the original, independent of the crop,
// current filter and canvas zoom. Never alter the source pixels.
function previewLooks(source: FabricImage["_originalElement"]) {
  const canvas = document.createElement("canvas");
  canvas.width = 112;
  canvas.height = 76;
  const ctx = canvas.getContext("2d")!;
  const w = source.width,
    h = source.height;
  const ratio = Math.max(112 / w, 76 / h);
  ctx.drawImage(
    source,
    (112 - w * ratio) / 2,
    (76 - h * ratio) / 2,
    w * ratio,
    h * ratio,
  );
  const preview = new FabricImage(canvas);
  try {
    return names.map((name) => {
      preview.applyFilters([filter(name)]);
      return (preview.getElement() as HTMLCanvasElement).toDataURL();
    });
  } finally {
    preview.dispose();
  }
}
export function PhotoLooks({ ed, o }: { ed: Editor; o: FabricImage }) {
  const thumbs = useMemo(
    () => previewLooks(o._originalElement),
    [o._originalElement],
  );
  const { name, amount } = photoSchema.safeParse((o as Layer).photoLook)
    .data ?? { name: "Original", amount: 100 };
  function change(next: Look, strength: number, merge = false) {
    const before = ed.state;
    o.filters = o.filters.filter((f) => f.type !== "ColorMatrix");
    if (next !== "Original") o.filters.push(filter(next, strength));
    o.set({
      photoLook:
        next === "Original" ? undefined : { name: next, amount: strength },
    });
    o.applyFilters();
    o.group?.set("dirty", true);
    ed.commit(before, merge ? "look-" + ed.active?.uid : "");
  }
  return (
    <div className="photoLooks">
      <b>Photo filters</b>
      <div className="lookGrid">
        {names.map((n, i) => (
          <button
            aria-label={n + " filter"}
            aria-pressed={n === name}
            key={n}
            onClick={() => change(n, 100)}
          >
            <img src={thumbs[i]} alt="" />
            {n}
          </button>
        ))}
      </div>
      <Slider
        title="Filter strength"
        suffix="%"
        value={amount}
        disabled={name === "Original"}
        set={(v) => change(name, v, true)}
      />
    </div>
  );
}

const effects = [
  "None",
  "Outline",
  "Shadow",
  "Lift",
  "Glow",
  "Highlight",
] as const;
const textSchema = z.object({
  name: z.enum(effects),
  amount: z.int().min(1).max(100),
  color: z.string().regex(/^#[a-f\d]{6}$/i),
});
type Effect = z.infer<typeof textSchema>;
export function TextEffects({ ed, t }: { ed: Editor; t: IText }) {
  const state: Effect = textSchema.safeParse((t as Layer).typeEffect).data ?? {
    name: "None",
    amount: 50,
    color: "#8463fa",
  };
  function apply(next: Effect, merge = false) {
    const { name, amount, color } = next;
    const d = Math.max(1, (t.fontSize * amount) / 500);
    const outline = name === "Outline";
    const shadow =
      name === "Shadow"
        ? new Shadow({ color, offsetX: d, offsetY: d })
        : name === "Lift"
          ? new Shadow({ color, blur: d * 2, offsetY: d * 0.7 })
          : name === "Glow"
            ? new Shadow({ color, blur: d * 3 })
            : null;
    t.set({
      shadow,
      stroke: outline ? color : null,
      strokeWidth: outline ? d : 0,
      strokeLineJoin: "round",
      paintFirst: "stroke",
      textBackgroundColor: name === "Highlight" ? color : "",
      typeEffect: name === "None" ? undefined : next,
    });
    t.setCoords();
    ed.commit(ed.state, merge ? "effect-" + ed.active?.uid : "");
  }
  return (
    <>
      <b>Text effects</b>
      <div className="effectGrid">
        {effects.map((name) => (
          <button
            key={name}
            aria-pressed={name === state.name}
            onClick={() => apply({ ...state, name })}
          >
            <span data-kind={name} aria-hidden="true">
              Aa
            </span>
            {name}
          </button>
        ))}
      </div>
      <div className="row">
        Effect colour
        <span className="grow" />
        <Swatch
          title="Effect colour"
          color={state.color}
          set={(color) =>
            apply(
              {
                ...state,
                color,
                name: state.name === "None" ? "Outline" : state.name,
              },
              true,
            )
          }
        />
      </div>
      <Slider
        title="Effect size"
        disabled={state.name === "None" || state.name === "Highlight"}
        value={state.amount}
        min={1}
        set={(amount) => apply({ ...state, amount }, true)}
      />
    </>
  );
}

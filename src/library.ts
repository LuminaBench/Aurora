import { layouts, buildLayout, Layout } from "./layouts";
import { collection } from "./collection";
import { motifs } from "./motifs";
import {
  FabricImage,
  FabricObject,
  IText,
  Path,
  Rect,
  StaticCanvas,
} from "fabric";
import { artwork } from "./art";
import files from "./fonts.json";
export const fonts: Record<string, string> = files;
export const families = Object.keys(fonts).sort();
const loading = new Map<string, Promise<void>>();
export async function registerFont(name: string, src: string) {
  if (!name.startsWith("Custom ")) throw Error("Invalid font");
  const face = await new FontFace(name, "url(" + src + ")").load();
  document.fonts.add(face);
  fonts[name] = src;
  loading.set(name, Promise.resolve());
  if (!families.includes(name)) families.unshift(name);
}
export function loadFont(name: string) {
  if (!fonts[name] || !Object.hasOwn(fonts, name)) return Promise.resolve();
  if (!loading.has(name))
    loading.set(
      name,
      (async () => {
        const face = new FontFace(name, "url(./fonts/" + fonts[name] + ")", {
          weight: ["Inter", "Manrope"].includes(name) ? "100 900" : "400",
        });
        document.fonts.add(await face.load());
      })(),
    );
  return loading.get(name)!;
}
export function label(
  text: string,
  fontFamily: string,
  fontSize: number,
  left: number,
  top: number,
  fill: string,
  charSpacing = 0,
  fontWeight = 400,
) {
  return new IText(text, {
    left,
    top,
    fontFamily,
    fontSize,
    fill,
    charSpacing,
    fontWeight,
    textAlign: "center",
    strokeWidth: 0,
  });
}
const heroInk = "#16142e";
const originals = [
  [
    "Flux",
    "Poster",
    "FLUX",
    "Anton",
    466,
    "#121212",
    "DESIGN WEEK    /    2027",
  ],
  [
    "Solstice",
    "Social",
    "Solstice",
    "DM Serif Display",
    292,
    "#db3711",
    "JUNE   21    •    SUMMER EDITION",
  ],
  [
    "Bloom",
    "Social",
    "Bloom",
    "Shrikhand",
    267,
    "#ffffff",
    "THE FLOWER MARKET",
  ],
  [
    "Orbit",
    "Music",
    "ORBIT",
    "Space Grotesk",
    310,
    "#160d32",
    "LIVE  •  IN CONCERT",
  ],
  [
    "Tide",
    "Poster",
    "High Tide",
    "Instrument Serif",
    338,
    "#154acb",
    "SURF CLUB   /   BY THE SEA",
  ],
  [
    "Haze",
    "Social",
    "aura",
    "Italiana",
    425,
    "#151029",
    "C R E A T I V E   S T U D I O",
  ],
  ["Alpine", "Poster", "Alpine", "Bodoni Moda", 290, heroInk, "A FIELD GUIDE"],
  [
    "Forma",
    "Social",
    "forma",
    "Archivo Black",
    308,
    "#101425",
    "STUDIO COLLECTION",
  ],
  ["Sunday", "Music", "Sunday", "Lobster", 345, "#962c08", "GARDEN SESSIONS"],
  [
    "Mono",
    "Poster",
    "TYPE",
    "Bebas Neue",
    471,
    "#101012",
    "VOLUME   01   /  24",
  ],
  [
    "Afterglow",
    "Music",
    "Afterglow",
    "Instrument Serif",
    288,
    heroInk,
    "AMBIENT SESSIONS",
  ],
] as const;
export const templates = [
  layouts[0],
  originals[10],
  layouts[1],
  collection[0],
  layouts[2],
  originals[0],
  layouts[4],
  collection[1],
  layouts[3],
  originals[4],
  layouts[5],
  collection[2],
  layouts[9],
  layouts[6],
  layouts[7],
  collection[3],
  layouts[8],
  layouts[10],
  layouts[11],
  ...collection.slice(4, 8),
  ...layouts.slice(12),
  ...collection.slice(8),
  ...originals.filter((_, i) => ![0, 4, 10].includes(i)),
];
export type Template = Layout | (typeof originals)[number];
export function templateSize(t: Template): [number, number] {
  return typeof t[3] === "number" ? [t[3], t[4]] : [1600, 900];
}
export async function compose(t: Template) {
  if (t.length === 5) {
    await Promise.all(["Inter", "Instrument Serif", "Anton"].map(loadFont));
    return buildLayout(t);
  }
  const [id, , title, font, size, color, caption] = t;
  await Promise.all([font, "Inter"].map(loadFont));
  const { src, left: artX, top: artY } = artwork(id);
  const bg = await FabricImage.fromURL(src);
  bg.set({
    left: artX,
    top: artY,
    perPixelTargetFind: true,
    name: "Illustration",
  });
  const hero = ["Afterglow", "Alpine"].includes(id),
    left = ["Flux", "Mono"].includes(id);
  const x = left ? 416 : hero ? 394 : 800;
  const heading = label(
    title,
    font,
    size,
    x,
    hero ? 410 : id === "Solstice" ? 240 : id === "Tide" ? 343 : 450,
    color,
    -32,
  );
  if (left) heading.scaleToWidth(639);
  if (hero) heading.scaleToWidth(675);
  const sub = label(
    caption,
    "Inter",
    hero ? 23 : 31,
    x,
    hero
      ? 584
      : left
        ? 772
        : id === "Tide"
          ? 101
          : id === "Solstice"
            ? 813
            : 760,
    color,
    hero ? 370 : 184,
    500,
  );
  const objects: FabricObject[] = [bg, heading, sub];
  if (hero) {
    const spark = new Path(
      "M0 -40 Q2 -4 32 0 Q2 4 0 40 Q-2 4 -32 0 Q-2 -4 0 -40 M33 -31 Q34 -20 43 -19 Q34 -18 33 -7 Q32 -18 23 -19 Q32 -20 33 -31",
      { fill: heroInk, left: x, top: 236, strokeWidth: 0 },
    );
    objects.push(
      spark,
      ...[100, 688].map(
        (left) =>
          new Rect({
            left,
            top: 584,
            width: 102,
            height: 1.6,
            fill: heroInk,
            strokeWidth: 0,
          }),
      ),
    );
  }
  return objects;
}
export async function preview(t: Template) {
  const [w, h] = templateSize(t),
    ratio = 640 / Math.max(w, h);
  const sc = new StaticCanvas(undefined, {
    width: Math.round(w * ratio),
    height: Math.round(h * ratio),
    enableRetinaScaling: false,
    renderOnAddRemove: false,
  });
  sc.backgroundColor = "#ffffff";
  sc.setZoom(ratio);
  sc.add(...(await compose(t)));
  sc.renderAll();
  const src = await new Promise<string>((ok, fail) =>
    sc
      .getElement()
      .toBlob(
        (b) =>
          b ? ok(URL.createObjectURL(b)) : fail(Error("Preview unavailable")),
        "image/jpeg",
        0.94,
      ),
  );
  await sc.dispose();
  return src;
}
export const shapes: Record<string, string> = {
  Rectangle: "M0 7H100V93H0Z",
  Rounded: "M20 7H80Q100 7 100 27V73Q100 93 80 93H20Q0 93 0 73V27Q0 7 20 7Z",
  Circle: "M50 0 A50 50 0 1 1 49.999 0Z",
  Triangle: "M50 0 100 95H0Z",
  Diamond: "M50 0 100 50 50 100 0 50Z",
  Oval: "M50 17 A50 33 0 1 1 49.999 17Z",
  Square: "M0 0H100V100H0Z",
  Pill: "M30 20H70A30 30 0 0 1 70 80H30A30 30 0 0 1 30 20Z",
  Line: "M0 48H100V52H0Z",
  Arrow: "M0 47H87L71 31H79L100 50 79 69H71L87 53H0Z",
  Dashed: "M0 47h19v6H0ZM27 47h19v6H27ZM54 47h19v6H54ZM81 47h19v6H81Z",
  Double: "M0 50 20 30H28L11 47H89L72 30H80L100 50 80 70H72L89 53H11L28 70H20Z",
  Heart:
    "M50 94C41 85 0 55 0 31C0 3 35 -5 50 20C65 -5 100 3 100 31C100 55 59 85 50 94Z",
  Sparkle: "M50 0Q53 47 100 50Q53 53 50 100Q47 53 0 50Q47 47 50 0Z",
  Bolt: "M56 0 10 59H43L29 100 91 37H56L75 0Z",
  Moon: "M85 81A46 46 0 1 1 49 5A44 44 0 0 0 85 81Z",
  Plus: "M34 0H66V34H100V66H66V100H34V66H0V34H34Z",
  Cross:
    "M0 21 21 0 50 29 79 0 100 21 71 50 100 79 79 100 50 71 21 100 0 79 29 50Z",
  Arch: "M5 100V45A45 45 0 0 1 95 45V100Z",
  Semicircle: "M0 75A50 50 0 0 1 100 75Z",
  Bubble: "M0 8H100V76H40L12 98 17 76H0Z",
  Chat: "M28 80L10 98 15 70A50 40 0 1 1 28 80Z",
  Cloud: "M20 80A20 20 0 0 1 18 40A29 29 0 0 1 74 35A23 23 0 1 1 76 80Z",
  Flag: "M0 15H100L78 50 100 85H0Z",
  BlockArrow: "M0 32H55V5L100 50 55 95V68H0Z",
  Up: "M33 100V45H5L50 0 95 45H67V100Z",
  Chevron: "M0 6H55L100 50 55 94H0L45 50Z",
  Trapezoid: "M20 15H80L100 85H0Z",
  Parallelogram: "M20 15H100L80 85H0Z",
  Drop: "M50 0Q11 40 11 62A39 38 0 1 0 89 62Q89 40 50 0Z",
  Check: "M0 50 13 36 38 63 86 10 100 24 38 92Z",
  Bookmark: "M13 0H87V100L50 75 13 100Z",
};
for (const n of [5, 6, 7, 8, 9, 10, 12, 14, 16, 20, 24, 32]) {
  for (const type of ["Star", "Burst", "Polygon"]) {
    const count = type === "Polygon" ? n : n * 2;
    shapes[type + " " + n] =
      Array.from({ length: count }, (_, i) => {
        const a = (i * 2 * Math.PI) / count,
          r =
            i % 2 === 0 || type === "Polygon" ? 50 : type === "Burst" ? 39 : 23;
        return (
          (i ? "L" : "M") +
          (50 + Math.sin(a) * r) +
          " " +
          (50 - Math.cos(a) * r)
        );
      }).join("") + "Z";
  }
}
Object.assign(shapes, motifs);
export function shape(name: string, fill: string, width: number) {
  const path = new Path(shapes[name], { fill, strokeWidth: 0 });
  path.scaleToWidth(width);
  path.set("name", name);
  return path;
}
export const palette = [
  "#000000",
  "#ffffff",
  "#9da0a8",
  "#ff455e",
  "#ff8e47",
  "#ffcf44",
  "#b5ec68",
  "#20ca89",
  "#2bcdde",
  "#417aff",
  "#8561fa",
  "#fc71ce",
];

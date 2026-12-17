import { z } from "zod";
import DOMPurify from "dompurify";
export const uid = () => crypto.randomUUID() as string;
export const modes = [
  "Design",
  "Notebook",
  "Board",
  "Slides",
  "Website",
  "Motion",
] as const;
export type Mode = (typeof modes)[number];
const s = z.string(),
  n = z.number(),
  id = s.min(1).max(100),
  color = s.regex(/^#[a-f0-9]{6}$/i);
export const imageSrc = s.regex(
  /^data:image\/(png|gif|jpeg|webp|avif);base64,[\w+/=]+$/i,
);
const media = s.regex(
  /^data:(audio|video)\/[\w.+-]+(;codecs=[\w.,-]+)?;base64,[\w+/=]+$/i,
);
const link = z.object({ from: id, stamp: s });
const ink = z.object({
  id,
  color: s.regex(/^#[a-f0-9]{6}([a-f0-9]{2})?$/i),
  width: n,
  points: z.array(z.tuple([n, n, n])),
});
const note = z.object({
  id,
  title: s,
  subject: s,
  section: s,
  body: s,
  paper: z.enum(["Plain", "Lined", "Dots", "Grid"]),
  drawing: z.array(ink),
  wave: z
    .object({ frequency: n.min(50).max(800), amplitude: n.min(0).max(1) })
    .optional(),
  composite: imageSrc.optional(),
  photo: imageSrc.optional(),
  source: s.optional(),
  audio: media.optional(),
  tags: s.default(""),
  files: z
    .array(z.object({ name: s, data: s.startsWith("data:") }))
    .default([]),
});
const card = z.object({
  id,
  q: s,
  a: s,
  due: n,
  interval: n,
  link: link.optional(),
});
const item = z.object({
  id,
  x: n,
  y: n,
  w: n,
  h: n,
  title: s,
  text: s,
  color,
  kind: z.enum(["Note", "Frame", "Task", "Topic"]),
  link: link.optional(),
  done: z.boolean().optional(),
  owner: s.optional(),
  due: s.optional(),
  photo: imageSrc.optional(),
});
const block = z.object({
  id,
  title: s,
  body: s,
  link: link.optional(),
  image: imageSrc.optional(),
  layout: z.enum(["Auto", "Left", "Right", "Full", "Inset"]).optional(),
  alt: s.optional(),
  action: s.optional(),
  href: s.optional(),
});
const website = z.object({
  style: z.enum(["Journal", "Studio", "Exhibit"]),
  brand: s,
  accent: color,
  heading: z.enum(["Theme", "Serif", "Sans", "Mono"]).optional(),
  sections: z.array(block).min(1),
  dark: z.boolean(),
  description: s,
});
const track = z.object({
  id,
  layer: id.optional(),
  name: s,
  kind: z.enum(["Video", "Audio", "Caption", "Layer", "Cue"]),
  start: n,
  end: n,
  offset: n,
  src: media.optional(),
  preset: s,
  x: n,
  y: n,
  zoom: n,
  volume: n,
  fadeIn: n.optional(),
  fadeOut: n.optional(),
  angle: n.optional(),
  opacity: n.optional(),
  muted: z.boolean(),
  ease: s,
  keys: z.array(
    z.object({ time: n, x: n, y: n, scale: n, angle: n, opacity: n }),
  ),
});
export const movie = z.object({
  duration: n.min(1).max(600),
  tracks: z.array(track),
});
const action = z.enum([
  "Watermark",
  "Frame",
  "Contrast",
  "Shadow",
  "Centre",
  "Round",
  "Outline",
  "Duplicate",
  "Front",
  "Fit image",
  "Greyscale",
  "Redact",
]);
export const recipe = z.object({
  name: s.trim().min(1).max(80),
  author: s.max(100).default("Local"),
  steps: z.array(action).max(32),
  instructions: s.max(16000).optional(),
  version: z.literal(1),
});
const schema = z.object({
  notes: z.array(note),
  cards: z.array(card),
  nodes: z.array(item),
  edges: z.array(z.object({ a: id, b: id, label: s })),
  strokes: z.array(ink),
  site: website,
  movies: z.record(id, movie),
  recipes: z.array(recipe),
  fonts: z.record(
    s.regex(/^Custom [a-zA-Z0-9 -]{1,64}$/),
    s.regex(/^data:font\/(woff2?|ttf|otf);base64,[a-zA-Z0-9+/=]+$/),
  ),
  theme: s,
  transition: s,
});
export type Suite = z.infer<typeof schema>;
export type Note = z.infer<typeof note>;
export type Card = z.infer<typeof card>;
export type Stroke = z.infer<typeof ink>;
export type NodeData = z.infer<typeof item>;
export type WebBlock = z.infer<typeof block>;
export type Site = z.infer<typeof website>;
export type Track = z.infer<typeof track>;
export type Recipe = z.infer<typeof recipe>;
export type Step = z.infer<typeof action>;
export type Link = z.infer<typeof link>;
export const steps = action.options;
export const clean = (str: string) =>
  DOMPurify.sanitize(str, {
    ALLOWED_TAGS:
      "p br hr h1 h2 h3 h4 ol ul li blockquote strong em u s mark pre code a table tbody tr td th div span img details summary".split(
        " ",
      ),
    ALLOWED_ATTR: ["href", "src", "alt", "colspan", "rowspan", "start"],
    FORBID_TAGS: ["svg", "style", "script"],
    ALLOW_DATA_ATTR: true,
  });
DOMPurify.addHook("afterSanitizeAttributes", (el) => {
  if (
    el.nodeName === "IMG" &&
    !imageSrc.safeParse(el.getAttribute("src")).success
  )
    el.remove();
});
export const esc = (v: string) =>
  v
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
export function plain(str: string) {
  const t = document.createElement("template");
  t.innerHTML = clean(str.replace(/<\/(p|li|h\d|tr)>/gi, "$&\n"));
  return t.content.textContent?.trim() ?? "";
}
export function makeNote(
  title = "Untitled page",
  body = "",
  subject = "My notebook",
  section = "General",
): Note {
  return {
    id: uid(),
    title,
    body,
    subject,
    section,
    paper: "Plain",
    drawing: [],
    files: [],
    tags: "",
  };
}
export function stamp(page: Note) {
  const text = JSON.stringify([
    page.title,
    page.body,
    page.drawing,
    page.photo,
    page.wave,
  ]);
  let hash = 0;
  for (let i = 0; i < text.length; i++)
    hash = (Math.imul(hash, 31) + text.charCodeAt(i)) | 0;
  return hash.toString(36);
}
export const linkTo = (p: Note) => ({ from: p.id, stamp: stamp(p) });
export function newSuite(): Suite {
  return {
    notes: [],
    nodes: [],
    edges: [],
    strokes: [],
    cards: [],
    recipes: [],
    movies: {},
    fonts: {},
    theme: "Midnight",
    transition: "Fade",
    site: {
      style: "Journal",
      brand: "Field Notes",
      description: "An independent journal of landscape and light.",
      accent: "#b34725",
      dark: false,
      sections: [
        {
          id: "example-main",
          title: "The blue hour",
          body: "A field journal of light, landscape and the moments between day and night.",
          action: "Explore the series",
          href: "#section-2",
        },
        {
          id: "example-alpine",
          title: "On the horizon",
          body: "The last light on a ridge can last only a few seconds. I keep the camera still and wait for the shadows to draw the shapes of the hills.",
        },
        {
          id: uid(),
          title: "Behind the lens",
          body: "A collection of studies in colour, shot from the same hillside at different points in the year.",
        },
      ],
    },
  };
}
export const parseSuite = (raw: unknown) => schema.parse(raw);
export function pack(raw: unknown) {
  const values: string[] = [],
    index = new Map<string, number>();
  const data = JSON.stringify(raw, (_, v) => {
    if (typeof v !== "string" || v.length < 512 || !v.startsWith("data:"))
      return v;
    if (!index.has(v)) {
      index.set(v, values.length);
      values.push(v);
    }
    return { __auroraAsset: index.get(v) };
  });
  return data.slice(0, -1) + ',"assets":' + JSON.stringify(values) + "}";
}
export function unpack(data: string) {
  const raw = JSON.parse(data);
  if (raw.version !== 2) return raw;
  const assets = raw.assets;
  if (
    !Array.isArray(assets) ||
    assets.some((v) => typeof v !== "string" || !v.startsWith("data:"))
  )
    throw Error("Invalid project assets");
  delete raw.assets;
  const expand = (o: any) => {
    if (!o || typeof o !== "object") return;
    for (const [key, value] of Object.entries(o) as [string, any][]) {
      if (["__proto__", "constructor", "prototype"].includes(key))
        throw Error("Unsupported project property");
      if (
        value &&
        typeof value === "object" &&
        Object.hasOwn(value, "__auroraAsset")
      ) {
        const idx = value.__auroraAsset;
        if (!Number.isInteger(idx) || !assets[idx])
          throw Error("Missing project media");
        o[key] = assets[idx];
      } else expand(value);
    }
  };
  expand(raw);
  return raw;
}

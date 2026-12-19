import { z } from "zod";
import {
  type Movie,
  type Clip,
  type Motion,
  FPS,
  type MovieAsset,
  type Pose,
} from "./movie-types";
import { uid } from "./project";

export const limit = 5 * 60 * FPS;
export const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));
export const duration = (movie: Movie) =>
  movie.clips.reduce((n, c) => Math.max(n, c.start + c.length), 0);
export const clock = (f: number) =>
  [Math.floor(f / 1800), Math.floor(f / 30) % 60, Math.floor(f) % 30]
    .map((v) => String(v).padStart(2, "0"))
    .join(":");
export const motions: Motion[] = [
  "Still",
  "Rise",
  "Pop",
  "Zoom",
  "Pan",
  "Slide",
  "Spin",
];
export const basePose: Pose = { x: 0, y: 0, zoom: 1, angle: 0, opacity: 1 };
export const poseOf = ({ x, y, zoom, angle, opacity }: Pose) => ({
  x,
  y,
  zoom,
  angle,
  opacity,
});
export const createClip = (attrs: Partial<Clip>): Clip => ({
  id: uid(),
  kind: "page",
  name: "Scene",
  start: 0,
  length: 120,
  offset: 0,
  rate: 1,
  lane: 0,
  ...basePose,
  muted: false,
  hidden: false,
  locked: false,
  volume: 1,
  fadeIn: 0,
  fadeOut: 0,
  fit: "contain",
  motion: "Still",
  keys: [],
  ...attrs,
});
export function newMovie(width: number, height: number): Movie {
  return {
    width,
    height,
    background: "#101018",
    assets: [],
    clips: [],
    markers: [],
  };
}
export const endOfMain = (m: Movie) =>
  Math.max(0, ...m.clips.filter((c) => !c.lane).map((c) => c.start + c.length));
export const isActive = (c: Clip, f: number) =>
  !c.hidden && f >= c.start && f < c.start + c.length;
export function freeLane(clips: Clip[], audio = false) {
  const sign = audio ? -1 : 1;
  let lane = sign;
  while (clips.some((c) => c.lane === lane)) lane += sign;
  return lane;
}
export const assetOf = (m: Movie, c: Clip) =>
  m.assets.find((a) => a.id === c.asset);
export function fromAsset(
  m: Movie,
  a: MovieAsset,
  at: number,
  overlay = false,
) {
  const lane =
    a.kind === "audio"
      ? freeLane(m.clips, true)
      : overlay
        ? freeLane(m.clips)
        : 0;
  return createClip({
    asset: a.id,
    name: a.name,
    kind: a.kind,
    length: a.frames || 120,
    start: lane ? at : endOfMain(m),
    lane,
  });
}
// Main track order is the array order. A transition consumes the head of the
// incoming shot and the tail of the previous one exactly once.
export function assemble(m: Movie): Movie {
  let cursor = 0,
    tail = 0;
  const clips = m.clips.map((raw) => {
    const frames = assetOf(m, raw)?.frames;
    const offset = frames ? clamp(Math.round(raw.offset), 0, frames - 1) : 0;
    const length = clamp(
      Math.round(raw.length),
      1,
      frames && !raw.frozen
        ? Math.max(1, Math.floor((frames - offset) / raw.rate))
        : limit,
    );
    const overlap =
      raw.transition && !raw.lane
        ? clamp(raw.overlap ?? 12, 0, Math.min(tail, Math.floor(length / 2)))
        : 0;
    const start = raw.lane
      ? Math.max(0, Math.round(raw.start))
      : cursor - overlap;
    if (!raw.lane) {
      cursor = start + length;
      tail = Math.floor(length / 2);
    }
    return {
      ...raw,
      start,
      length,
      offset,
      overlap: raw.transition ? overlap : undefined,
      fadeIn: Math.min(raw.fadeIn, length),
      fadeOut: Math.min(raw.fadeOut, length),
    };
  });
  return { ...m, clips };
}

export function splitClip(c: Clip, at: number): Clip[] {
  const n = at - c.start;
  if (n <= 0 || n >= c.length || c.locked) return [c];
  const still = pose(c, n, false);
  const keys = c.keys.filter((k) => k.frame < n);
  const next = c.keys
    .filter((k) => k.frame > n)
    .map((k) => ({ ...k, frame: k.frame - n }));
  if (c.keys.length) {
    keys.push({ ...still, frame: n });
    next.unshift({ ...still, frame: 0 });
  }
  const layers =
    c.layers &&
    Object.fromEntries(
      Object.entries(c.layers).map(([k, v]) => [
        k,
        { ...v, start: Math.max(0, v.start - n), end: Math.max(0, v.end - n) },
      ]),
    );
  const level = gainAt(c, n);
  const left = c.levels?.length
    ? [...c.levels.filter((k) => k.frame < n), { frame: n, gain: level }]
    : undefined;
  const right = c.levels?.length
    ? [
        { frame: 0, gain: level },
        ...c.levels
          .filter((k) => k.frame > n)
          .map((k) => ({ ...k, frame: k.frame - n })),
      ]
    : undefined;
  return [
    { ...c, length: n, keys, levels: left, fadeOut: 0 },
    {
      ...c,
      id: uid(),
      start: at,
      length: c.length - n,
      offset: c.frozen ? c.offset : c.offset + Math.round(n * c.rate),
      transition: undefined,
      overlap: 0,
      keys: next,
      levels: right,
      layers,
      fadeIn: 0,
    },
  ];
}
export function gainAt(c: Clip, n: number) {
  const keys = c.levels;
  if (!keys?.length) return c.volume;
  const i = keys.findIndex((k) => k.frame >= n);
  if (i < 0) return keys[keys.length - 1].gain;
  if (!i) return keys[0].gain;
  const a = keys[i - 1],
    b = keys[i];
  return (
    a.gain +
    ((b.gain - a.gain) * (n - a.frame)) / Math.max(1, b.frame - a.frame)
  );
}
export function animate(p: Pose, motion: Motion, n: number, length: number) {
  const progress = n / Math.max(1, length - 1),
    t = Math.min(1, n / Math.min(18, Math.max(1, length / 2))),
    ease = (1 - t) ** 3;
  switch (motion) {
    case "Rise":
      p.y += 0.18 * ease;
      p.opacity *= 1 - ease;
      break;
    case "Pop":
      p.zoom *= 1 - 0.65 * ease + 0.15 * Math.sin(Math.PI * t);
      break;
    case "Zoom":
      p.zoom *= 1 + 0.22 * progress;
      break;
    case "Pan":
      p.x += 0.18 * (progress - 0.5);
      p.zoom *= 1.2;
      break;
    case "Slide":
      p.x -= ease;
      break;
    case "Spin":
      p.angle += 360 * progress;
      break;
  }
  return p;
}
export const fade = (c: Clip, n: number) =>
  Math.max(
    0,
    Math.min(
      1,
      c.fadeIn ? n / c.fadeIn : 1,
      c.fadeOut ? (c.length - n) / c.fadeOut : 1,
    ),
  );
export function pose(c: Clip, n: number, fx = true) {
  const p = poseOf(c);
  if (c.keys.length) {
    const i = c.keys.findIndex((k) => k.frame >= n);
    const b = c.keys[i < 0 ? c.keys.length - 1 : i],
      a = i > 0 ? c.keys[i - 1] : b;
    const f = clamp((n - a.frame) / Math.max(1, b.frame - a.frame), 0, 1),
      t = f * f * (3 - 2 * f);
    for (const key of Object.keys(p) as (keyof Pose)[])
      p[key] = a[key] + (b[key] - a[key]) * t;
  }
  if (!fx) return p;
  p.opacity *= fade(c, n);
  return animate(p, c.motion, n, c.length);
}
const id = z.string().min(1).max(160),
  frame = z.int().min(0).max(limit),
  color = z.string().regex(/^#[0-9a-f]{6}$/i);
const motion = z.enum(motions),
  position = z.object({
    x: z.number().min(-5).max(5),
    y: z.number().min(-5).max(5),
    zoom: z.number().positive().max(12),
    angle: z.number().min(-3600).max(3600),
    opacity: z.number().min(0).max(1),
  });
const asset = z.object({
  id,
  name: z.string().max(512),
  src: z
    .string()
    .regex(
      /^data:(video|audio|image)\/[a-zA-Z0-9.+_-]+(?:;codecs=[\w.,-]+)?;base64,[a-zA-Z0-9+/=]+$/,
    ),
  kind: z.enum(["photo", "video", "audio"]),
  sound: z.boolean(),
  frames: frame,
  thumb: z
    .string()
    .regex(/^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/)
    .optional(),
  peaks: z.array(z.number()).max(4096).optional(),
});
const clip = position.extend({
  id,
  kind: z.enum(["video", "photo", "page", "audio", "caption", "title"]),
  name: z.string().max(512),
  start: frame,
  length: frame.min(1),
  offset: frame,
  rate: z.number().min(0.25).max(4),
  lane: z.int().min(-600).max(600),
  asset: id.optional(),
  page: id.optional(),
  text: z.string().max(8192).optional(),
  color: color.optional(),
  background: color.optional(),
  size: z.number().min(1).max(40).optional(),
  muted: z.boolean(),
  hidden: z.boolean(),
  locked: z.boolean(),
  volume: z.number().min(0).max(3),
  fadeIn: frame,
  fadeOut: frame,
  fit: z.enum(["cover", "contain"]),
  motion,
  keys: z.array(position.extend({ frame })).max(1000),
  transition: z.enum(["Dissolve", "Wipe", "Dip"]).optional(),
  overlap: frame.optional(),
  silent: z.boolean().optional(),
  frozen: z.boolean().optional(),
  holdFrame: frame.optional(),
  solo: z.boolean().optional(),
  levels: z
    .array(z.object({ frame, gain: z.number().min(0).max(3) }))
    .max(1000)
    .optional(),
  filter: z
    .enum(["Original", "Monochrome", "Amber", "Vivid", "Cool", "Soft"])
    .optional(),
  mask: z.enum(["None", "Circle", "Arch", "Rounded"]).optional(),
  layers: z
    .record(
      id,
      z.object({ start: frame, end: frame, motion, hidden: z.boolean() }),
    )
    .optional(),
});
const schema = z.object({
  width: z.int().min(16).max(8192),
  height: z.int().min(16).max(8192),
  background: color,
  clips: z.array(clip).max(600),
  assets: z.array(asset).max(200),
  markers: z.array(frame).max(1800),
});
export function readMovie(value: unknown): Movie {
  const result = schema.safeParse(value);
  if (!result.success)
    throw Error("Invalid video project. Check the media and clip settings.");
  const m = result.data;
  if (m.assets.reduce((n, a) => n + a.src.length, 0) > 134222000)
    throw Error("Project media exceeds the 96 MB limit.");
  if (
    new Set([...m.clips, ...m.assets].map((v) => v.id)).size !==
      m.clips.length + m.assets.length ||
    duration(m) > limit ||
    m.clips.some((c) => c.asset && !assetOf(m, c))
  )
    throw Error("Missing media or invalid timeline");
  return m;
}

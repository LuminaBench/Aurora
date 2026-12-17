import { z } from "zod";
export const uid = () => crypto.randomUUID() as string;
const s = z.string();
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
const schema = z
  .object({
    recipes: z.array(recipe),
    fonts: z.record(
      s.regex(/^Custom [a-zA-Z0-9 -]{1,64}$/),
      s.regex(/^data:font\/(woff2?|ttf|otf);base64,[a-zA-Z0-9+/=]+$/),
    ),
  })
  .passthrough();
export type Suite = z.infer<typeof schema>;
export type Link = { from: string; stamp: string };
export type Recipe = z.infer<typeof recipe>;
export type Step = z.infer<typeof action>;
export const steps = action.options;
export function newSuite(): Suite {
  return { recipes: [], fonts: {} };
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

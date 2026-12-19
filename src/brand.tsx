import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActiveSelection,
  Color,
  FabricImage,
  FabricObject,
  Group,
  IText,
} from "fabric";
import {
  Check,
  ChevronDown,
  FileUp,
  Download,
  FolderOpen,
  ImagePlus,
  Pencil,
  Pipette,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Type,
  X,
} from "lucide-react";
import { z } from "zod";
import { Editor, Layer, dataURL, saveBlob, isComponent } from "./editor";
import { Icon, Options, Slider, Swatch, Fonts } from "./controls";
import { fonts, loadFont } from "./library";
import { uid, type Suite } from "./project";
import { Pop } from "./toolbar";
import "./brand.css";

const MAX_COLORS = 16;
const MAX_DOC_COLORS = 24;
const MAX_LOGOS = 6;
const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const MAX_LOGO_DATA_URL = Math.ceil((MAX_LOGO_BYTES * 4) / 3) + 256;
const HEX_RE = /^#[0-9a-f]{6}$/i;
const HEX_INPUT_RE = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;
const ALLOWED_MIME_RE = /^image\/(png|jpe?g|webp|gif|avif)$/i;
const ALLOWED_DATA_URL_RE =
  /^data:image\/(png|jpe?g|webp|gif|avif);base64,[a-zA-Z0-9+/=]+$/i;

const WEIGHT_OPTIONS = [400, 500, 600, 700, 800] as const;

const brandColorSchema = z.object({
  id: z.string().min(1).max(64),
  hex: z.string().regex(HEX_RE),
  name: z.string().max(40),
});

const brandTextStyleSchema = z.object({
  font: z.string().min(1).max(128),
  weight: z.number().int().min(100).max(900),
  scale: z.number().min(1).max(30),
});

const brandLogoSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().max(60),
  dataUrl: z.string().max(MAX_LOGO_DATA_URL).regex(ALLOWED_DATA_URL_RE),
});

export type BrandColor = z.infer<typeof brandColorSchema>;
export type BrandTextStyle = z.infer<typeof brandTextStyleSchema>;
export type BrandLogo = z.infer<typeof brandLogoSchema>;
export type StyleRole = "heading" | "subheading" | "body";

export type BrandKit = {
  colors: BrandColor[];
  styles: Record<StyleRole, BrandTextStyle>;
  logos: BrandLogo[];
};

const ROLE_META: { role: StyleRole; title: string; sample: string }[] = [
  { role: "heading", title: "Heading", sample: "Add a heading" },
  { role: "subheading", title: "Subheading", sample: "Add a subheading" },
  { role: "body", title: "Body", sample: "Add body copy here" },
];

const DEFAULT_STYLES: Record<StyleRole, BrandTextStyle> = {
  heading: { font: "Manrope", weight: 700, scale: 8 },
  subheading: { font: "Manrope", weight: 600, scale: 4.5 },
  body: { font: "Inter", weight: 400, scale: 2.8 },
};

const DEFAULT_COLORS: BrandColor[] = [
  { id: "preset-ink", hex: "#16142e", name: "Ink" },
  { id: "preset-accent", hex: "#7049db", name: "Accent" },
  { id: "preset-mint", hex: "#20ca89", name: "Highlight" },
  { id: "preset-surface", hex: "#f5f5fa", name: "Surface" },
];

function defaultBrandKit(): BrandKit {
  return {
    colors: DEFAULT_COLORS.map((c) => ({ ...c })),
    styles: {
      heading: { ...DEFAULT_STYLES.heading },
      subheading: { ...DEFAULT_STYLES.subheading },
      body: { ...DEFAULT_STYLES.body },
    },
    logos: [],
  };
}

function safeFont(name: string): string {
  return Object.hasOwn(fonts, name) ? name : "Inter";
}

function readBrandKit(suite: Record<string, unknown>): BrandKit {
  const raw = suite.brand;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return defaultBrandKit();
  }
  const obj = raw as Record<string, unknown>;

  let colors: BrandColor[];
  if (Array.isArray(obj.colors)) {
    const seenIds = new Set<string>();
    colors = [];
    for (const entry of obj.colors) {
      if (colors.length >= MAX_COLORS) break;
      const parsed = brandColorSchema.safeParse(entry);
      if (!parsed.success) continue;
      const id = seenIds.has(parsed.data.id) ? uid() : parsed.data.id;
      seenIds.add(id);
      colors.push({
        id,
        hex: parsed.data.hex.toLowerCase(),
        name: parsed.data.name.trim(),
      });
    }
  } else {
    colors = DEFAULT_COLORS.map((c) => ({ ...c }));
  }

  const rawStyles =
    obj.styles && typeof obj.styles === "object" && !Array.isArray(obj.styles)
      ? (obj.styles as Record<string, unknown>)
      : {};
  const parseStyle = (role: StyleRole): BrandTextStyle => {
    const parsed = brandTextStyleSchema.safeParse(rawStyles[role]);
    if (!parsed.success) return { ...DEFAULT_STYLES[role] };
    return {
      font: safeFont(parsed.data.font),
      weight: parsed.data.weight,
      scale: parsed.data.scale,
    };
  };

  let logos: BrandLogo[] = [];
  if (Array.isArray(obj.logos)) {
    const seenIds = new Set<string>();
    for (const entry of obj.logos) {
      if (logos.length >= MAX_LOGOS) break;
      const parsed = brandLogoSchema.safeParse(entry);
      if (!parsed.success) continue;
      const id = seenIds.has(parsed.data.id) ? uid() : parsed.data.id;
      seenIds.add(id);
      logos.push({
        id,
        name: parsed.data.name.trim() || "Logo",
        dataUrl: parsed.data.dataUrl,
      });
    }
  }

  return {
    colors,
    styles: {
      heading: parseStyle("heading"),
      subheading: parseStyle("subheading"),
      body: parseStyle("body"),
    },
    logos,
  };
}

function normalizeHex(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const s = raw.trim();
  if (!s || s === "none" || s === "transparent") return null;
  if (HEX_RE.test(s)) return s.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(s)) {
    return ("#" + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]).toLowerCase();
  }
  if (/^#[0-9a-f]{8}$/i.test(s)) {
    if (s.slice(7, 9).toLowerCase() === "00") return null;
    return ("#" + s.slice(1, 7)).toLowerCase();
  }
  try {
    const c = new Color(s);
    if (c.getAlpha() <= 0.01) return null;
    const hex = c.toHex();
    if (/^[0-9a-f]{6}$/i.test(hex)) return ("#" + hex).toLowerCase();
  } catch {
    return null;
  }
  return null;
}

function parseHexInput(raw: string): string | null {
  const m = raw.trim().match(HEX_INPUT_RE);
  if (!m) return null;
  const h = m[1].toLowerCase();
  if (h.length === 3) return "#" + h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  return "#" + h;
}

function relativeLuminance(hex: string): number {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const lin = (v: number) =>
    v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const light = Math.max(la, lb);
  const dark = Math.min(la, lb);
  return (light + 0.05) / (dark + 0.05);
}

function isLightSwatch(hex: string): boolean {
  return relativeLuminance(hex) > 0.45;
}

function paintToHexList(paint: unknown, out: Set<string>, cap: number) {
  if (out.size >= cap || !paint) return;
  if (typeof paint === "string") {
    const h = normalizeHex(paint);
    if (h) out.add(h);
    return;
  }
  if (
    typeof paint === "object" &&
    "colorStops" in paint &&
    Array.isArray((paint as { colorStops: unknown }).colorStops)
  ) {
    for (const stop of (paint as { colorStops: { color?: unknown }[] })
      .colorStops) {
      if (out.size >= cap) return;
      const h = normalizeHex(stop?.color);
      if (h) out.add(h);
    }
  }
}

function extractDocumentColors(ed: Editor, cap = MAX_DOC_COLORS): string[] {
  const out = new Set<string>();
  const seen = new WeakSet<object>();

  paintToHexList(ed.c.backgroundColor, out, cap);

  const visit = (o: Layer) => {
    if (out.size >= cap || seen.has(o)) return;
    seen.add(o);
    if (!o.visible || o.opacity === 0) return;
    paintToHexList(o.fill, out, cap);
    paintToHexList(o.stroke, out, cap);
    if (o instanceof IText && o.textBackgroundColor) {
      paintToHexList(o.textBackgroundColor, out, cap);
    }
    if (o instanceof Group) {
      for (const child of o.getObjects()) {
        if (out.size >= cap) return;
        visit(child as Layer);
      }
    }
  };

  for (const item of ed.items) {
    if (out.size >= cap) break;
    visit(item);
  }
  for (const p of ed.pages) {
    if (p === ed.page || out.size >= cap) continue;
    paintToHexList(p.json.background, out, cap);
    const walk = (list: Layer[]) => {
      for (const o of list) {
        if (out.size >= cap) return;
        if (o.visible === false || o.opacity === 0) continue;
        paintToHexList(o.fill, out, cap);
        paintToHexList(o.stroke, out, cap);
        const children = (o as { objects?: Layer[] }).objects;
        if (Array.isArray(children)) walk(children);
      }
    };
    walk(p.json.objects);
  }
  return [...out];
}

function isLockedLayer(o: FabricObject): boolean {
  return !o.selectable || !o.evented;
}

function collectActiveRoots(active: FabricObject | undefined): Layer[] {
  if (!active) return [];
  if (active instanceof ActiveSelection) {
    return active.getObjects() as Layer[];
  }
  return [active as Layer];
}

function paintLeafLayer(o: Layer, hex: string): boolean {
  if (isLockedLayer(o) || o instanceof FabricImage || o.chart) return false;
  const hollow = !o.fill && !!o.stroke && !o.brushStroke && !o.symbol;
  const useStroke = (!!o.brushStroke && !o.ink) || !!o.symbol || hollow;
  o.set(useStroke ? { stroke: hex } : { fill: hex });
  o.set("dirty", true);
  o.setCoords();
  return true;
}

function paintLayerRecursive(
  o: Layer,
  hex: string,
  seen: WeakSet<object>,
  stats: { changed: number; locked: number },
) {
  if (seen.has(o)) return;
  seen.add(o);
  if (isLockedLayer(o)) {
    stats.locked++;
    return;
  }
  if (isComponent(o)) return;
  if (o instanceof Group && !(o instanceof ActiveSelection)) {
    const before = stats.changed;
    for (const child of o.getObjects()) {
      paintLayerRecursive(child as Layer, hex, seen, stats);
    }
    if (stats.changed > before) o.set("dirty", true);
    return;
  }
  if (paintLeafLayer(o, hex)) stats.changed++;
}

function collectEditableTexts(ed: Editor): IText[] {
  const result: IText[] = [];
  const seen = new WeakSet<object>();
  const walk = (o: Layer) => {
    if (seen.has(o) || isLockedLayer(o) || isComponent(o)) return;
    seen.add(o);
    if (o instanceof IText) {
      result.push(o);
      return;
    }
    if (o instanceof Group && !(o instanceof ActiveSelection)) {
      for (const child of o.getObjects()) walk(child as Layer);
    }
  };
  for (const root of collectActiveRoots(ed.active)) walk(root);
  return result;
}

function pickReadableBrandColor(
  ed: Editor,
  palette: BrandColor[],
): string | undefined {
  const bgStops = new Set<string>();
  paintToHexList(ed.c.backgroundColor, bgStops, 2);
  const bg = bgStops.values().next().value ?? "#ffffff";
  let bestHex: string | undefined;
  let bestRatio = 0;
  for (const c of palette) {
    const ratio = contrastRatio(c.hex, bg);
    if (ratio >= 4.5 && ratio > bestRatio) {
      bestRatio = ratio;
      bestHex = c.hex;
    }
  }
  return bestHex;
}

function hasEyeDropper(): boolean {
  return typeof window !== "undefined" && "EyeDropper" in window;
}

async function pickScreenColor(): Promise<string | null> {
  if (!hasEyeDropper()) return null;
  try {
    const res = (await new (
      window as unknown as {
        EyeDropper: new () => { open: () => Promise<{ sRGBHex: string }> };
      }
    ).EyeDropper().open()) as { sRGBHex: string };
    return normalizeHex(res?.sRGBHex);
  } catch {
    return null;
  }
}

export function BrandPanel({ ed }: { ed: Editor }) {
  const kit = useMemo(
    () => readBrandKit(ed.suite as Record<string, unknown>),
    [ed.suite],
  );
  const locked = !!ed.page.locked;

  const [target, setTarget] = useState<"Selection" | "Background">("Selection");
  const [editingPalette, setEditingPalette] = useState(false);
  const [selectedColorId, setSelectedColorId] = useState<string | null>(null);
  const [newHex, setNewHex] = useState("#7049db");
  const [newHexDraft, setNewHexDraft] = useState("#7049db");
  const [newName, setNewName] = useState("");
  const [editHexDraft, setEditHexDraft] = useState("");
  const [editNameDraft, setEditNameDraft] = useState("");
  const [openStyle, setOpenStyle] = useState<StyleRole | null>(null);
  const [applySize, setApplySize] = useState(false);
  const [renamingLogoId, setRenamingLogoId] = useState<string | null>(null);
  const [logoNameDraft, setLogoNameDraft] = useState("");
  const [status, setStatus] = useState("");
  const timerRef = useRef(0);
  const kitPicker = useRef<HTMLInputElement>(null);
  function importKit(file?: File) {
    if (!file || ed.page.locked) return;
    ed.run(async () => {
      if (file.size > 18 * 1024 * 1024)
        throw Error("Choose a brand kit under 18 MB.");
      let data: unknown;
      try {
        data = JSON.parse(await file.text());
      } catch {
        throw Error("Choose an Aurora brand kit.");
      }
      const incoming = z
        .object({
          version: z.literal(1),
          colors: z.array(brandColorSchema).max(MAX_COLORS),
          styles: z.object({
            heading: brandTextStyleSchema,
            subheading: brandTextStyleSchema,
            body: brandTextStyleSchema,
          }),
          logos: z.array(brandLogoSchema).max(MAX_LOGOS),
        })
        .safeParse(data);
      if (!incoming.success) throw Error("Choose an Aurora brand kit.");
      const next = readBrandKit({ brand: incoming.data });
      for (const logo of next.logos) {
        const img = await FabricImage.fromURL(logo.dataUrl);
        img.dispose();
      }
      commitKit(next);
      ed.toast("Brand kit loaded");
    });
  }

  const notify = (msg: string) => {
    clearTimeout(timerRef.current);
    setStatus(msg);
    timerRef.current = window.setTimeout(() => setStatus(""), 3000);
  };

  useEffect(() => () => clearTimeout(timerRef.current), []);

  useEffect(() => {
    setStatus("");
    setSelectedColorId(null);
    setRenamingLogoId(null);
  }, [ed.projectKey]);

  const editedColor = selectedColorId
    ? (kit.colors.find((c) => c.id === selectedColorId) ?? null)
    : null;

  useEffect(() => {
    if (selectedColorId && !editedColor) {
      setSelectedColorId(null);
    }
  }, [selectedColorId, editedColor]);

  useEffect(() => {
    if (!editedColor) return;
    setEditHexDraft((prev) =>
      parseHexInput(prev) === editedColor.hex ? prev : editedColor.hex,
    );
  }, [editedColor?.id, editedColor?.hex]);

  useEffect(() => {
    if (!editedColor) return;
    setEditNameDraft((prev) =>
      prev === editedColor.name ? prev : editedColor.name,
    );
  }, [editedColor?.id, editedColor?.name]);

  useEffect(() => {
    void Promise.all([
      loadFont(safeFont(kit.styles.heading.font)),
      loadFont(safeFont(kit.styles.subheading.font)),
      loadFont(safeFont(kit.styles.body.font)),
    ]);
  }, [
    kit.styles.heading.font,
    kit.styles.subheading.font,
    kit.styles.body.font,
  ]);

  const docColors = useMemo(
    () => extractDocumentColors(ed),
    [ed, ed.revision, ed.index, ed.projectKey],
  );
  const savedHexSet = useMemo(
    () => new Set(kit.colors.map((c) => c.hex.toLowerCase())),
    [kit.colors],
  );
  const unsavedDocColors = useMemo(
    () => docColors.filter((hex) => !savedHexSet.has(hex)),
    [docColors, savedHexSet],
  );

  const activeRoots = collectActiveRoots(ed.active);
  const editableTextTargets = collectEditableTexts(ed);
  const activeCount = activeRoots.filter(
    (o) => !isLockedLayer(o) && !(o instanceof FabricImage) && !isComponent(o),
  ).length;

  const commitKit = (next: BrandKit, mergeKey = "") => {
    ed.patch({ brand: next } as Partial<Suite>, mergeKey);
  };

  const applyColor = (rawHex: string) => {
    const hex = normalizeHex(rawHex);
    if (!hex) return;
    if (locked) {
      notify("This page is locked.");
      return;
    }
    if (target === "Background") {
      const before = ed.state;
      ed.items
        .filter((o) => o.backdrop)
        .forEach((o) => o.set("visible", false));
      ed.c.backgroundColor = hex;
      ed.commit(before);
      notify(`Background set to ${hex}`);
      return;
    }
    if (!ed.active) {
      notify("Select a layer or switch target to Background.");
      return;
    }
    const before = ed.state;
    const stats = { changed: 0, locked: 0 };
    const seen = new WeakSet<object>();
    for (const root of activeRoots) {
      paintLayerRecursive(root, hex, seen, stats);
    }
    if (!stats.changed) {
      notify(
        stats.locked > 0
          ? "Selected layer is locked."
          : "Select a text or shape layer to recolour.",
      );
      return;
    }
    ed.active.set("dirty", true);
    ed.active.setCoords();
    ed.commit(before);
    notify(
      stats.locked > 0
        ? `Applied ${hex} · ${stats.locked} locked skipped`
        : `Applied ${hex}`,
    );
  };

  const addBrandColor = (rawHex: string, name = "") => {
    const hex = normalizeHex(rawHex);
    if (!hex) {
      notify("Enter a valid 6-digit hex colour.");
      return;
    }
    if (kit.colors.length >= MAX_COLORS) {
      notify(`Palette limit reached (${MAX_COLORS}).`);
      return;
    }
    if (savedHexSet.has(hex)) {
      notify(`${hex} is already in your brand palette.`);
      return;
    }
    commitKit({
      ...kit,
      colors: [
        ...kit.colors,
        { id: uid(), hex, name: name.trim().slice(0, 40) },
      ],
    });
    setNewName("");
    notify(`Saved ${hex}`);
  };

  const saveAllDocColors = () => {
    const room = MAX_COLORS - kit.colors.length;
    if (room <= 0) {
      notify(`Palette limit reached (${MAX_COLORS}).`);
      return;
    }
    const additions = unsavedDocColors.slice(0, room).map((hex) => ({
      id: uid(),
      hex,
      name: "",
    }));
    if (!additions.length) {
      notify("All document colours are already saved.");
      return;
    }
    commitKit({ ...kit, colors: [...kit.colors, ...additions] });
    notify(
      additions.length === 1
        ? "Saved 1 document colour."
        : `Saved ${additions.length} document colours.`,
    );
  };

  const startEditColor = (c: BrandColor) => {
    setSelectedColorId(c.id);
    setEditHexDraft(c.hex);
    setEditNameDraft(c.name);
  };

  const updateColor = (
    id: string,
    patch: Partial<Pick<BrandColor, "hex" | "name">>,
    mergeKey = "",
  ) => {
    const colors = kit.colors.map((c) => {
      if (c.id !== id) return c;
      const nextHex = patch.hex ? (normalizeHex(patch.hex) ?? c.hex) : c.hex;
      const nextName =
        patch.name !== undefined ? patch.name.slice(0, 40) : c.name;
      return { ...c, hex: nextHex, name: nextName };
    });
    commitKit({ ...kit, colors }, mergeKey);
  };

  const removeColor = (id: string) => {
    commitKit({ ...kit, colors: kit.colors.filter((c) => c.id !== id) });
    if (selectedColorId === id) setSelectedColorId(null);
    notify("Colour removed");
  };

  const resetPalette = () => {
    commitKit({
      ...kit,
      colors: DEFAULT_COLORS.map((c) => ({ ...c })),
    });
    setSelectedColorId(null);
    setEditingPalette(false);
    notify("Default palette restored");
  };

  const updateStyle = (
    role: StyleRole,
    patch: Partial<BrandTextStyle>,
    mergeKey = "",
  ) => {
    const current = kit.styles[role];
    const nextFont =
      patch.font !== undefined ? safeFont(patch.font) : safeFont(current.font);
    const nextWeight =
      patch.weight !== undefined
        ? Math.max(100, Math.min(900, Math.round(patch.weight)))
        : current.weight;
    const nextScale =
      patch.scale !== undefined
        ? Math.max(1, Math.min(30, patch.scale))
        : current.scale;
    commitKit(
      {
        ...kit,
        styles: {
          ...kit.styles,
          [role]: { font: nextFont, weight: nextWeight, scale: nextScale },
        },
      },
      mergeKey,
    );
  };

  const addStyledText = (role: StyleRole) => {
    if (locked) {
      notify("This page is locked.");
      return;
    }
    const meta = ROLE_META.find((m) => m.role === role)!;
    const style = kit.styles[role];
    const font = safeFont(style.font);
    const size = Math.max(
      10,
      Math.round((Math.min(ed.w, ed.h) * style.scale) / 100),
    );
    const fill = pickReadableBrandColor(ed, kit.colors);
    void ed.run(async () => {
      await loadFont(font);
      if (ed.page.locked) return;
      ed.addText(meta.sample, size, font, style.weight, fill);
      notify(`${meta.title} added`);
    });
  };

  const applyStyledText = (role: StyleRole) => {
    if (locked) {
      notify("This page is locked.");
      return;
    }
    const targets = collectEditableTexts(ed);
    if (!targets.length) {
      notify("Select an unlocked text layer first.");
      return;
    }
    const style = kit.styles[role];
    const font = safeFont(style.font);
    const size = Math.max(
      10,
      Math.round((Math.min(ed.w, ed.h) * style.scale) / 100),
    );
    void ed.run(async () => {
      await loadFont(font);
      if (ed.page.locked) return;
      const before = ed.state;
      for (const t of targets) {
        t.set(
          applySize
            ? { fontFamily: font, fontWeight: style.weight, fontSize: size }
            : { fontFamily: font, fontWeight: style.weight },
        );
        t.initDimensions();
        t.setCoords();
      }
      ed.active?.set("dirty", true);
      ed.active?.setCoords();
      ed.commit(before);
      notify(
        targets.length === 1
          ? "Text style applied"
          : `Style applied to ${targets.length} text layers`,
      );
    });
  };

  const uploadLogo = (file?: File) => {
    if (!file) return;
    if (kit.logos.length >= MAX_LOGOS) {
      notify(`You can save up to ${MAX_LOGOS} logos.`);
      return;
    }
    if (!ALLOWED_MIME_RE.test(file.type)) {
      notify("Use PNG, JPEG, WebP, GIF, or AVIF.");
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      notify("Logo must be 2 MB or smaller.");
      return;
    }
    void ed.run(async () => {
      const src = await dataURL(file);
      if (src.length > MAX_LOGO_DATA_URL || !ALLOWED_DATA_URL_RE.test(src)) {
        throw Error("Unsupported image format.");
      }
      const probe = await FabricImage.fromURL(src);
      const valid = probe.width > 0 && probe.height > 0;
      probe.dispose();
      if (!valid) throw Error("Could not decode that image.");
      const cleanName =
        file.name
          .replace(/\.[^.]+$/, "")
          .trim()
          .slice(0, 60) || "Logo";
      const latest = readBrandKit(ed.suite as Record<string, unknown>);
      if (latest.logos.length >= MAX_LOGOS) {
        notify(`You can save up to ${MAX_LOGOS} logos.`);
        return;
      }
      commitKit({
        ...latest,
        logos: [...latest.logos, { id: uid(), name: cleanName, dataUrl: src }],
      });
      notify(`Logo "${cleanName}" saved`);
    });
  };

  const insertLogo = (logo: BrandLogo) => {
    if (locked) {
      notify("This page is locked.");
      return;
    }
    void ed.run(async () => {
      const img = await FabricImage.fromURL(logo.dataUrl);
      const longest = Math.max(img.width, img.height, 1);
      const targetSize = Math.min(ed.w, ed.h) * 0.24;
      img.scale(targetSize / longest);
      img.set({ name: logo.name || "Logo" });
      ed.insert(img);
      notify(`Inserted ${logo.name || "Logo"}`);
    });
  };

  const finishRenameLogo = (id: string) => {
    const trimmed = logoNameDraft.trim().slice(0, 60) || "Logo";
    setRenamingLogoId(null);
    const existing = kit.logos.find((l) => l.id === id);
    if (!existing || existing.name === trimmed) return;
    commitKit({
      ...kit,
      logos: kit.logos.map((l) => (l.id === id ? { ...l, name: trimmed } : l)),
    });
  };

  const removeLogo = (id: string) => {
    commitKit({ ...kit, logos: kit.logos.filter((l) => l.id !== id) });
    if (renamingLogoId === id) setRenamingLogoId(null);
    notify("Logo removed");
  };

  const targetHint = locked
    ? "Page is locked"
    : target === "Background"
      ? "Clicking a swatch sets page background"
      : activeCount > 0
        ? `Applies to ${activeCount} selected ${activeCount === 1 ? "layer" : "layers"}`
        : "Select a shape or text layer";

  return (
    <div className="brandPanel">
      <div className="row kitActions">
        <b className="grow">Project kit</b>
        <input
          ref={kitPicker}
          hidden
          type="file"
          accept=".json"
          aria-label="Brand kit file"
          onChange={(e) => {
            importKit(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <Icon
          title="Import brand kit"
          icon={FolderOpen}
          data-tip="Load a saved palette, text styles and logos into this project. Undo to restore the previous kit."
          onClick={() => kitPicker.current?.click()}
        />
        <Icon
          title="Save brand kit"
          icon={Download}
          data-tip="Reuse these colours, text styles and logos in other projects."
          onClick={() =>
            saveBlob(
              new Blob([JSON.stringify({ version: 1, ...kit })], {
                type: "application/json",
              }),
              ed.title + ".brand.json",
            )
          }
        />
      </div>
      <div className="bk-top">
        <Options
          items={["Selection", "Background"]}
          value={target}
          disabled={locked}
          set={(v) => setTarget(v as "Selection" | "Background")}
        />
        <span className="bk-hint">{targetHint}</span>
      </div>

      {/* Saved Brand Palette */}
      <section className="bk-section" aria-label="Brand palette">
        <div className="bk-header">
          <h3>Brand palette</h3>
          <span className="bk-count">
            {kit.colors.length}/{MAX_COLORS}
          </span>
          <span className="grow" />
          <button
            type="button"
            className={"bk-link " + (editingPalette ? "active" : "")}
            aria-pressed={editingPalette}
            onClick={() => {
              setEditingPalette((v) => {
                if (v) setSelectedColorId(null);
                return !v;
              });
            }}
          >
            {editingPalette ? "Done" : "Edit"}
          </button>
        </div>

        {kit.colors.length > 0 ? (
          <div className="bk-swatchGrid">
            {kit.colors.map((c) => {
              const isSelected = editingPalette && selectedColorId === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  className={"bk-swatchCard" + (isSelected ? " selected" : "")}
                  title={
                    editingPalette
                      ? `Edit ${c.name || c.hex}`
                      : `Apply ${c.name ? c.name + " " : ""}${c.hex} to ${target.toLowerCase()}`
                  }
                  aria-label={
                    editingPalette
                      ? `Edit ${c.name || c.hex}`
                      : `Apply ${c.name || c.hex}`
                  }
                  aria-pressed={editingPalette ? isSelected : undefined}
                  onClick={() =>
                    editingPalette ? startEditColor(c) : applyColor(c.hex)
                  }
                >
                  <span className="bk-chip" style={{ background: c.hex }}>
                    {editingPalette && (
                      <span
                        className={
                          "bk-chipMark " +
                          (isLightSwatch(c.hex) ? "dark" : "light")
                        }
                      >
                        <Pencil size={11} />
                      </span>
                    )}
                  </span>
                  <span className="bk-chipLabel">{c.name || c.hex}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="bk-empty">
            No brand colours yet. Add one below or save from this page.
          </p>
        )}

        {editingPalette && editedColor && (
          <div className="bk-editor">
            <div className="bk-row">
              <Swatch
                color={editedColor.hex}
                title="Edit colour"
                set={(hex) => {
                  setEditHexDraft(hex);
                  updateColor(
                    editedColor.id,
                    { hex },
                    "brand-hex-" + editedColor.id,
                  );
                }}
              />
              <input
                type="text"
                className="bk-hexInput"
                aria-label="Edit hex colour"
                value={editHexDraft}
                maxLength={7}
                onChange={(e) => {
                  setEditHexDraft(e.target.value);
                  const parsed = parseHexInput(e.target.value);
                  if (parsed) {
                    updateColor(
                      editedColor.id,
                      { hex: parsed },
                      "brand-hex-" + editedColor.id,
                    );
                  }
                }}
                onBlur={() => {
                  const parsed = parseHexInput(editHexDraft);
                  setEditHexDraft(parsed ?? editedColor.hex);
                }}
              />
              {hasEyeDropper() && (
                <Icon
                  type="button"
                  title="Pick screen colour"
                  icon={Pipette}
                  className="bk-iconBtn"
                  onClick={async () => {
                    const hex = await pickScreenColor();
                    if (hex) {
                      setEditHexDraft(hex);
                      updateColor(editedColor.id, { hex });
                    }
                  }}
                />
              )}
              <Icon
                type="button"
                title="Remove colour"
                icon={Trash2}
                className="bk-iconBtn bk-danger"
                onClick={() => removeColor(editedColor.id)}
              />
            </div>
            <div className="bk-row">
              <input
                type="text"
                className="grow bk-textInput"
                aria-label="Colour name"
                placeholder="Label (optional)"
                maxLength={40}
                value={editNameDraft}
                onChange={(e) => {
                  setEditNameDraft(e.target.value);
                  updateColor(
                    editedColor.id,
                    { name: e.target.value },
                    "brand-name-" + editedColor.id,
                  );
                }}
              />
              <Icon
                type="button"
                title="Close editor"
                icon={X}
                className="bk-iconBtn"
                onClick={() => setSelectedColorId(null)}
              />
            </div>
          </div>
        )}

        <div className="bk-addColor">
          <div className="bk-row">
            <Swatch
              color={newHex}
              title="New brand colour"
              set={(hex) => {
                setNewHex(hex);
                setNewHexDraft(hex);
              }}
            />
            <input
              type="text"
              className="bk-hexInput"
              aria-label="New hex colour"
              placeholder="#7049db"
              maxLength={7}
              value={newHexDraft}
              onChange={(e) => {
                setNewHexDraft(e.target.value);
                const parsed = parseHexInput(e.target.value);
                if (parsed) setNewHex(parsed);
              }}
              onBlur={() => {
                const parsed = parseHexInput(newHexDraft);
                setNewHexDraft(parsed ?? newHex);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  const parsed = parseHexInput(newHexDraft) ?? newHex;
                  addBrandColor(parsed, newName);
                }
              }}
            />
            {hasEyeDropper() && (
              <Icon
                type="button"
                title="Pick screen colour"
                icon={Pipette}
                className="bk-iconBtn"
                onClick={async () => {
                  const hex = await pickScreenColor();
                  if (hex) {
                    setNewHex(hex);
                    setNewHexDraft(hex);
                  }
                }}
              />
            )}
            <button
              type="button"
              className="bk-addBtn"
              disabled={kit.colors.length >= MAX_COLORS}
              onClick={() => addBrandColor(newHex, newName)}
            >
              <Plus size={14} />
              Add
            </button>
          </div>
          <div className="bk-row">
            <input
              type="text"
              className="grow bk-textInput"
              aria-label="New colour label"
              placeholder="Optional label (e.g. Primary)"
              maxLength={40}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") addBrandColor(newHex, newName);
              }}
            />
            {editingPalette && (
              <Icon
                type="button"
                title="Restore default palette"
                icon={RotateCcw}
                className="bk-iconBtn"
                onClick={resetPalette}
              />
            )}
          </div>
        </div>
      </section>

      {/* Document Colors */}
      <section className="bk-section" aria-label="Document colours">
        <div className="bk-header">
          <h3>Document colours</h3>
          <span className="bk-count">{docColors.length}</span>
          <span className="grow" />
          <button
            type="button"
            className="bk-link"
            disabled={
              !unsavedDocColors.length || kit.colors.length >= MAX_COLORS
            }
            onClick={saveAllDocColors}
          >
            <Save size={12} />
            Save all
          </button>
        </div>

        {docColors.length > 0 ? (
          <div className="bk-docGrid">
            {docColors.map((hex) => {
              const saved = savedHexSet.has(hex);
              const canSave = !saved && kit.colors.length < MAX_COLORS;
              return (
                <div
                  key={hex}
                  className={"bk-docChipWrap" + (saved ? " saved" : "")}
                >
                  <button
                    type="button"
                    className="bk-docChip"
                    style={{ background: hex }}
                    title={`Apply ${hex} to ${target.toLowerCase()}`}
                    aria-label={`Apply document colour ${hex}`}
                    onClick={() => applyColor(hex)}
                  >
                    {saved && (
                      <span
                        className={
                          "bk-docCheck " +
                          (isLightSwatch(hex) ? "dark" : "light")
                        }
                      >
                        <Check size={10} />
                      </span>
                    )}
                  </button>
                  {canSave && (
                    <button
                      type="button"
                      className="bk-docSave"
                      title={`Save ${hex} to brand palette`}
                      aria-label={`Save ${hex} to brand palette`}
                      onClick={(e) => {
                        e.stopPropagation();
                        addBrandColor(hex);
                      }}
                    >
                      <Plus size={10} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="bk-empty">No solid colours detected on this page.</p>
        )}
      </section>

      {/* Brand Typography */}
      <section className="bk-section" aria-label="Brand typography">
        <div className="bk-header">
          <h3>Typography</h3>
          <span className="grow" />
          <label
            className="bk-toggleCheck"
            title="Also update font size when applying a style"
          >
            <input
              type="checkbox"
              checked={applySize}
              onChange={(e) => setApplySize(e.target.checked)}
            />
            <span>Size</span>
          </label>
        </div>

        <div className="bk-styles">
          {ROLE_META.map(({ role, title, sample }) => {
            const style = kit.styles[role];
            const font = safeFont(style.font);
            const expanded = openStyle === role;
            const pxPreview = Math.max(
              10,
              Math.round((Math.min(ed.w, ed.h) * style.scale) / 100),
            );
            return (
              <div
                key={role}
                className={"bk-styleCard" + (expanded ? " open" : "")}
              >
                <div className="bk-styleHead">
                  <button
                    type="button"
                    className="bk-stylePreviewBtn"
                    title={`Insert ${title.toLowerCase()}`}
                    disabled={locked}
                    onClick={() => addStyledText(role)}
                  >
                    <span className="bk-styleMeta">
                      <span>{title}</span>
                      <span className="bk-styleSpec">
                        {font} · {style.weight} · {pxPreview}px
                      </span>
                    </span>
                    <span
                      className={"bk-styleSample bk-role-" + role}
                      style={{
                        fontFamily: font,
                        fontWeight: style.weight,
                      }}
                    >
                      {sample}
                    </span>
                  </button>
                </div>

                <div className="bk-styleActions">
                  <button
                    type="button"
                    className="bk-miniBtn"
                    disabled={locked}
                    onClick={() => addStyledText(role)}
                  >
                    <Type size={12} />
                    Add
                  </button>
                  <button
                    type="button"
                    className="bk-miniBtn"
                    disabled={locked || !editableTextTargets.length}
                    title={
                      editableTextTargets.length
                        ? `Apply ${title.toLowerCase()} to ${editableTextTargets.length} selected text ${editableTextTargets.length === 1 ? "layer" : "layers"}`
                        : "Select a text layer to apply"
                    }
                    onClick={() => applyStyledText(role)}
                  >
                    Apply
                    {editableTextTargets.length > 1
                      ? ` (${editableTextTargets.length})`
                      : ""}
                  </button>
                  <span className="grow" />
                  <button
                    type="button"
                    className={"bk-link " + (expanded ? "active" : "")}
                    aria-expanded={expanded}
                    onClick={() => setOpenStyle(expanded ? null : role)}
                  >
                    {expanded ? "Done" : "Edit"}
                  </button>
                </div>

                {expanded && (
                  <div className="bk-styleEditor">
                    <Pop
                      title={`${title} font`}
                      className="bk-fontPick"
                      trigger={
                        <>
                          <span style={{ fontFamily: font }}>{font}</span>
                          <ChevronDown size={14} />
                        </>
                      }
                    >
                      {(close) => (
                        <Fonts
                          current={font}
                          pick={(picked) => {
                            if (Object.hasOwn(fonts, picked)) {
                              updateStyle(role, { font: picked });
                            }
                            close();
                          }}
                        />
                      )}
                    </Pop>

                    <div
                      className="bk-weights"
                      role="group"
                      aria-label={`${title} font weight`}
                    >
                      {WEIGHT_OPTIONS.map((w) => (
                        <button
                          key={w}
                          type="button"
                          aria-pressed={style.weight === w}
                          className={style.weight === w ? "picked" : ""}
                          onClick={() => updateStyle(role, { weight: w })}
                        >
                          {w}
                        </button>
                      ))}
                    </div>

                    <Slider
                      title="Size"
                      min={1}
                      max={25}
                      step={0.5}
                      suffix="%"
                      value={style.scale}
                      set={(scale) =>
                        updateStyle(role, { scale }, "brand-scale-" + role)
                      }
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Logos */}
      <section className="bk-section" aria-label="Brand logos">
        <div className="bk-header">
          <h3>Logos</h3>
          <span className="bk-count">
            {kit.logos.length}/{MAX_LOGOS}
          </span>
          <span className="grow" />
          <label
            className={
              "bk-uploadBtn" +
              (kit.logos.length >= MAX_LOGOS ? " disabled" : "")
            }
            title="Upload logo (PNG, JPEG, WebP, GIF, AVIF up to 2 MB)"
          >
            <FileUp size={13} />
            <span>Upload</span>
            <input
              type="file"
              aria-label="Upload brand logo"
              disabled={kit.logos.length >= MAX_LOGOS}
              accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
              onChange={(e) => {
                uploadLogo(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
        </div>

        {kit.logos.length > 0 ? (
          <div className="bk-logoGrid">
            {kit.logos.map((logo) => {
              const renaming = renamingLogoId === logo.id;
              return (
                <div key={logo.id} className="bk-logoCard">
                  <button
                    type="button"
                    className="bk-logoThumb"
                    disabled={locked}
                    title={`Insert ${logo.name}`}
                    aria-label={`Insert ${logo.name}`}
                    onClick={() => insertLogo(logo)}
                  >
                    <img src={logo.dataUrl} alt={logo.name} />
                  </button>
                  <div className="bk-logoFooter">
                    {renaming ? (
                      <input
                        type="text"
                        className="bk-logoInput"
                        aria-label="Rename logo"
                        maxLength={60}
                        autoFocus
                        value={logoNameDraft}
                        onChange={(e) => setLogoNameDraft(e.target.value)}
                        onBlur={() => finishRenameLogo(logo.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") finishRenameLogo(logo.id);
                          if (e.key === "Escape") setRenamingLogoId(null);
                        }}
                      />
                    ) : (
                      <span className="bk-logoName" title={logo.name}>
                        {logo.name}
                      </span>
                    )}
                    <div className="bk-logoBtns">
                      {!renaming && (
                        <button
                          type="button"
                          className="bk-miniIcon"
                          aria-label={`Rename ${logo.name}`}
                          title="Rename"
                          onClick={() => {
                            setRenamingLogoId(logo.id);
                            setLogoNameDraft(logo.name);
                          }}
                        >
                          <Pencil size={12} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="bk-miniIcon bk-danger"
                        aria-label={`Remove ${logo.name}`}
                        title="Remove"
                        onClick={() => removeLogo(logo.id)}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <label className="bk-logoDrop">
            <ImagePlus size={20} />
            <span>Upload a logo</span>
            <small>PNG, JPEG, WebP, GIF, AVIF · max 2 MB</small>
            <input
              type="file"
              aria-label="Upload brand logo"
              accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
              onChange={(e) => {
                uploadLogo(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
        )}
      </section>

      <div className="bk-status" role="status" aria-live="polite">
        {status}
      </div>
    </div>
  );
}

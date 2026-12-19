import { PhotoLooks } from "./effects";
import {
  useEffect,
  useRef,
  useState,
  type DragEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  Circle,
  FabricImage,
  Group,
  Path,
  Point,
  Rect,
  Shadow,
  type FabricObject,
} from "fabric";
import {
  ImagePlus,
  LayoutGrid,
  Lock,
  RotateCcw,
  Trash2,
  Upload,
} from "lucide-react";
import { z } from "zod";
import { Editor, type Layer, dataURL } from "./editor";
import { uid } from "./project";
import { Icon, Options, Slider, Swatch } from "./controls";
import "./frames.css";

const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const ALLOWED_MIME = /^image\/(png|jpe?g|webp|gif|avif)$/i;
const ALLOWED_DATA_URL =
  /^data:image\/(png|jpe?g|webp|gif|avif);base64,[a-zA-Z0-9+/=]+$/i;

const FRAME_SHAPES = [
  {
    id: "Rectangle",
    label: "Rect",
    aspect: 1.33,
    d: "M0 0H100V100H0Z",
    preview: "M6 16H94V84H6Z",
  },
  {
    id: "Rounded",
    label: "Rounded",
    aspect: 1.25,
    d: "M16 0H84A16 16 0 0 1 100 16V84A16 16 0 0 1 84 100H16A16 16 0 0 1 0 84V16A16 16 0 0 1 16 0Z",
    preview:
      "M20 14H80A14 14 0 0 1 94 28V72A14 14 0 0 1 80 86H20A14 14 0 0 1 6 72V28A14 14 0 0 1 20 14Z",
  },
  {
    id: "Circle",
    label: "Circle",
    aspect: 1,
    d: "M50 0A50 50 0 1 1 49.999 0Z",
    preview: "M50 8A42 42 0 1 1 49.999 8Z",
  },
  {
    id: "Oval",
    label: "Oval",
    aspect: 1.38,
    d: "M50 14A50 36 0 1 1 49.999 14Z",
    preview: "M50 18A44 32 0 1 1 49.999 18Z",
  },
  {
    id: "Arch",
    label: "Arch",
    aspect: 0.78,
    d: "M12 100V44A38 38 0 0 1 88 44V100Z",
    preview: "M18 92V44A32 32 0 0 1 82 44V92Z",
  },
  {
    id: "Pill",
    label: "Pill",
    aspect: 1.85,
    d: "M26 24H74A26 26 0 0 1 74 76H26A26 26 0 0 1 26 24Z",
    preview: "M28 28H72A22 22 0 0 1 72 72H28A22 22 0 0 1 28 28Z",
  },
  {
    id: "Squircle",
    label: "Squircle",
    aspect: 1,
    d: "M50 0C86 0 100 14 100 50C100 86 86 100 50 100C14 100 0 86 0 50C0 14 14 0 50 0Z",
    preview:
      "M50 10C80 10 90 20 90 50C90 80 80 90 50 90C20 90 10 80 10 50C10 20 20 10 50 10Z",
  },
  {
    id: "Hexagon",
    label: "Hex",
    aspect: 0.88,
    d: "M50 0L93.3 25L93.3 75L50 100L6.7 75L6.7 25Z",
    preview: "M50 8L86 29L86 71L50 92L14 71L14 29Z",
  },
  {
    id: "Octagon",
    label: "Octagon",
    aspect: 1,
    d: "M29.3 0H70.7L100 29.3V70.7L70.7 100H29.3L0 70.7V29.3Z",
    preview: "M33 10H67L90 33V67L67 90H33L10 67V33Z",
  },
  {
    id: "Diamond",
    label: "Diamond",
    aspect: 1,
    d: "M50 0L100 50L50 100L0 50Z",
    preview: "M50 8L92 50L50 92L8 50Z",
  },
  {
    id: "Heart",
    label: "Heart",
    aspect: 1.04,
    d: "M50 95C39 85 2 58 2 32C2 12 18 2 33 2C42 2 47 7 50 14C53 7 58 2 67 2C82 2 98 12 98 32C98 58 61 85 50 95Z",
    preview:
      "M50 88C40 79 10 56 10 34C10 18 23 10 36 10C43 10 47 14 50 20C53 14 57 10 64 10C77 10 90 18 90 34C90 56 60 79 50 88Z",
  },
  {
    id: "Star",
    label: "Star",
    aspect: 1.05,
    d: "M50 0L64.1 30.6L97.6 34.6L72.8 57.4L79.4 90.5L50 74L20.6 90.5L27.2 57.4L2.4 34.6L35.9 30.6Z",
    preview: "M50 9L62 34L90 37L69 57L75 85L50 71L25 85L31 57L10 37L38 34Z",
  },
] as const;

export type FrameShapeId = (typeof FRAME_SHAPES)[number]["id"];
const SHAPE_IDS = [
  "Rectangle",
  "Rounded",
  "Circle",
  "Oval",
  "Arch",
  "Pill",
  "Squircle",
  "Hexagon",
  "Octagon",
  "Diamond",
  "Heart",
  "Star",
] as const;
const SHAPE_MAP = new Map<FrameShapeId, (typeof FRAME_SHAPES)[number]>(
  FRAME_SHAPES.map((s) => [s.id, s]),
);

// Stored on FabricObject as `photoFrame` (must be listed in FabricObject.customProperties).
// IMPORTANT: never include a key named "type", "src", "source", or forbidden Fabric keys.
const photoFrameSchema = z.object({
  version: z.literal(1).default(1),
  state: z.enum(["empty", "filled"]),
  shape: z.enum(SHAPE_IDS),
  fit: z.enum(["cover", "contain"]).default("cover"),
  zoom: z.number().min(1).max(3).default(1),
  focalX: z.number().min(-100).max(100).default(0),
  focalY: z.number().min(-100).max(100).default(0),
  bg: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .default("#e8edf5"),
  imageName: z.string().max(120).optional(),
});

export type PhotoFrame = z.infer<typeof photoFrameSchema>;
type FrameLayer = Layer & { photoFrame?: PhotoFrame };
type FrameGroup = Group & FrameLayer;

type CollageCell = readonly [col: number, row: number, cs: number, rs: number];
type CollageDef = {
  id: string;
  label: string;
  cols: number;
  rows: number;
  cells: readonly CollageCell[];
};

const COLLAGES: readonly CollageDef[] = [
  {
    id: "two-col",
    label: "2 Columns",
    cols: 2,
    rows: 1,
    cells: [
      [0, 0, 1, 1],
      [1, 0, 1, 1],
    ],
  },
  {
    id: "two-row",
    label: "2 Rows",
    cols: 1,
    rows: 2,
    cells: [
      [0, 0, 1, 1],
      [0, 1, 1, 1],
    ],
  },
  {
    id: "three-col",
    label: "3 Columns",
    cols: 3,
    rows: 1,
    cells: [
      [0, 0, 1, 1],
      [1, 0, 1, 1],
      [2, 0, 1, 1],
    ],
  },
  {
    id: "hero-left",
    label: "1 + 2 Left",
    cols: 2,
    rows: 2,
    cells: [
      [0, 0, 1, 2],
      [1, 0, 1, 1],
      [1, 1, 1, 1],
    ],
  },
  {
    id: "hero-top",
    label: "1 + 2 Top",
    cols: 2,
    rows: 2,
    cells: [
      [0, 0, 2, 1],
      [0, 1, 1, 1],
      [1, 1, 1, 1],
    ],
  },
  {
    id: "grid-2x2",
    label: "2 × 2 Grid",
    cols: 2,
    rows: 2,
    cells: [
      [0, 0, 1, 1],
      [1, 0, 1, 1],
      [0, 1, 1, 1],
      [1, 1, 1, 1],
    ],
  },
  {
    id: "editorial-5",
    label: "2 + 3 Split",
    cols: 6,
    rows: 2,
    cells: [
      [0, 0, 3, 1],
      [3, 0, 3, 1],
      [0, 1, 2, 1],
      [2, 1, 2, 1],
      [4, 1, 2, 1],
    ],
  },
  {
    id: "grid-3x2",
    label: "3 × 2 Grid",
    cols: 3,
    rows: 2,
    cells: [
      [0, 0, 1, 1],
      [1, 0, 1, 1],
      [2, 0, 1, 1],
      [0, 1, 1, 1],
      [1, 1, 1, 1],
      [2, 1, 1, 1],
    ],
  },
];

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));

function getShape(id: FrameShapeId) {
  return SHAPE_MAP.get(id) ?? FRAME_SHAPES[0];
}

function readFrameMeta(obj: FabricObject | undefined): PhotoFrame | null {
  if (!obj || !(obj instanceof Group)) return null;
  const layer = obj as FrameLayer;
  if (layer.role !== "photo-frame") return null;
  const parsed = photoFrameSchema.safeParse(layer.photoFrame);
  return parsed.success ? parsed.data : null;
}

function findInnerImage(group: Group): FabricImage | undefined {
  return group
    .getObjects()
    .find((child): child is FabricImage => child instanceof FabricImage);
}

function isFrameEditable(obj: FabricObject | undefined): boolean {
  return !!obj && obj.selectable !== false && obj.evented !== false;
}

function sanitizeName(raw: string): string {
  return raw
    .replace(/[\r\n\t<>"]/g, " ")
    .trim()
    .slice(0, 120);
}

function createClipPath(shapeId: FrameShapeId, frameW: number, frameH: number) {
  const def = getShape(shapeId);
  const clip = new Path(def.d, {
    fill: "#000000",
    stroke: null,
    strokeWidth: 0,
    originX: "center",
    originY: "center",
    left: 0,
    top: 0,
    absolutePositioned: false,
  });
  const natW = Math.max(1e-3, clip.width);
  const natH = Math.max(1e-3, clip.height);
  clip.set({
    scaleX: frameW / natW,
    scaleY: frameH / natH,
    left: 0,
    top: 0,
    originX: "center",
    originY: "center",
  });
  clip.setCoords();
  return clip;
}

// All placeholder primitives have strokeWidth: 0 and stay strictly inside
// [-frameW/2, +frameW/2] x [-frameH/2, +frameH/2], so fit-content Group size === frameW x frameH.
function buildPlaceholderChildren(
  frameW: number,
  frameH: number,
  bg: string,
): FabricObject[] {
  const hw = frameW / 2;
  const hh = frameH / 2;
  const minSide = Math.min(frameW, frameH);

  const backdrop = new Rect({
    width: frameW,
    height: frameH,
    left: 0,
    top: 0,
    originX: "center",
    originY: "center",
    fill: bg || "#dce7f5",
    stroke: null,
    strokeWidth: 0,
  });

  const children: FabricObject[] = [backdrop];

  if (minSide >= 14) {
    const sunR = clamp(minSide * 0.115, 2, Math.min(hw, hh) * 0.34);
    const sun = new Circle({
      radius: sunR,
      left: clamp(hw * 0.32, -hw + sunR, hw - sunR),
      top: clamp(-hh * 0.32, -hh + sunR, hh - sunR),
      originX: "center",
      originY: "center",
      fill: "#fff5d8",
      stroke: null,
      strokeWidth: 0,
    });

    const cw = clamp(Math.min(frameW * 0.34, minSide * 0.5), 4, frameW * 0.6);
    const ch = clamp(cw * 0.34, 2, frameH * 0.2);
    const cloud = new Rect({
      width: cw,
      height: ch,
      rx: ch / 2,
      ry: ch / 2,
      left: clamp(-hw * 0.3, -hw + cw / 2, hw - cw / 2),
      top: clamp(-hh * 0.2, -hh + ch / 2, hh - ch / 2),
      originX: "center",
      originY: "center",
      fill: "#f4f8fd",
      stroke: null,
      strokeWidth: 0,
    });

    const farD = `M ${-hw} ${hh * 0.36} Q ${-hw * 0.28} ${-hh * 0.08} ${hw * 0.32} ${hh * 0.34} Q ${hw * 0.68} ${hh * 0.14} ${hw} ${hh * 0.28} L ${hw} ${hh} L ${-hw} ${hh} Z`;
    const farHill = new Path(farD, {
      fill: "#a4bede",
      stroke: null,
      strokeWidth: 0,
      originX: "center",
      originY: "bottom",
      left: 0,
      top: hh,
    });

    const nearD = `M ${-hw} ${hh * 0.54} Q ${-hw * 0.5} ${hh * 0.26} ${-hw * 0.04} ${hh * 0.58} Q ${hw * 0.44} ${hh * 0.2} ${hw} ${hh * 0.5} L ${hw} ${hh} L ${-hw} ${hh} Z`;
    const nearHill = new Path(nearD, {
      fill: "#7897c3",
      stroke: null,
      strokeWidth: 0,
      originX: "center",
      originY: "bottom",
      left: 0,
      top: hh,
    });

    children.push(sun, cloud, farHill, nearHill);
  }

  return children;
}

function computeImagePlacement(
  natW: number,
  natH: number,
  frameW: number,
  frameH: number,
  meta: Pick<PhotoFrame, "fit" | "zoom" | "focalX" | "focalY">,
) {
  const baseScale =
    meta.fit === "cover"
      ? Math.max(frameW / natW, frameH / natH)
      : Math.min(frameW / natW, frameH / natH);
  const effScale = baseScale * clamp(meta.zoom, 1, 3);
  const fx = (clamp(meta.focalX, -100, 100) + 100) / 200;
  const fy = (clamp(meta.focalY, -100, 100) + 100) / 200;

  const maxVisW = frameW / effScale;
  const maxVisH = frameH / effScale;

  let cropX = 0;
  let visW = natW;
  let imgLeft = 0;
  if (maxVisW < natW) {
    visW = Math.min(natW, maxVisW);
    cropX = Math.max(0, natW - visW) * fx;
  } else {
    imgLeft = (fx - 0.5) * Math.max(0, frameW - visW * effScale);
  }

  let cropY = 0;
  let visH = natH;
  let imgTop = 0;
  if (maxVisH < natH) {
    visH = Math.min(natH, maxVisH);
    cropY = Math.max(0, natH - visH) * fy;
  } else {
    imgTop = (fy - 0.5) * Math.max(0, frameH - visH * effScale);
  }

  return {
    cropX,
    cropY,
    visW: Math.max(1e-3, visW),
    visH: Math.max(1e-3, visH),
    effScale,
    imgLeft,
    imgTop,
    canPanX: maxVisW < natW - 0.5 || frameW - visW * effScale > 0.5,
    canPanY: maxVisH < natH - 0.5 || frameH - visH * effScale > 0.5,
  };
}

function buildFrameGroup(
  frameW: number,
  frameH: number,
  meta: PhotoFrame,
  name: string,
  image?: FabricImage,
): FrameGroup {
  const safeW = Math.max(12, frameW);
  const safeH = Math.max(12, frameH);
  const isFilled = meta.state === "filled" && !!image;

  let children: FabricObject[];
  if (isFilled && image) {
    const orig = image.getOriginalSize();
    const natW = orig.width || image.width || 1;
    const natH = orig.height || image.height || 1;
    const p = computeImagePlacement(natW, natH, safeW, safeH, meta);

    const backdrop = new Rect({
      width: safeW,
      height: safeH,
      left: 0,
      top: 0,
      originX: "center",
      originY: "center",
      fill: meta.bg || "#e8edf5",
      stroke: null,
      strokeWidth: 0,
    });

    image.set({
      cropX: p.cropX,
      cropY: p.cropY,
      width: p.visW,
      height: p.visH,
      scaleX: p.effScale,
      scaleY: p.effScale,
      left: p.imgLeft,
      top: p.imgTop,
      originX: "center",
      originY: "center",
      stroke: null,
      strokeWidth: 0,
      selectable: true,
      evented: true,
    });
    image.setCoords();
    children = [backdrop, image];
  } else {
    children = buildPlaceholderChildren(safeW, safeH, meta.bg || "#dce7f5");
  }

  const group = new Group(children, {
    subTargetCheck: false,
    interactive: false,
    strokeWidth: 0,
  });

  // Set clipPath after groupInit so fit-content initialization never shifts it.
  const clip = createClipPath(meta.shape, safeW, safeH);
  (group as FrameLayer).set({
    clipPath: clip,
    name,
    role: "photo-frame",
    perPixelTargetFind: true,
    photoFrame: {
      version: 1,
      state: isFilled ? "filled" : "empty",
      shape: meta.shape,
      fit: meta.fit,
      zoom: clamp(meta.zoom, 1, 3),
      focalX: clamp(meta.focalX, -100, 100),
      focalY: clamp(meta.focalY, -100, 100),
      bg: /^#[0-9a-f]{6}$/i.test(meta.bg) ? meta.bg : "#dce7f5",
      ...(isFilled && meta.imageName
        ? { imageName: sanitizeName(meta.imageName) }
        : {}),
    },
    uid: uid(),
  });
  group.setCoords();
  return group as FrameGroup;
}

async function readValidatedImageFile(
  file: File,
): Promise<{ src: string; image: FabricImage; fileName: string }> {
  if (!ALLOWED_MIME.test(file.type)) {
    throw Error("Choose a PNG, JPEG, WebP, GIF, or AVIF image.");
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw Error("Image must be 15 MB or smaller.");
  }
  const src = await dataURL(file);
  if (!ALLOWED_DATA_URL.test(src)) {
    throw Error(
      "Only embedded PNG, JPEG, WebP, GIF, or AVIF images are supported.",
    );
  }
  const image = await FabricImage.fromURL(src);
  const { width, height } = image.getOriginalSize();
  if (!width || !height) {
    image.dispose();
    throw Error("Could not read image dimensions.");
  }
  return { src, image, fileName: sanitizeName(file.name) || "Photo" };
}

function defaultFrameSize(docW: number, docH: number, shapeId: FrameShapeId) {
  const def = getShape(shapeId);
  const base = Math.min(docW, docH) * 0.48;
  let w = def.aspect >= 1 ? base : base * def.aspect;
  let h = def.aspect >= 1 ? base / def.aspect : base;
  const maxW = docW * 0.78;
  const maxH = docH * 0.78;
  const scale = Math.min(1, maxW / w, maxH / h);
  w = Math.max(12, Math.round(w * scale));
  h = Math.max(12, Math.round(h * scale));
  return { w, h };
}

function cloneShadow(shadow: FabricObject["shadow"]): Shadow | null {
  if (!(shadow instanceof Shadow)) return null;
  const { type: _omit, ...opts } = shadow.toObject();
  return new Shadow(opts);
}

function collageShapeForStyle(
  style: string,
  preferred: FrameShapeId,
): FrameShapeId {
  if (style === "Rounded") return "Rounded";
  if (style === "Arch") return "Arch";
  if (style === "Match") return preferred;
  return "Rectangle";
}

function collageCornerRx(style: string, preferred: FrameShapeId): number {
  if (style === "Rounded") return 4;
  if (style === "Arch") return 14;
  if (style === "Match") {
    if (preferred === "Rectangle") return 0;
    if (preferred === "Circle" || preferred === "Oval" || preferred === "Pill")
      return 16;
    return 5;
  }
  return 0;
}

type FrameEdit = {
  newImage?: FabricImage;
  clearImage?: boolean;
  mergeKey?: string;
  statusText?: string;
};
function rebuildFrame(
  targetGroup: FrameGroup,
  patch: Partial<PhotoFrame>,
  options: FrameEdit,
) {
  const targetMeta = readFrameMeta(targetGroup)!;

  const frameW = Math.max(12, targetGroup.getScaledWidth());
  const frameH = Math.max(12, targetGroup.getScaledHeight());
  const center = targetGroup.getCenterPoint();
  const angle = targetGroup.angle;
  const flipX = targetGroup.flipX;
  const flipY = targetGroup.flipY;
  const opacity = targetGroup.opacity;
  const visible = targetGroup.visible;
  const prevUid = targetGroup.uid;
  const prevName = targetGroup.name || `${targetMeta.shape} frame`;
  const shadow = cloneShadow(targetGroup.shadow);

  const nextMeta: PhotoFrame = {
    ...targetMeta,
    ...patch,
    version: 1,
  };
  if (options.clearImage) {
    nextMeta.state = "empty";
    nextMeta.zoom = 1;
    nextMeta.focalX = 0;
    nextMeta.focalY = 0;
    nextMeta.bg = "#dce7f5";
    delete nextMeta.imageName;
  } else if (options.newImage) {
    nextMeta.state = "filled";
    nextMeta.zoom = 1;
    nextMeta.focalX = 0;
    nextMeta.focalY = 0;
  }

  let imgForBuild: FabricImage | undefined;
  if (!options.clearImage && nextMeta.state === "filled") {
    if (options.newImage) {
      imgForBuild = options.newImage;
    } else {
      const inner = findInnerImage(targetGroup);
      if (inner) {
        imgForBuild = new FabricImage(inner._originalElement, {
          filters: inner.filters.slice(),
        });
        imgForBuild.set({ photoLook: (inner as Layer).photoLook });
      }
    }
    if (!imgForBuild) {
      nextMeta.state = "empty";
    }
  }

  const isDefaultShapeName = prevName === `${targetMeta.shape} frame`;
  const nextName =
    patch.shape && isDefaultShapeName ? `${patch.shape} frame` : prevName;

  const next = buildFrameGroup(frameW, frameH, nextMeta, nextName, imgForBuild);
  next.set({
    angle,
    flipX,
    flipY,
    opacity,
    visible,
    shadow,
    uid: prevUid || next.uid,
    selectable: true,
    evented: true,
    scaleX: 1,
    scaleY: 1,
  });
  next.setPositionByOrigin(center, "center", "center");
  next.setCoords();

  return next;
}

function swapFrame(ed: Editor, from: FrameGroup, to: FrameGroup) {
  const index = ed.items.indexOf(from);
  ed.c.remove(from);
  ed.c.insertAt(index, to);
}

// Decode the whole set first. A bad file must leave all of the frames unchanged.
// Build a detached replacement so a failed batch cannot mutate its source page.
export async function filledFrameJson(target: Layer, file: File) {
  if (!readFrameMeta(target) || !isFrameEditable(target))
    throw Error("Choose an unlocked photo frame.");
  const { image, fileName } = await readValidatedImageFile(file);
  const frame = rebuildFrame(
    target as FrameGroup,
    { imageName: fileName, bg: "#e8edf5" },
    { newImage: image },
  );
  try {
    return frame.toObject();
  } finally {
    frame.dispose();
  }
}

export function placePhotos(ed: Editor, first: Layer, files: FileList | null) {
  if (
    !files?.length ||
    ed.page.locked ||
    !readFrameMeta(first) ||
    !isFrameEditable(first)
  )
    return;
  const extras = ed.items.filter(
    (o) =>
      o !== first &&
      o.visible &&
      isFrameEditable(o) &&
      readFrameMeta(o)?.state === "empty",
  );
  const targets = [first, ...extras] as FrameGroup[];
  if (files.length > targets.length)
    return ed.toast(
      "Choose up to " + targets.length + " photos for the available frames.",
    );
  const batch = Array.from(files);
  ed.run(async () => {
    const photos = [];
    for (const file of batch) photos.push(await readValidatedImageFile(file));
    if (
      ed.page.locked ||
      targets.some((o) => !ed.items.includes(o) || !isFrameEditable(o))
    )
      return;
    ed.c.discardActiveObject();
    const frames = photos.map(({ image, fileName }, i) =>
      rebuildFrame(
        targets[i],
        { imageName: fileName, bg: "#e8edf5" },
        { newImage: image },
      ),
    );
    frames.forEach((o, i) => swapFrame(ed, targets[i], o));
    ed.select([frames[0]]);
    ed.commit();
  });
}

export function FramesPanel({ ed }: { ed: Editor }) {
  const [selectedShape, setSelectedShape] = useState<FrameShapeId>("Rounded");
  const [gapPct, setGapPct] = useState(2);
  const [marginPct, setMarginPct] = useState(4);
  const [collageStyle, setCollageStyle] = useState("Rounded");
  const [dragging, setDragging] = useState(false);
  const [status, setStatus] = useState<{ text: string; error?: boolean }>();
  const statusTimer = useRef(0);
  const padRef = useRef<HTMLDivElement>(null);

  const pageLocked = !!ed.page.locked;
  const activeObj = ed.active;
  const activeMeta = readFrameMeta(activeObj);
  const activeGroup: FrameGroup | null =
    activeMeta && activeObj instanceof Group ? (activeObj as FrameGroup) : null;
  const activeLocked = !!activeGroup && !isFrameEditable(activeGroup);
  const controlsDisabled = pageLocked || activeLocked;
  const activeInnerImg = activeGroup ? findInnerImage(activeGroup) : undefined;
  const activePreviewSrc =
    activeMeta?.state === "filled" && activeInnerImg
      ? activeInnerImg.getSrc()
      : "";

  const activeCount = ed.c.getActiveObjects().length;
  const selectedFramesCount = ed.c
    .getActiveObjects()
    .filter((o) => !!readFrameMeta(o)).length;

  const canPanInfo = (() => {
    if (
      !activeGroup ||
      !activeMeta ||
      activeMeta.state !== "filled" ||
      !activeInnerImg
    ) {
      return { canPanX: true, canPanY: true };
    }
    const orig = activeInnerImg.getOriginalSize();
    const natW = orig.width || activeInnerImg.width || 1;
    const natH = orig.height || activeInnerImg.height || 1;
    const frameW = Math.max(12, activeGroup.getScaledWidth());
    const frameH = Math.max(12, activeGroup.getScaledHeight());
    const p = computeImagePlacement(natW, natH, frameW, frameH, activeMeta);
    return { canPanX: p.canPanX, canPanY: p.canPanY };
  })();

  function notify(text: string, error = false) {
    clearTimeout(statusTimer.current);
    setStatus({ text, error });
    if (error) ed.toast(text);
    statusTimer.current = window.setTimeout(() => setStatus(undefined), 3200);
  }

  useEffect(() => {
    return () => clearTimeout(statusTimer.current);
  }, []);

  useEffect(() => {
    setStatus(undefined);
  }, [ed.index, ed.projectKey]);

  function replaceActiveFrame(
    patch: Partial<PhotoFrame>,
    options: FrameEdit = {},
  ) {
    if (controlsDisabled || !activeGroup || !activeMeta) return;
    const next = rebuildFrame(activeGroup, patch, options);
    ed.c.discardActiveObject();
    swapFrame(ed, activeGroup, next);
    ed.c.setActiveObject(next);
    next.setCoords();
    ed.commit(ed.state, options.mergeKey || "");
    if (options.statusText) notify(options.statusText);
  }

  function insertEmptyFrame(shapeId: FrameShapeId) {
    if (pageLocked) return;
    setSelectedShape(shapeId);
    const { w, h } = defaultFrameSize(ed.w, ed.h, shapeId);
    const meta: PhotoFrame = {
      version: 1,
      state: "empty",
      shape: shapeId,
      fit: "cover",
      zoom: 1,
      focalX: 0,
      focalY: 0,
      bg: "#dce7f5",
    };
    const frame = buildFrameGroup(w, h, meta, `${shapeId} frame`);
    ed.insert(frame);
    notify(`Added ${shapeId.toLowerCase()} frame`);
  }

  function handleFileAsNewFrame(file?: File) {
    if (!file || pageLocked) return;
    const targetPageId = ed.page.id;
    const shapeId = selectedShape;
    void ed.run(async () => {
      try {
        const { image, fileName } = await readValidatedImageFile(file);
        if (ed.page.id !== targetPageId || ed.page.locked) {
          image.dispose();
          return;
        }
        const { w, h } = defaultFrameSize(ed.w, ed.h, shapeId);
        const meta: PhotoFrame = {
          version: 1,
          state: "filled",
          shape: shapeId,
          fit: "cover",
          zoom: 1,
          focalX: 0,
          focalY: 0,
          bg: "#e8edf5",
          imageName: fileName,
        };
        const frame = buildFrameGroup(w, h, meta, `${shapeId} frame`, image);
        ed.insert(frame);
        notify(`Added ${shapeId.toLowerCase()} photo frame`);
      } catch (err) {
        notify(
          err instanceof Error ? err.message : "Could not load that image.",
          true,
        );
      }
    });
  }

  function insertCollage(collage: CollageDef) {
    if (pageLocked) return;
    const unit = Math.min(ed.w, ed.h);
    const pad = (marginPct / 100) * unit;
    const gap = (gapPct / 100) * unit;
    const innerW = ed.w - 2 * pad;
    const innerH = ed.h - 2 * pad;
    const cellW = (innerW - (collage.cols - 1) * gap) / collage.cols;
    const cellH = (innerH - (collage.rows - 1) * gap) / collage.rows;

    if (cellW < 12 || cellH < 12) {
      notify("Reduce margin or gap so each frame fits on this page.", true);
      return;
    }

    const shapeId = collageShapeForStyle(collageStyle, selectedShape);
    const before = ed.state;
    const created: FrameGroup[] = [];

    for (let i = 0; i < collage.cells.length; i++) {
      const [col, row, cs, rs] = collage.cells[i];
      const w = cs * cellW + (cs - 1) * gap;
      const h = rs * cellH + (rs - 1) * gap;
      const cx = pad + col * (cellW + gap) + w / 2;
      const cy = pad + row * (cellH + gap) + h / 2;

      const meta: PhotoFrame = {
        version: 1,
        state: "empty",
        shape: shapeId,
        fit: "cover",
        zoom: 1,
        focalX: 0,
        focalY: 0,
        bg: "#dce7f5",
      };
      const frame = buildFrameGroup(w, h, meta, `Frame ${i + 1}`);
      frame.setPositionByOrigin(new Point(cx, cy), "center", "center");
      frame.setCoords();
      created.push(frame);
    }

    ed.setTool("Select");
    ed.c.discardActiveObject();
    ed.c.add(...created);
    if (created[0]) ed.c.setActiveObject(created[0]);
    ed.commit(before);
    ed.onInsert();
    notify(`Added ${created.length} editable frames`);
  }

  function updateFocalFromPointer(e: ReactPointerEvent<HTMLDivElement>) {
    if (controlsDisabled || !activeMeta || activeMeta.state !== "filled")
      return;
    const rect = padRef.current?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return;
    const nx = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    const ny = clamp((e.clientY - rect.top) / rect.height, 0, 1);
    const focalX = Math.round(nx * 200 - 100);
    const focalY = Math.round(ny * 200 - 100);
    replaceActiveFrame(
      { focalX, focalY },
      { mergeKey: `frame-focal:${activeGroup?.uid || ""}` },
    );
  }

  function onDropFile(e: DragEvent<HTMLLabelElement>) {
    e.stopPropagation();
    e.preventDefault();
    setDragging(false);
    if (activeGroup) placePhotos(ed, activeGroup, e.dataTransfer.files);
  }

  const activeShapeDef = activeMeta ? getShape(activeMeta.shape) : undefined;
  const rx = collageCornerRx(collageStyle, selectedShape);

  return (
    <div className="framesPanel">
      {pageLocked && (
        <div className="framesPanel-notice" role="status">
          <Lock size={15} />
          <span>This page is locked. Unlock it to add or edit frames.</span>
        </div>
      )}

      {!activeGroup && selectedFramesCount > 1 && activeCount > 1 && (
        <div className="framesPanel-notice" role="status">
          <LayoutGrid size={15} />
          <span>
            {selectedFramesCount} frames selected. Click a single frame to
            upload a photo or adjust crop.
          </span>
        </div>
      )}

      {activeGroup && activeMeta && (
        <section className="framesPanel-section" aria-label="Selected frame">
          <div className="framesPanel-heading">
            <b>{activeGroup.name || `${activeMeta.shape} frame`}</b>
            <span className="framesPanel-badge">
              {activeMeta.state === "filled" ? "Photo" : "Placeholder"}
            </span>
          </div>

          {activeLocked && (
            <div className="framesPanel-notice" role="status">
              <Lock size={15} />
              <span>
                This frame is locked. Unlock it in Layers to edit its photo or
                shape.
              </span>
            </div>
          )}

          <div className="framesPanel-inspector">
            {activeMeta.state === "empty" ? (
              <label
                className={
                  "framesPanel-drop" + (controlsDisabled ? " is-disabled" : "")
                }
                data-drag={dragging ? "true" : undefined}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!controlsDisabled) setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDropFile}
              >
                <Upload size={18} />
                <strong>Place a photo</strong>
                <span>Drop photos here or onto the canvas</span>
                <input
                  type="file"
                  disabled={controlsDisabled}
                  accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                  multiple
                  aria-label="Place photo in frame"
                  onChange={(e) => {
                    placePhotos(ed, activeGroup, e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>
            ) : (
              <>
                <div className="framesPanel-mediaRow">
                  <div className="framesPanel-previewThumb">
                    {activePreviewSrc && (
                      <img src={activePreviewSrc} alt="Frame photo preview" />
                    )}
                  </div>
                  <div className="framesPanel-mediaMeta">
                    <b>{activeMeta.imageName || "Placed photo"}</b>
                    <small>
                      {Math.round(activeGroup.getScaledWidth())} ×{" "}
                      {Math.round(activeGroup.getScaledHeight())} px
                    </small>
                  </div>
                </div>
                <div className="framesPanel-actions">
                  <label
                    className={
                      "framesPanel-uploadBtn" +
                      (controlsDisabled ? " is-disabled" : "")
                    }
                  >
                    <Upload size={14} />
                    Replace photo
                    <input
                      type="file"
                      disabled={controlsDisabled}
                      accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                      aria-label="Replace frame photo"
                      onChange={(e) => {
                        placePhotos(ed, activeGroup, e.target.files);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  <Icon
                    icon={Trash2}
                    title="Clear photo"
                    className="framesPanel-clearBtn"
                    disabled={controlsDisabled}
                    onClick={() =>
                      replaceActiveFrame(
                        {},
                        {
                          clearImage: true,
                          statusText: "Frame cleared to placeholder",
                        },
                      )
                    }
                  />
                </div>
              </>
            )}

            <div className="framesPanel-controls">
              <div className="framesPanel-sublabel">
                <b>Shape</b>
                <span>{activeMeta.shape}</span>
              </div>
              <div className="framesPanel-shapeRow is-compact">
                {FRAME_SHAPES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    disabled={controlsDisabled}
                    title={s.id}
                    aria-label={`Change frame shape to ${s.id}`}
                    aria-pressed={activeMeta.shape === s.id}
                    className={
                      "framesPanel-shapeBtn" +
                      (activeMeta.shape === s.id ? " is-active" : "")
                    }
                    onClick={() =>
                      replaceActiveFrame(
                        { shape: s.id },
                        { statusText: `Shape changed to ${s.id}` },
                      )
                    }
                  >
                    <svg viewBox="0 0 100 100" aria-hidden="true">
                      <path d={s.preview} fill="currentColor" />
                    </svg>
                  </button>
                ))}
              </div>
            </div>

            {activeMeta.state === "filled" && (
              <>
                <div className="framesPanel-controls">
                  <div className="framesPanel-sublabel">
                    <b>Fit mode</b>
                  </div>
                  <Options
                    disabled={controlsDisabled}
                    items={["Cover", "Contain"]}
                    value={activeMeta.fit === "contain" ? "Contain" : "Cover"}
                    set={(v) =>
                      replaceActiveFrame(
                        { fit: v === "Contain" ? "contain" : "cover" },
                        { statusText: `Fit set to ${v}` },
                      )
                    }
                  />
                </div>

                {activeMeta.fit === "contain" && (
                  <div className="framesPanel-bgRow">
                    <span>Frame backdrop</span>
                    <Swatch
                      title="Frame backdrop colour"
                      color={activeMeta.bg}
                      set={(bg) => {
                        if (controlsDisabled) return;
                        replaceActiveFrame(
                          { bg },
                          { mergeKey: `frame-bg:${activeGroup.uid || ""}` },
                        );
                      }}
                    />
                  </div>
                )}

                <Slider
                  title="Zoom"
                  disabled={controlsDisabled}
                  min={100}
                  max={300}
                  step={1}
                  suffix="%"
                  value={Math.round(activeMeta.zoom * 100)}
                  set={(pct) =>
                    replaceActiveFrame(
                      { zoom: clamp(pct / 100, 1, 3) },
                      { mergeKey: `frame-zoom:${activeGroup.uid || ""}` },
                    )
                  }
                />

                <div className="framesPanel-controls">
                  <div className="framesPanel-sublabel">
                    <b>Focal point</b>
                    <button
                      type="button"
                      disabled={
                        controlsDisabled ||
                        (activeMeta.focalX === 0 && activeMeta.focalY === 0)
                      }
                      className="framesPanel-resetLink"
                      onClick={() =>
                        replaceActiveFrame(
                          { focalX: 0, focalY: 0 },
                          { statusText: "Focal point centered" },
                        )
                      }
                    >
                      <RotateCcw size={11} />
                      Center
                    </button>
                  </div>

                  <div className="framesPanel-focalWrap">
                    <div
                      ref={padRef}
                      role="application"
                      aria-label="Drag to adjust photo focal point"
                      className={
                        "framesPanel-focalPad" +
                        (controlsDisabled ? " is-disabled" : "")
                      }
                      onDoubleClick={() => {
                        if (!controlsDisabled)
                          replaceActiveFrame({ focalX: 0, focalY: 0 });
                      }}
                      onPointerDown={(e) => {
                        if (controlsDisabled) return;
                        e.currentTarget.setPointerCapture(e.pointerId);
                        updateFocalFromPointer(e);
                      }}
                      onPointerMove={(e) => {
                        if (
                          controlsDisabled ||
                          !e.currentTarget.hasPointerCapture(e.pointerId)
                        )
                          return;
                        updateFocalFromPointer(e);
                      }}
                    >
                      {activeShapeDef && (
                        <svg
                          viewBox="0 0 100 100"
                          preserveAspectRatio="none"
                          aria-hidden="true"
                        >
                          <path
                            d={activeShapeDef.preview}
                            fill="var(--wash)"
                            stroke="var(--border)"
                            strokeWidth="2"
                          />
                        </svg>
                      )}
                      <span className="framesPanel-focalAxisX" />
                      <span className="framesPanel-focalAxisY" />
                      <span
                        className="framesPanel-focalDot"
                        style={{
                          left: `${(activeMeta.focalX + 100) / 2}%`,
                          top: `${(activeMeta.focalY + 100) / 2}%`,
                        }}
                      />
                    </div>
                    <div className="framesPanel-focalSliders">
                      <Slider
                        title="X"
                        disabled={controlsDisabled}
                        min={-100}
                        max={100}
                        step={1}
                        suffix="%"
                        value={Math.round(activeMeta.focalX)}
                        set={(focalX) =>
                          replaceActiveFrame(
                            { focalX },
                            {
                              mergeKey: `frame-focal:${activeGroup.uid || ""}`,
                            },
                          )
                        }
                      />
                      <Slider
                        title="Y"
                        disabled={controlsDisabled}
                        min={-100}
                        max={100}
                        step={1}
                        suffix="%"
                        value={Math.round(activeMeta.focalY)}
                        set={(focalY) =>
                          replaceActiveFrame(
                            { focalY },
                            {
                              mergeKey: `frame-focal:${activeGroup.uid || ""}`,
                            },
                          )
                        }
                      />
                    </div>
                  </div>
                  {activeMeta.fit === "cover" &&
                    (!canPanInfo.canPanX || !canPanInfo.canPanY) && (
                      <div className="framesPanel-hint">
                        Zoom in above 100% to pan along both axes.
                      </div>
                    )}
                </div>
                {activeInnerImg && <PhotoLooks ed={ed} o={activeInnerImg} />}
              </>
            )}
          </div>
        </section>
      )}

      <section className="framesPanel-section" aria-label="Add photo frame">
        <div className="framesPanel-heading">
          <b>Photo frames</b>
          <span className="framesPanel-hint">Click to insert</span>
        </div>

        <div className="framesPanel-shapeRow">
          {FRAME_SHAPES.map((s) => (
            <button
              key={s.id}
              type="button"
              disabled={pageLocked}
              title={`Add ${s.id} frame`}
              aria-label={`Add ${s.id} frame`}
              className={
                "framesPanel-shapeBtn" +
                (!activeGroup && selectedShape === s.id ? " is-active" : "")
              }
              onClick={() => insertEmptyFrame(s.id)}
            >
              <svg viewBox="0 0 100 100" aria-hidden="true">
                <path d={s.preview} fill="currentColor" />
              </svg>
              <span>{s.label}</span>
            </button>
          ))}
        </div>

        {!activeGroup && (
          <label
            className={
              "framesPanel-insertPhotoBtn" + (pageLocked ? " is-disabled" : "")
            }
          >
            <ImagePlus size={15} />
            Insert {selectedShape.toLowerCase()} with photo
            <input
              type="file"
              disabled={pageLocked}
              accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
              aria-label="Insert new frame with photo"
              onChange={(e) => {
                handleFileAsNewFrame(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
        )}
      </section>

      <div className="framesPanel-divider" />

      <section className="framesPanel-section" aria-label="Collage grids">
        <div className="framesPanel-heading">
          <b>Collage grids</b>
          <span className="framesPanel-hint">Separate layers</span>
        </div>

        <div className="framesPanel-controls">
          <Options
            disabled={pageLocked}
            items={["Sharp", "Rounded", "Arch", "Match"]}
            value={collageStyle}
            set={setCollageStyle}
          />
          <Slider
            title="Gap"
            disabled={pageLocked}
            min={0}
            max={8}
            step={0.5}
            suffix="%"
            value={gapPct}
            set={setGapPct}
          />
          <Slider
            title="Margin"
            disabled={pageLocked}
            min={0}
            max={12}
            step={0.5}
            suffix="%"
            value={marginPct}
            set={setMarginPct}
          />
        </div>

        <div className="framesPanel-collageGrid">
          {COLLAGES.map((c) => {
            const vbW = 160;
            const vbH = 100;
            const padPx = clamp((marginPct / 100) * 80, 0, 18);
            const gapPx = clamp((gapPct / 100) * 80, 0, 12);
            const innerW = vbW - 2 * padPx;
            const innerH = vbH - 2 * padPx;
            const cw = Math.max(2, (innerW - (c.cols - 1) * gapPx) / c.cols);
            const ch = Math.max(2, (innerH - (c.rows - 1) * gapPx) / c.rows);
            return (
              <button
                key={c.id}
                type="button"
                disabled={pageLocked}
                aria-label={`Add ${c.label} collage (${c.cells.length} frames)`}
                className="framesPanel-collageBtn"
                onClick={() => insertCollage(c)}
              >
                <svg
                  className="framesPanel-collagePreview"
                  viewBox={`0 0 ${vbW} ${vbH}`}
                  aria-hidden="true"
                >
                  {c.cells.map(([col, row, cs, rs], idx) => {
                    const x = padPx + col * (cw + gapPx);
                    const y = padPx + row * (ch + gapPx);
                    const w = Math.max(2, cs * cw + (cs - 1) * gapPx);
                    const h = Math.max(2, rs * ch + (rs - 1) * gapPx);
                    const cellShape = collageShapeForStyle(
                      collageStyle,
                      selectedShape,
                    );
                    if (cellShape === "Rectangle" || cellShape === "Rounded") {
                      return (
                        <rect
                          key={idx}
                          x={x}
                          y={y}
                          width={w}
                          height={h}
                          rx={Math.min(rx, w / 2, h / 2)}
                          fill="var(--wash)"
                          stroke="var(--accent)"
                          strokeWidth="1.5"
                        />
                      );
                    }
                    const def = getShape(cellShape);
                    return (
                      <svg
                        key={idx}
                        x={x}
                        y={y}
                        width={w}
                        height={h}
                        viewBox="-2 -2 104 104"
                        preserveAspectRatio="none"
                      >
                        <path
                          d={def.d}
                          fill="var(--wash)"
                          stroke="var(--accent)"
                          strokeWidth="1.5"
                          vectorEffect="non-scaling-stroke"
                        />
                      </svg>
                    );
                  })}
                </svg>
                <div className="framesPanel-collageLabel">
                  <span>{c.label}</span>
                  <small>{c.cells.length}</small>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <div
        className={"framesPanel-status" + (status?.error ? " is-error" : "")}
        role="status"
      >
        {status?.text ||
          "Local images only. Each frame stays editable and undoable."}
      </div>
    </div>
  );
}

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type JSX,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from "react";
import { IText } from "fabric";
import {
  AlertTriangle,
  ArrowRightLeft,
  Check,
  CopyPlus,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { Editor, type Page } from "./editor";
import { uid } from "./project";
import { presets } from "./sizes";
import { readLayout, type Layout } from "./guides";
import "./variants.css";

const MIN_SIZE = 16;
const MAX_SIZE = 8192;
const MAX_PROJECT_PAGES = 500;
const MAX_BATCH = 24;
const MAX_PAGE_NAME = 80;

const SOCIAL_SET = [
  "Instagram post",
  "Square post",
  "Story",
  "X post",
  "X header",
  "LinkedIn post",
];

type FitMode = "contain" | "cover";
type AnchorCoord = 0 | 0.5 | 1;

type AnchorPoint = {
  id: string;
  label: string;
  ax: AnchorCoord;
  ay: AnchorCoord;
};

const ANCHORS: AnchorPoint[] = [
  { id: "tl", label: "Top-left", ax: 0, ay: 0 },
  { id: "t", label: "Top", ax: 0.5, ay: 0 },
  { id: "tr", label: "Top-right", ax: 1, ay: 0 },
  { id: "l", label: "Left", ax: 0, ay: 0.5 },
  { id: "c", label: "Center", ax: 0.5, ay: 0.5 },
  { id: "r", label: "Right", ax: 1, ay: 0.5 },
  { id: "bl", label: "Bottom-left", ax: 0, ay: 1 },
  { id: "b", label: "Bottom", ax: 0.5, ay: 1 },
  { id: "br", label: "Bottom-right", ax: 1, ay: 1 },
];

type TargetSize = {
  id: string;
  label: string;
  w: number;
  h: number;
  category?: string;
  custom?: boolean;
};

type Transform = {
  s: number;
  tx: number;
  ty: number;
  padPx: number;
  availW: number;
  availH: number;
};

type SanitizedPageJson = {
  objects: Record<string, unknown>[];
  version?: string;
  background?: unknown;
};

const PRESET_TARGETS: TargetSize[] = presets.map(([label, w, h, category]) => ({
  id: `preset:${label}`,
  label,
  w,
  h,
  category,
}));

function validSize(n: number): boolean {
  return Number.isInteger(n) && n >= MIN_SIZE && n <= MAX_SIZE;
}

function parseStrictInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const n = Number(trimmed);
  return validSize(n) ? n : null;
}

function numOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function sanitizePageJson(raw: unknown): SanitizedPageJson {
  const src = (raw && typeof raw === "object" ? raw : {}) as Record<
    string,
    unknown
  >;
  const out: SanitizedPageJson = {
    objects: Array.isArray(src.objects)
      ? (src.objects as Record<string, unknown>[])
      : [],
  };
  if (typeof src.version === "string") out.version = src.version;
  if (src.background !== undefined) out.background = src.background;
  return out;
}

function computeTransform(
  sw: number,
  sh: number,
  tw: number,
  th: number,
  fitMode: FitMode,
  paddingPct: number,
  ax: AnchorCoord,
  ay: AnchorCoord,
): Transform {
  const padPx = Math.min(tw, th) * (paddingPct / 100);
  const availW = Math.max(1, tw - 2 * padPx);
  const availH = Math.max(1, th - 2 * padPx);
  const s =
    fitMode === "cover"
      ? Math.max(availW / sw, availH / sh)
      : Math.min(availW / sw, availH / sh);
  const tx = padPx + (availW - sw * s) * ax;
  const ty = padPx + (availH - sh * s) * ay;
  return { s, tx, ty, padPx, availW, availH };
}

function computeBackdropTransform(
  sw: number,
  sh: number,
  tw: number,
  th: number,
): { s: number; tx: number; ty: number } {
  const s = Math.max(tw / sw, th / sh);
  const tx = (tw - sw * s) * 0.5;
  const ty = (th - sh * s) * 0.5;
  return { s, tx, ty };
}

function reassignUids(obj: Record<string, unknown>) {
  obj.uid = uid();
  if (Array.isArray(obj.objects)) {
    for (const child of obj.objects) {
      if (child && typeof child === "object") {
        reassignUids(child as Record<string, unknown>);
      }
    }
  }
}

function applyTransformToObject(
  obj: Record<string, unknown>,
  s: number,
  tx: number,
  ty: number,
) {
  obj.left = tx + numOr(obj.left, 0) * s;
  obj.top = ty + numOr(obj.top, 0) * s;
  obj.scaleX = numOr(obj.scaleX, 1) * s;
  obj.scaleY = numOr(obj.scaleY, 1) * s;

  const clip = obj.clipPath;
  if (
    clip &&
    typeof clip === "object" &&
    (clip as Record<string, unknown>).absolutePositioned
  ) {
    const c = clip as Record<string, unknown>;
    c.left = tx + numOr(c.left, 0) * s;
    c.top = ty + numOr(c.top, 0) * s;
    c.scaleX = numOr(c.scaleX, 1) * s;
    c.scaleY = numOr(c.scaleY, 1) * s;
  }
}

function transformLayout(
  layout: Layout | undefined,
  sw: number,
  sh: number,
  tw: number,
  th: number,
  fg: Transform,
): Layout | undefined {
  if (!layout) return undefined;
  const mapAxis = (
    vals: number[],
    srcLen: number,
    dstLen: number,
    offset: number,
  ): number[] => {
    const out: number[] = [];
    const seen = new Set<string>();
    for (const g of vals) {
      const mapped = (offset + g * srcLen * fg.s) / dstLen;
      if (!Number.isFinite(mapped) || mapped <= 0.0005 || mapped >= 0.9995) {
        continue;
      }
      const key = mapped.toFixed(6);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(Number(mapped.toFixed(6)));
      if (out.length >= 64) break;
    }
    return out;
  };

  return readLayout({
    x: mapAxis(layout.x, sw, tw, fg.tx),
    y: mapAxis(layout.y, sh, th, fg.ty),
    locked: layout.locked,
    columns: layout.columns,
    rows: layout.rows,
    margin: layout.margin,
    gap: layout.gap,
  });
}

function formatRatio(w: number, h: number): string {
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const d = gcd(w, h);
  const rw = Math.round(w / d);
  const rh = Math.round(h / d);
  if (rw <= 24 && rh <= 24) return `${rw}:${rh}`;
  const decimal = w / h;
  return decimal >= 1
    ? `${decimal.toFixed(2)}:1`
    : `1:${(1 / decimal).toFixed(2)}`;
}

function aspectBox(w: number, h: number, maxW: number, maxH: number) {
  const scale = Math.min(maxW / w, maxH / h);
  return {
    width: Math.max(8, Math.round(w * scale)),
    height: Math.max(8, Math.round(h * scale)),
  };
}

export function Variants({
  ed,
  close,
}: {
  ed: Editor;
  close: () => void;
}): JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pointerDownOnBackdrop = useRef(false);
  const fitRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const anchorRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const titleId = useId();
  const searchId = useId();
  const customWId = useId();
  const customHId = useId();
  const customLabelId = useId();
  const paddingRangeId = useId();
  const paddingNumId = useId();
  const backdropId = useId();

  const [query, setQuery] = useState("");
  const [selectedPresetIds, setSelectedPresetIds] = useState<string[]>([]);
  const [customSizes, setCustomSizes] = useState<TargetSize[]>([]);
  const [customW, setCustomW] = useState("1200");
  const [customH, setCustomH] = useState("630");
  const [customLabel, setCustomLabel] = useState("");
  const [customError, setCustomError] = useState("");

  const [fitMode, setFitMode] = useState<FitMode>("contain");
  const [fillBackdrop, setFillBackdrop] = useState(true);
  const [paddingPct, setPaddingPct] = useState(0);
  const [anchorIdx, setAnchorIdx] = useState(4); // Center (0.5, 0.5)

  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [canvasBg, setCanvasBg] = useState("#ffffff");
  const [actionError, setActionError] = useState("");

  const sourcePage = ed.page;
  const sourceW = sourcePage.w;
  const sourceH = sourcePage.h;
  const sourceName = sourcePage.name?.trim() || "Current page";
  const backdropCount = useMemo(
    () => ed.items.filter((o) => o.backdrop).length,
    [ed, ed.revision, ed.index, ed.projectKey],
  );

  // Open modal dialog cleanly on mount and close on unmount.
  useEffect(() => {
    const el = dialogRef.current;
    if (el && !el.open) el.showModal();
    return () => {
      if (el?.open) el.close();
    };
  }, []);

  // Capture source page preview snapshot once for the active source page.
  useEffect(() => {
    const bg =
      typeof ed.c.backgroundColor === "string" && ed.c.backgroundColor.trim()
        ? ed.c.backgroundColor
        : "#ffffff";
    setCanvasBg(bg);

    if (ed.home || ed.w <= 0 || ed.h <= 0) {
      setPreviewUrl("");
      return;
    }
    try {
      const scale = Math.min(480 / ed.w, 480 / ed.h);
      const url = ed.bitmap(scale).toDataURL("image/png");
      setPreviewUrl(url);
    } catch {
      setPreviewUrl("");
    }
  }, [ed, ed.home, ed.w, ed.h, ed.page.id]);

  const filteredPresets = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return PRESET_TARGETS;
    return PRESET_TARGETS.filter((p) => {
      const dims = `${p.w}x${p.h}`;
      const dimsNice = `${p.w}×${p.h}`;
      const ratio = formatRatio(p.w, p.h);
      return (
        p.label.toLowerCase().includes(q) ||
        dims.includes(q) ||
        dimsNice.includes(q) ||
        ratio.includes(q) ||
        (p.category ?? "").toLowerCase().includes(q)
      );
    });
  }, [query]);

  const selectedTargets = useMemo<TargetSize[]>(() => {
    const presetSet = new Set(selectedPresetIds);
    const chosenPresets = PRESET_TARGETS.filter((p) => presetSet.has(p.id));
    return [...chosenPresets, ...customSizes];
  }, [selectedPresetIds, customSizes]);

  const anchor = ANCHORS[anchorIdx];
  const remainingSlots = Math.max(0, MAX_PROJECT_PAGES - ed.pages.length);
  const selectedCount = selectedTargets.length;
  const overBatch = selectedCount > MAX_BATCH;
  const overProjectLimit = selectedCount > remainingSlots;

  let warningMessage = "";
  if (ed.home) {
    warningMessage = "Open a design page before creating resize copies.";
  } else if (remainingSlots === 0) {
    warningMessage = `Project limit reached (${MAX_PROJECT_PAGES} pages max).`;
  } else if (overBatch) {
    warningMessage = `Select up to ${MAX_BATCH} sizes per batch (${selectedCount} selected).`;
  } else if (overProjectLimit) {
    warningMessage = `Only ${remainingSlots} page ${remainingSlots === 1 ? "slot" : "slots"} left in this project (${MAX_PROJECT_PAGES} max).`;
  }

  const canCreate =
    !ed.home &&
    !ed.busy &&
    selectedCount > 0 &&
    remainingSlots > 0 &&
    !overBatch &&
    !overProjectLimit;

  function togglePreset(id: string) {
    setActionError("");
    setSelectedPresetIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function removeTarget(target: TargetSize) {
    setActionError("");
    if (target.custom) {
      setCustomSizes((prev) => prev.filter((item) => item.id !== target.id));
    } else {
      setSelectedPresetIds((prev) => prev.filter((id) => id !== target.id));
    }
  }

  function selectSocialSet() {
    setActionError("");
    const ids = SOCIAL_SET.map((name) => `preset:${name}`).filter((id) =>
      PRESET_TARGETS.some((p) => p.id === id),
    );
    setSelectedPresetIds(ids);
  }

  function clearSelection() {
    setActionError("");
    setSelectedPresetIds([]);
    setCustomSizes([]);
  }

  function swapCustomDimensions() {
    setCustomW(customH);
    setCustomH(customW);
    setCustomError("");
  }

  function addCustomSize() {
    setActionError("");
    const w = parseStrictInt(customW);
    const h = parseStrictInt(customH);
    if (w === null || h === null) {
      setCustomError(
        `Enter whole-pixel dimensions between ${MIN_SIZE} and ${MAX_SIZE}.`,
      );
      return;
    }
    const label = customLabel.trim().slice(0, 48) || `${w} × ${h}`;
    const next: TargetSize = {
      id: `custom:${uid()}`,
      label,
      w,
      h,
      custom: true,
    };
    setCustomSizes((prev) => [...prev, next]);
    setCustomLabel("");
    setCustomError("");
  }

  function handleCustomKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      addCustomSize();
    }
  }

  function handlePaddingChange(raw: string) {
    const num = Number(raw);
    if (!Number.isFinite(num)) {
      setPaddingPct(0);
      return;
    }
    setPaddingPct(Math.max(0, Math.min(25, Math.round(num))));
  }

  function handleAnchorKeyDown(
    e: KeyboardEvent<HTMLButtonElement>,
    idx: number,
  ) {
    const row = Math.floor(idx / 3);
    const col = idx % 3;
    let next = idx;
    if (e.key === "ArrowLeft") next = row * 3 + ((col + 2) % 3);
    else if (e.key === "ArrowRight") next = row * 3 + ((col + 1) % 3);
    else if (e.key === "ArrowUp") next = ((row + 2) % 3) * 3 + col;
    else if (e.key === "ArrowDown") next = ((row + 1) % 3) * 3 + col;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = 8;
    else return;
    e.preventDefault();
    setAnchorIdx(next);
    anchorRefs.current[next]?.focus();
  }

  function handleFitKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if (
      e.key === "ArrowLeft" ||
      e.key === "ArrowRight" ||
      e.key === "ArrowUp" ||
      e.key === "ArrowDown"
    ) {
      e.preventDefault();
      const nextMode: FitMode = fitMode === "contain" ? "cover" : "contain";
      setFitMode(nextMode);
      fitRefs.current[nextMode === "contain" ? 0 : 1]?.focus();
    }
  }

  function handleBackdropPointerDown(e: PointerEvent<HTMLDialogElement>) {
    pointerDownOnBackdrop.current = e.target === dialogRef.current;
  }

  function handleBackdropClick(e: MouseEvent<HTMLDialogElement>) {
    if (e.target === dialogRef.current && pointerDownOnBackdrop.current) {
      close();
    }
    pointerDownOnBackdrop.current = false;
  }

  function createCopies() {
    if (!canCreate) return;
    setActionError("");
    ed.run(async () => {
      if (ed.home) {
        setActionError("Open a design page before creating resize copies.");
        return;
      }
      if (ed.active instanceof IText && ed.active.isEditing) {
        ed.active.exitEditing();
      }
      ed.c.discardActiveObject();

      const before = ed.state;
      const srcPage = before.pages[before.index];
      const sw = srcPage.w;
      const sh = srcPage.h;
      const baseName = srcPage.name?.trim() || "Page";
      const templateJson = sanitizePageJson(ed.c.toObject());
      const slots = Math.max(0, MAX_PROJECT_PAGES - before.pages.length);

      if (slots <= 0) {
        setActionError(
          `Project limit reached (${MAX_PROJECT_PAGES} pages max).`,
        );
        return;
      }

      const batch = selectedTargets.slice(0, Math.min(MAX_BATCH, slots));
      const created: Page[] = batch.map((target) => {
        const clonedJson = structuredClone(templateJson);
        const fgT = computeTransform(
          sw,
          sh,
          target.w,
          target.h,
          fitMode,
          paddingPct,
          anchor.ax,
          anchor.ay,
        );
        const bgT = computeBackdropTransform(sw, sh, target.w, target.h);

        for (const rawObj of clonedJson.objects) {
          if (!rawObj || typeof rawObj !== "object") continue;
          reassignUids(rawObj);
          const isBackdrop = rawObj.backdrop === true;
          const t =
            isBackdrop && fillBackdrop && fitMode === "contain" ? bgT : fgT;
          applyTransformToObject(rawObj, t.s, t.tx, t.ty);
        }

        const transformedLayout = transformLayout(
          srcPage.layout,
          sw,
          sh,
          target.w,
          target.h,
          fgT,
        );

        return {
          id: uid(),
          deck: srcPage.deck,
          speaker: srcPage.speaker,
          link: srcPage.link ? { ...srcPage.link } : undefined,
          layout: transformedLayout,
          name: `${baseName} · ${target.label}`.slice(0, MAX_PAGE_NAME),
          w: target.w,
          h: target.h,
          locked: false,
          hidden: false,
          json: clonedJson,
          thumb: undefined,
        };
      });

      const insertAt = before.index + 1;
      const nextPages = before.pages.slice();
      nextPages.splice(insertAt, 0, ...created);

      await ed.restore({ ...before, pages: nextPages, index: insertAt }, true);
      ed.commit(before);
      ed.toast(
        `Created ${created.length} resize ${created.length === 1 ? "copy" : "copies"} · Undo once to remove`,
      );
      close();
    });
  }

  const sliderProgress = `${(paddingPct / 25) * 100}%`;

  return (
    <dialog
      ref={dialogRef}
      className="var-dialog"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onPointerDown={handleBackdropPointerDown}
      onClick={handleBackdropClick}
    >
      <div className="var-header">
        <div className="var-headerText">
          <h2 id={titleId} className="var-title">
            Resize copies
          </h2>
          <span className="var-sourceMeta">
            From “{sourceName}” · {sourceW} × {sourceH} px (
            {formatRatio(sourceW, sourceH)})
          </span>
        </div>
        <button
          type="button"
          className="var-closeBtn"
          aria-label="Close resize copies dialog"
          onClick={close}
        >
          <X size={18} />
        </button>
      </div>

      <div className="var-body">
        {/* Left Column: Controls & Size Presets */}
        <div
          className="var-controls"
          role="region"
          aria-label="Sizes and placement controls"
        >
          {/* Fit, Backdrop, Padding, Anchor */}
          <div className="var-group">
            <div className="var-groupHead">
              <span className="var-label">Fit mode</span>
            </div>
            <div
              className="var-segmented"
              role="radiogroup"
              aria-label="Fit mode"
            >
              {(["contain", "cover"] as const).map((mode, idx) => (
                <button
                  key={mode}
                  ref={(el) => {
                    fitRefs.current[idx] = el;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={fitMode === mode}
                  tabIndex={fitMode === mode ? 0 : -1}
                  className={
                    "var-segBtn" + (fitMode === mode ? " var-isActive" : "")
                  }
                  onClick={() => setFitMode(mode)}
                  onKeyDown={handleFitKeyDown}
                >
                  {mode === "contain" ? "Contain" : "Cover"}
                </button>
              ))}
            </div>

            <label
              htmlFor={backdropId}
              className={
                "var-checkRow" + (fitMode === "cover" ? " var-isDisabled" : "")
              }
            >
              <input
                id={backdropId}
                type="checkbox"
                checked={fillBackdrop && fitMode === "contain"}
                disabled={fitMode === "cover"}
                onChange={(e) => setFillBackdrop(e.target.checked)}
              />
              <span className="var-checkText">
                Fill backdrop to edges
                <span className="var-hint">
                  {fitMode === "cover"
                    ? "Cover already fills the full canvas"
                    : backdropCount > 0
                      ? `${backdropCount} backdrop ${backdropCount === 1 ? "layer" : "layers"} will fill each copy`
                      : "Applies to layers marked as backdrop"}
                </span>
              </span>
            </label>
          </div>

          <div className="var-group var-layoutGrid">
            <div className="var-subGroup">
              <div className="var-groupHead">
                <label htmlFor={paddingRangeId} className="var-label">
                  Padding
                </label>
                <span className="var-numBadge">{paddingPct}%</span>
              </div>
              <div className="var-paddingRow">
                <input
                  id={paddingRangeId}
                  type="range"
                  className="var-range"
                  min={0}
                  max={25}
                  step={1}
                  value={paddingPct}
                  style={{ "--var-progress": sliderProgress } as CSSProperties}
                  aria-label="Padding percentage"
                  onChange={(e) => handlePaddingChange(e.target.value)}
                />
                <div className="var-numWrap">
                  <input
                    id={paddingNumId}
                    type="number"
                    className="var-input var-numInput"
                    min={0}
                    max={25}
                    step={1}
                    value={paddingPct}
                    aria-label="Padding percentage value"
                    onChange={(e) => handlePaddingChange(e.target.value)}
                  />
                  <span className="var-unit">%</span>
                </div>
              </div>
              <span className="var-hint">
                Of the target&apos;s shorter side
              </span>
            </div>

            <div className="var-subGroup var-anchorBlock">
              <div className="var-groupHead">
                <span className="var-label">Anchor</span>
                <span className="var-hint">{anchor.label}</span>
              </div>
              <div
                className="var-anchorGrid"
                role="radiogroup"
                aria-label="Anchor position"
              >
                {ANCHORS.map((pt, idx) => {
                  const active = idx === anchorIdx;
                  return (
                    <button
                      key={pt.id}
                      ref={(el) => {
                        anchorRefs.current[idx] = el;
                      }}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      aria-label={pt.label}
                      title={pt.label}
                      tabIndex={active ? 0 : -1}
                      className={
                        "var-anchorCell" + (active ? " var-isActive" : "")
                      }
                      onClick={() => setAnchorIdx(idx)}
                      onKeyDown={(e) => handleAnchorKeyDown(e, idx)}
                    >
                      <span className="var-anchorDot" />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Custom size creator */}
          <div className="var-group">
            <div className="var-groupHead">
              <span className="var-label">Custom size</span>
              <span className="var-hint">
                {MIN_SIZE}–{MAX_SIZE} px
              </span>
            </div>
            <div className="var-customRow">
              <label className="var-field" htmlFor={customWId}>
                <span className="var-fieldLabel">Width</span>
                <input
                  id={customWId}
                  type="number"
                  className="var-input"
                  min={MIN_SIZE}
                  max={MAX_SIZE}
                  step={1}
                  inputMode="numeric"
                  value={customW}
                  onChange={(e) => {
                    setCustomW(e.target.value);
                    setCustomError("");
                  }}
                  onKeyDown={handleCustomKeyDown}
                />
              </label>
              <button
                type="button"
                className="var-swapBtn"
                aria-label="Swap width and height"
                title="Swap width and height"
                onClick={swapCustomDimensions}
              >
                <ArrowRightLeft size={14} />
              </button>
              <label className="var-field" htmlFor={customHId}>
                <span className="var-fieldLabel">Height</span>
                <input
                  id={customHId}
                  type="number"
                  className="var-input"
                  min={MIN_SIZE}
                  max={MAX_SIZE}
                  step={1}
                  inputMode="numeric"
                  value={customH}
                  onChange={(e) => {
                    setCustomH(e.target.value);
                    setCustomError("");
                  }}
                  onKeyDown={handleCustomKeyDown}
                />
              </label>
            </div>
            <div className="var-customAddRow">
              <label className="var-srOnly" htmlFor={customLabelId}>
                Custom size label (optional)
              </label>
              <input
                id={customLabelId}
                type="text"
                className="var-input var-customLabelInput"
                maxLength={48}
                placeholder="Optional label (e.g. Blog hero)"
                value={customLabel}
                onChange={(e) => setCustomLabel(e.target.value)}
                onKeyDown={handleCustomKeyDown}
              />
              <button
                type="button"
                className="var-addBtn"
                onClick={addCustomSize}
              >
                <Plus size={14} />
                <span>Add custom size</span>
              </button>
            </div>
            {customError ? (
              <p className="var-inlineError" role="alert">
                {customError}
              </p>
            ) : null}
            {customSizes.length > 0 ? (
              <ul className="var-customList" aria-label="Added custom sizes">
                {customSizes.map((item) => (
                  <li key={item.id} className="var-customChip">
                    <span className="var-customChipText">
                      {item.label} · {item.w} × {item.h}
                    </span>
                    <button
                      type="button"
                      className="var-chipRemove"
                      aria-label={`Remove ${item.label}`}
                      onClick={() => removeTarget(item)}
                    >
                      <X size={12} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          {/* Preset picker */}
          <div className="var-group var-presetsGroup">
            <div className="var-groupHead">
              <span className="var-label">Presets</span>
              <span className="var-countBadge">{selectedCount} selected</span>
            </div>
            <div className="var-quickRow">
              <button
                type="button"
                className="var-miniBtn"
                onClick={selectSocialSet}
              >
                Social set
              </button>
              <button
                type="button"
                className="var-miniBtn"
                disabled={selectedCount === 0}
                onClick={clearSelection}
              >
                Clear
              </button>
            </div>
            <div className="var-search">
              <Search size={14} aria-hidden="true" />
              <label className="var-srOnly" htmlFor={searchId}>
                Search size presets
              </label>
              <input
                id={searchId}
                type="search"
                className="var-searchInput"
                placeholder="Search presets, sizes, ratios…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query ? (
                <button
                  type="button"
                  className="var-searchClear"
                  aria-label="Clear preset search"
                  onClick={() => setQuery("")}
                >
                  <X size={13} />
                </button>
              ) : null}
            </div>
            <div
              className="var-presetList"
              role="group"
              aria-label="Size presets"
            >
              {filteredPresets.length === 0 ? (
                <p className="var-emptySearch">
                  No presets match “{query.trim()}”.
                </p>
              ) : (
                filteredPresets.map((preset) => {
                  const checked = selectedPresetIds.includes(preset.id);
                  const mini = aspectBox(preset.w, preset.h, 16, 16);
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      className={
                        "var-presetItem" + (checked ? " var-isSelected" : "")
                      }
                      onClick={() => togglePreset(preset.id)}
                    >
                      <span className="var-checkbox" aria-hidden="true">
                        {checked ? <Check size={11} strokeWidth={2.5} /> : null}
                      </span>
                      <span className="var-aspectWrap" aria-hidden="true">
                        <span
                          className="var-aspectIcon"
                          style={{
                            width: `${mini.width}px`,
                            height: `${mini.height}px`,
                          }}
                        />
                      </span>
                      <span className="var-presetName">{preset.label}</span>
                      <span className="var-presetDims">
                        {preset.w} × {preset.h}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Live Side-by-Side Previews */}
        <div
          className="var-previews"
          role="region"
          aria-label="Live variant previews"
        >
          <div className="var-previewHeader">
            <div className="var-previewHeaderText">
              <span className="var-label">Live preview</span>
              <span className="var-hint">
                {fitMode === "contain" ? "Contain" : "Cover"} · {paddingPct}%
                padding · {anchor.label}
                {fitMode === "contain" && fillBackdrop && backdropCount > 0
                  ? " · Backdrop fills edges"
                  : ""}
              </span>
            </div>
            <span className="var-slotMeta">
              {remainingSlots} / {MAX_PROJECT_PAGES} slots free
            </span>
          </div>

          {selectedTargets.length === 0 ? (
            <div className="var-emptyState">
              <CopyPlus size={28} aria-hidden="true" />
              <p className="var-emptyTitle">Select one or more target sizes</p>
              <p className="var-emptySub">
                Your original page stays untouched. Copies are inserted right
                after it as editable pages.
              </p>
              <button
                type="button"
                className="var-miniBtn var-emptyCta"
                onClick={selectSocialSet}
              >
                Select Social set ({SOCIAL_SET.length})
              </button>
            </div>
          ) : (
            <div className="var-previewGrid">
              {selectedTargets.map((target) => {
                const frame = aspectBox(target.w, target.h, 190, 128);
                const t = computeTransform(
                  sourceW,
                  sourceH,
                  target.w,
                  target.h,
                  fitMode,
                  paddingPct,
                  anchor.ax,
                  anchor.ay,
                );
                const leftPct = (t.tx / target.w) * 100;
                const topPct = (t.ty / target.h) * 100;
                const widthPct = ((sourceW * t.s) / target.w) * 100;
                const heightPct = ((sourceH * t.s) / target.h) * 100;
                const padXPct = (t.padPx / target.w) * 100;
                const padYPct = (t.padPx / target.h) * 100;
                const scaleLabel =
                  t.s >= 10 ? `${Math.round(t.s)}×` : `${t.s.toFixed(2)}×`;

                return (
                  <div key={target.id} className="var-card">
                    <div className="var-cardStage">
                      <div
                        className="var-cardFrame"
                        style={{
                          width: `${frame.width}px`,
                          height: `${frame.height}px`,
                          backgroundColor: canvasBg,
                        }}
                      >
                        {previewUrl ? (
                          <img
                            src={previewUrl}
                            alt=""
                            aria-hidden="true"
                            draggable={false}
                            className="var-cardImg"
                            style={{
                              left: `${leftPct}%`,
                              top: `${topPct}%`,
                              width: `${widthPct}%`,
                              height: `${heightPct}%`,
                            }}
                          />
                        ) : (
                          <div
                            className="var-cardPlaceholder"
                            aria-hidden="true"
                          >
                            {target.w}×{target.h}
                          </div>
                        )}
                        {paddingPct > 0 ? (
                          <div
                            className="var-safeArea"
                            aria-hidden="true"
                            style={{
                              left: `${padXPct}%`,
                              top: `${padYPct}%`,
                              width: `${Math.max(0, 100 - 2 * padXPct)}%`,
                              height: `${Math.max(0, 100 - 2 * padYPct)}%`,
                            }}
                          />
                        ) : null}
                      </div>
                      <button
                        type="button"
                        className="var-cardRemove"
                        aria-label={`Remove ${target.label}`}
                        title={`Remove ${target.label}`}
                        onClick={() => removeTarget(target)}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                    <div className="var-cardInfo">
                      <div className="var-cardTitleRow">
                        <span className="var-cardName" title={target.label}>
                          {target.label}
                        </span>
                        <span className="var-cardBadge">
                          {formatRatio(target.w, target.h)}
                        </span>
                      </div>
                      <div className="var-cardMetaRow">
                        <span className="var-cardDims">
                          {target.w} × {target.h} px
                        </span>
                        <span
                          className="var-cardScale"
                          title="Artwork scale factor"
                        >
                          {scaleLabel}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="var-footer">
        <div className="var-statusArea" aria-live="polite">
          {actionError ? (
            <span className="var-status var-statusErr">
              <AlertTriangle size={14} aria-hidden="true" />
              <span>{actionError}</span>
            </span>
          ) : warningMessage ? (
            <span className="var-status var-statusWarn">
              <AlertTriangle size={14} aria-hidden="true" />
              <span>{warningMessage}</span>
            </span>
          ) : selectedCount === 0 ? (
            <span className="var-status">
              Choose sizes to duplicate “{sourceName}”.
            </span>
          ) : (
            <span className="var-status var-statusOk">
              Ready to create {selectedCount} editable{" "}
              {selectedCount === 1 ? "copy" : "copies"} · One undo removes all.
            </span>
          )}
        </div>
        <div className="var-footerActions">
          <button type="button" className="var-cancelBtn" onClick={close}>
            Cancel
          </button>
          <button
            type="button"
            className="var-createBtn"
            disabled={!canCreate}
            onClick={createCopies}
          >
            <CopyPlus size={15} aria-hidden="true" />
            <span>
              {selectedCount === 0
                ? "Create copies"
                : `Create ${selectedCount} ${selectedCount === 1 ? "copy" : "copies"}`}
            </span>
          </button>
        </div>
      </div>
    </dialog>
  );
}

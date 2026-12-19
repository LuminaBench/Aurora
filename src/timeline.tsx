import {
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  useMemo,
  useCallback,
  type CSSProperties,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  Magnet,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Film,
  Image as ImageIcon,
  FileText,
  Volume2,
  VolumeX,
  Type,
  Captions,
  Layers,
  Lock,
  EyeOff,
  ArrowRightLeft,
} from "lucide-react";
import { FPS, type Movie, type Clip, type MovieAsset } from "./movie-types";
import "./timeline.css";

const TRACK_PAD = 8;
const TRAIL_PX = 48;
const MIN_PX_PER_FRAME = 0.12;
const MAX_PX_PER_FRAME = 16;
const SNAP_PX = 8;
const DRAG_THRESHOLD_PX = 4;
const MAIN_LANE_H = 48;
const OTHER_LANE_H = 38;
const DEFAULT_LABEL_W = 92;

type Interaction =
  | { kind: "scrub"; pointerId: number }
  | { kind: "playhead"; pointerId: number }
  | {
      kind: "trim-left" | "trim-right";
      pointerId: number;
      clipId: string;
      startX: number;
      origStart: number;
      origLength: number;
      origOffset: number;
      lane: number;
      rate: number;
      isTimed: boolean;
      assetFrames: number;
      nextStart: number;
      nextLength: number;
      nextOffset: number;
      snapFrame: number | null;
    }
  | {
      kind: "move";
      pointerId: number;
      clipId: string;
      startX: number;
      startY: number;
      moved: boolean;
      origStart: number;
      origLength: number;
      origLane: number;
      origBeforeId: string;
      nextStart: number;
      nextLane: number;
      beforeId: string;
      insertFrame: number | null;
      snapFrame: number | null;
      clickFrame: number;
    };

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function formatTimecode(frame: number): string {
  const safe = Math.max(0, Math.round(frame));
  const ff = safe % FPS;
  const totalSec = Math.floor(safe / FPS);
  const ss = totalSec % 60;
  const mm = Math.floor(totalSec / 60);
  return `${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}:${String(ff).padStart(2, "0")}`;
}

function formatRulerTick(frame: number, showFrames: boolean): string {
  const safe = Math.max(0, Math.round(frame));
  const ff = safe % FPS;
  const totalSec = Math.floor(safe / FPS);
  const ss = totalSec % 60;
  const mm = Math.floor(totalSec / 60);
  if (showFrames) {
    return `${mm}:${String(ss).padStart(2, "0")}:${String(ff).padStart(2, "0")}`;
  }
  return `${mm}:${String(ss).padStart(2, "0")}`;
}

function formatDurationBadge(lengthFrames: number, rate: number): string {
  const secStr = `${(lengthFrames / FPS).toFixed(1)}s`;
  if (rate !== 1 && Number.isFinite(rate) && rate > 0) {
    const rateStr = Number.isInteger(rate)
      ? `${rate}×`
      : `${rate.toFixed(2).replace(/\.?0+$/, "")}×`;
    return `${rateStr} · ${secStr}`;
  }
  return secStr;
}

function pxToSlider(px: number): number {
  const ratio =
    clamp(px, MIN_PX_PER_FRAME, MAX_PX_PER_FRAME) / MIN_PX_PER_FRAME;
  const maxRatio = MAX_PX_PER_FRAME / MIN_PX_PER_FRAME;
  return (Math.log(ratio) / Math.log(maxRatio)) * 100;
}

function sliderToPx(val: number): number {
  const t = clamp(val, 0, 100) / 100;
  return MIN_PX_PER_FRAME * Math.pow(MAX_PX_PER_FRAME / MIN_PX_PER_FRAME, t);
}

const MAJOR_CANDIDATES = [
  5,
  10,
  15,
  FPS, // 1s
  FPS * 2, // 2s
  FPS * 5, // 5s
  FPS * 10, // 10s
  FPS * 15, // 15s
  FPS * 30, // 30s
  FPS * 60, // 1m
  FPS * 120, // 2m
  FPS * 300, // 5m
  FPS * 600, // 10m
];

function chooseTickInterval(pxPerFrame: number): {
  major: number;
  minor: number;
} {
  const minMajorPx = 72;
  let major = MAJOR_CANDIDATES[MAJOR_CANDIDATES.length - 1];
  for (const cand of MAJOR_CANDIDATES) {
    if (cand * pxPerFrame >= minMajorPx) {
      major = cand;
      break;
    }
  }
  let minor = 0;
  if (major === FPS) minor = 5;
  else if (major === FPS * 2) minor = 15;
  else if (major === FPS * 5) minor = FPS;
  else if (major === FPS * 10) minor = FPS * 2;
  else if (major === FPS * 15) minor = FPS * 5;
  else if (major === FPS * 30) minor = FPS * 5;
  else if (major === FPS * 60) minor = FPS * 15;
  else if (major === FPS * 120) minor = FPS * 30;
  else if (major === FPS * 300) minor = FPS * 60;
  else if (major === FPS * 600) minor = FPS * 120;
  else if (major >= 10) minor = 5;
  else minor = 1;

  if (minor > 0 && minor * pxPerFrame < 8) {
    minor = 0;
  }
  return { major, minor };
}

function laneLabel(lane: number): string {
  if (lane === 0) return "Main";
  if (lane > 0) return `Overlay ${lane}`;
  return `Audio ${Math.abs(lane)}`;
}

function LaneIcon({ lane }: { lane: number }): JSX.Element {
  if (lane === 0) return <Film size={13} aria-hidden="true" />;
  if (lane > 0) return <Layers size={13} aria-hidden="true" />;
  return <Volume2 size={13} aria-hidden="true" />;
}

function ClipKindIcon({ kind }: { kind: Clip["kind"] }): JSX.Element {
  switch (kind) {
    case "video":
      return <Film size={11} aria-hidden="true" />;
    case "photo":
      return <ImageIcon size={11} aria-hidden="true" />;
    case "page":
      return <FileText size={11} aria-hidden="true" />;
    case "audio":
      return <Volume2 size={11} aria-hidden="true" />;
    case "caption":
      return <Captions size={11} aria-hidden="true" />;
    case "title":
      return <Type size={11} aria-hidden="true" />;
  }
}

function findBestSnap(
  points: number[],
  targets: number[],
  radius: number,
): { delta: number; target: number } | null {
  let bestDist = radius + 1e-6;
  let best: { delta: number; target: number } | null = null;
  for (const pt of points) {
    for (const target of targets) {
      const dist = Math.abs(target - pt);
      if (dist <= bestDist) {
        bestDist = dist;
        best = { delta: target - pt, target };
      }
    }
  }
  return best;
}

function computeReorderSlot(
  sortedOthers: Clip[],
  pointerFrame: number,
): { beforeId: string; insertFrame: number } {
  for (let i = 0; i < sortedOthers.length; i++) {
    const c = sortedOthers[i];
    const mid = c.start + c.length / 2;
    if (pointerFrame < mid) {
      return { beforeId: c.id, insertFrame: c.start };
    }
  }
  const last = sortedOthers[sortedOthers.length - 1];
  return {
    beforeId: "",
    insertFrame: last ? last.start + last.length : 0,
  };
}

function WaveformSvg({
  peaks,
  assetFrames,
  offset,
  length,
  rate,
  widthPx,
  centered,
}: {
  peaks: number[];
  assetFrames: number;
  offset: number;
  length: number;
  rate: number;
  widthPx: number;
  centered: boolean;
}): JSX.Element {
  const pathD = useMemo(() => {
    const count = peaks.length;
    if (count === 0) return "";
    const safeRate = rate > 0 && Number.isFinite(rate) ? rate : 1;
    let i0 = 0;
    let i1 = count;
    if (assetFrames > 0) {
      const startRatio = clamp(offset / assetFrames, 0, 1);
      const endRatio = clamp((offset + length * safeRate) / assetFrames, 0, 1);
      i0 = clamp(Math.floor(startRatio * count), 0, count - 1);
      i1 = clamp(Math.ceil(endRatio * count), i0 + 1, count);
    }
    const sliceLen = Math.max(1, i1 - i0);
    const bars = clamp(Math.floor(widthPx / 2.5), 4, 160);
    const parts: string[] = [];
    const viewH = 40;
    const stepX = 100 / bars;
    const barW = Math.max(0.28, stepX * 0.62);

    for (let b = 0; b < bars; b++) {
      const bStart = i0 + Math.floor((b * sliceLen) / bars);
      const bEnd = Math.max(
        bStart + 1,
        i0 + Math.floor(((b + 1) * sliceLen) / bars),
      );
      let peak = 0;
      for (let j = bStart; j < bEnd && j < count; j++) {
        const val = peaks[j];
        if (Number.isFinite(val) && val > peak) peak = val;
      }
      const amp = clamp(peak, 0.04, 1);
      const x = (b * stepX).toFixed(2);
      const w = barW.toFixed(2);
      if (centered) {
        const h = Math.max(2, amp * (viewH - 4));
        const y = (viewH - h) / 2;
        parts.push(`M${x} ${y.toFixed(2)}h${w}v${h.toFixed(2)}h-${w}Z`);
      } else {
        const h = Math.max(2, amp * (viewH - 2));
        const y = viewH - h;
        parts.push(`M${x} ${y.toFixed(2)}h${w}v${h.toFixed(2)}h-${w}Z`);
      }
    }
    return parts.join("");
  }, [peaks, assetFrames, offset, length, rate, widthPx, centered]);

  return (
    <svg
      className="tl-wave"
      viewBox="0 0 100 40"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path d={pathD} fill="currentColor" />
    </svg>
  );
}

function ClipVisual({
  clip,
  asset,
  pageThumb,
  effStart,
  effLength,
  effOffset,
  widthPx,
  laneHeight,
  isSelected,
  isDragging,
  isTrimming,
  isReorderSource,
  isGhost,
  onPointerDown,
  onTrimDown,
  onKeyDown,
  laneName,
}: {
  clip: Clip;
  asset: MovieAsset | undefined;
  pageThumb: string | undefined;
  effStart: number;
  effLength: number;
  effOffset: number;
  widthPx: number;
  laneHeight: number;
  isSelected: boolean;
  isDragging: boolean;
  isTrimming: boolean;
  isReorderSource: boolean;
  isGhost: boolean;
  onPointerDown?: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onTrimDown?: (
    e: ReactPointerEvent<HTMLDivElement>,
    edge: "trim-left" | "trim-right",
  ) => void;
  onKeyDown?: (e: ReactKeyboardEvent<HTMLDivElement>) => void;
  laneName: string;
}): JSX.Element {
  const thumbUrl = pageThumb || asset?.thumb;
  const showThumbs = Boolean(thumbUrl) && widthPx >= 18;
  const tileWidth = Math.max(32, Math.round((laneHeight - 8) * 1.45));
  const tileCount = showThumbs
    ? clamp(Math.ceil(widthPx / tileWidth), 1, 24)
    : 0;

  const showWaveform =
    Boolean(asset?.peaks && asset.peaks.length > 0) &&
    !clip.silent &&
    widthPx >= 16;

  const displayTitle =
    (clip.kind === "caption" || clip.kind === "title") && clip.text?.trim()
      ? clip.text.trim()
      : clip.name;

  const fadeInPct =
    clip.fadeIn > 0 && effLength > 0
      ? clamp((clip.fadeIn / effLength) * 100, 0, 50)
      : 0;
  const fadeOutPct =
    clip.fadeOut > 0 && effLength > 0
      ? clamp((clip.fadeOut / effLength) * 100, 0, 50)
      : 0;

  const statusBits: string[] = [];
  if (clip.locked) statusBits.push("locked");
  if (clip.hidden) statusBits.push("hidden");
  if (clip.muted) statusBits.push("muted");
  const ariaLabel = `${displayTitle} (${clip.kind}) on ${laneName}, starts ${formatTimecode(
    effStart,
  )}, length ${effLength} frames${statusBits.length ? `, ${statusBits.join(", ")}` : ""}`;

  const showBody = widthPx >= 28;
  const showKindIcon = widthPx >= 56;
  const showBadge = widthPx >= 112;
  const showStatus =
    widthPx >= 42 && (clip.locked || clip.hidden || clip.muted);
  const showTrim = !clip.locked && !isGhost && (widthPx >= 18 || isTrimming);

  const cls = [
    "tl-clip",
    `tl-clip-${clip.kind}`,
    showThumbs ? "has-thumb" : "",
    isSelected ? "is-selected" : "",
    clip.hidden ? "is-hidden" : "",
    clip.muted ? "is-muted" : "",
    clip.locked ? "is-locked" : "",
    isDragging ? "is-dragging" : "",
    isReorderSource ? "is-reorder-source" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={cls}
      role={isGhost ? undefined : "button"}
      tabIndex={isGhost ? -1 : 0}
      aria-label={isGhost ? undefined : ariaLabel}
      aria-pressed={isGhost ? undefined : isSelected}
      aria-hidden={isGhost ? true : undefined}
      title={
        isGhost
          ? undefined
          : `${displayTitle} · ${formatDurationBadge(effLength, clip.rate)}`
      }
      onPointerDown={isGhost ? undefined : onPointerDown}
      onKeyDown={isGhost ? undefined : onKeyDown}
      style={{
        width: `${Math.max(4, widthPx)}px`,
        pointerEvents: isGhost ? "none" : undefined,
        opacity: isGhost ? 0.85 : undefined,
        zIndex: isGhost ? 7 : undefined,
      }}
    >
      {showThumbs && thumbUrl && (
        <div className="tl-thumbs" aria-hidden="true">
          {Array.from({ length: tileCount }).map((_, idx) => (
            <img
              key={idx}
              src={thumbUrl}
              alt=""
              draggable={false}
              decoding="async"
            />
          ))}
        </div>
      )}

      {showWaveform && asset?.peaks && (
        <WaveformSvg
          peaks={asset.peaks}
          assetFrames={asset.frames}
          offset={effOffset}
          length={effLength}
          rate={clip.rate}
          widthPx={widthPx}
          centered={clip.kind === "audio"}
        />
      )}

      {fadeInPct > 0 && (
        <span
          className="tl-fade tl-fade-in"
          style={{ width: `${fadeInPct}%` }}
          aria-hidden="true"
        />
      )}
      {fadeOutPct > 0 && (
        <span
          className="tl-fade tl-fade-out"
          style={{ width: `${fadeOutPct}%` }}
          aria-hidden="true"
        />
      )}

      {showBody && (
        <div className="tl-clip-body">
          <div className="tl-clip-left">
            {showKindIcon && <ClipKindIcon kind={clip.kind} />}
            <span className="tl-clip-title-text">{displayTitle}</span>
          </div>
          <div className="tl-clip-right">
            {showBadge && (
              <span className="tl-clip-badge">
                {formatDurationBadge(effLength, clip.rate)}
              </span>
            )}
            {showStatus && (
              <span className="tl-clip-status" aria-hidden="true">
                {clip.locked && <Lock size={10} />}
                {clip.hidden && <EyeOff size={10} />}
                {clip.muted && <VolumeX size={10} />}
              </span>
            )}
          </div>
        </div>
      )}

      {clip.transition && widthPx >= 36 && (
        <span
          className="tl-transition-badge"
          title={`Transition: ${clip.transition}`}
          aria-hidden="true"
        >
          <ArrowRightLeft size={8} />
          {widthPx >= 76 && <span>{clip.transition}</span>}
        </span>
      )}

      {showTrim && onTrimDown && (
        <>
          <div
            className="tl-trim tl-trim-left"
            aria-hidden="true"
            onPointerDown={(e) => onTrimDown(e, "trim-left")}
          />
          <div
            className="tl-trim tl-trim-right"
            aria-hidden="true"
            onPointerDown={(e) => onTrimDown(e, "trim-right")}
          />
        </>
      )}
    </div>
  );
}

export function Timeline({
  movie,
  time,
  duration,
  selected,
  select,
  seek,
  edit,
  reorder,
  snap,
  playing,
  pageThumbs,
}: {
  movie: Movie;
  time: number;
  duration: number;
  selected: string;
  select: (id: string) => void;
  seek: (frame: number) => void;
  edit: (id: string, change: Partial<Clip>) => void;
  reorder: (id: string, beforeId: string) => void;
  snap: boolean;
  playing: boolean;
  pageThumbs: Record<string, string>;
}): JSX.Element {
  const rootRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const cornerRef = useRef<HTMLDivElement>(null);
  const laneRowRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const activeCleanupRef = useRef<(() => void) | null>(null);
  const interactionRef = useRef<Interaction | null>(null);
  const manualZoomRef = useRef<boolean>(false);
  const pendingAnchorRef = useRef<{
    frame: number;
    viewportOffset: number;
  } | null>(null);

  const [pxPerFrame, setPxPerFrame] = useState<number>(2);
  const [interaction, setInteraction] = useState<Interaction | null>(null);
  const [shiftHeld, setShiftHeld] = useState<boolean>(false);

  // Keep latest props available to pointer event listeners without re-binding.
  const latestRef = useRef({
    movie,
    time,
    duration,
    snap,
    pxPerFrame,
    seek,
    edit,
    reorder,
  });
  latestRef.current = {
    movie,
    time,
    duration,
    snap,
    pxPerFrame,
    seek,
    edit,
    reorder,
  };

  const assetMap = useMemo(() => {
    const map = new Map<string, MovieAsset>();
    for (const a of movie.assets) map.set(a.id, a);
    return map;
  }, [movie.assets]);

  const lanes = useMemo(() => {
    const set = new Set<number>([0]);
    for (const c of movie.clips) set.add(c.lane);
    return Array.from(set).sort((a, b) => b - a);
  }, [movie.clips]);

  const laneClipsMap = useMemo(() => {
    const map = new Map<number, Clip[]>();
    for (const lane of lanes) map.set(lane, []);
    for (const c of movie.clips) {
      const arr = map.get(c.lane);
      if (arr) arr.push(c);
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
    }
    return map;
  }, [lanes, movie.clips]);

  const totalContentFrames = useMemo(() => {
    let max = Math.max(duration, 0);
    for (const c of movie.clips) {
      const end = c.start + c.length;
      if (end > max) max = end;
    }
    for (const m of movie.markers) {
      if (m > max) max = m;
    }
    return max;
  }, [duration, movie.clips, movie.markers]);

  const maxSeekFrame = useMemo(
    () => Math.max(0, Math.round(totalContentFrames)),
    [totalContentFrames],
  );

  const displayFrames = useMemo(() => {
    const base = Math.max(totalContentFrames, FPS * 5);
    return Math.ceil(base + Math.max(FPS * 2, base * 0.06));
  }, [totalContentFrames]);

  const trackWidthPx = Math.max(
    200,
    Math.ceil(TRACK_PAD + displayFrames * pxPerFrame + TRAIL_PX),
  );

  const getLabelWidth = useCallback((): number => {
    return cornerRef.current?.offsetWidth || DEFAULT_LABEL_W;
  }, []);

  const computeFitZoom = useCallback((): number => {
    const scroller = scrollRef.current;
    if (!scroller) return 2;
    const availW = Math.max(
      120,
      scroller.clientWidth - getLabelWidth() - TRACK_PAD - 24,
    );
    const span = Math.max(totalContentFrames, FPS * 2);
    return clamp(availW / span, MIN_PX_PER_FRAME, MAX_PX_PER_FRAME);
  }, [getLabelWidth, totalContentFrames]);

  const fitTimeline = useCallback(() => {
    manualZoomRef.current = false;
    setPxPerFrame(computeFitZoom());
    if (scrollRef.current) scrollRef.current.scrollLeft = 0;
  }, [computeFitZoom]);

  // Auto-fit on mount and when container resizes (until user manually zooms).
  useLayoutEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    if (!manualZoomRef.current) {
      setPxPerFrame(computeFitZoom());
    }
    const ro = new ResizeObserver(() => {
      if (!manualZoomRef.current) {
        setPxPerFrame(computeFitZoom());
      }
    });
    ro.observe(scroller);
    return () => ro.disconnect();
  }, [computeFitZoom]);

  // Apply cursor-anchored scroll adjustment immediately after zoom state updates.
  useLayoutEffect(() => {
    const pending = pendingAnchorRef.current;
    const scroller = scrollRef.current;
    if (pending && scroller) {
      scroller.scrollLeft = Math.max(
        0,
        pending.frame * pxPerFrame - pending.viewportOffset,
      );
      pendingAnchorRef.current = null;
    }
  }, [pxPerFrame]);

  // Non-passive Ctrl/Cmd + wheel zoom anchored at cursor X.
  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const rect = scroller.getBoundingClientRect();
      const labelW = getLabelWidth();
      const cursorInScroll = e.clientX - rect.left;
      const viewportOffset = cursorInScroll - labelW - TRACK_PAD;
      const curPx = latestRef.current.pxPerFrame;
      const anchorFrame = Math.max(
        0,
        (viewportOffset + scroller.scrollLeft) / curPx,
      );
      const factor = Math.exp(-e.deltaY * 0.0028);
      const nextPx = clamp(curPx * factor, MIN_PX_PER_FRAME, MAX_PX_PER_FRAME);
      if (Math.abs(nextPx - curPx) < 1e-5) return;
      manualZoomRef.current = true;
      pendingAnchorRef.current = { frame: anchorFrame, viewportOffset };
      setPxPerFrame(nextPx);
    };
    scroller.addEventListener("wheel", onWheel, { passive: false });
    return () => scroller.removeEventListener("wheel", onWheel);
  }, [getLabelWidth]);

  // Track Shift key globally to show temporary snap inversion status.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Shift") setShiftHeld(true);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Shift") setShiftHeld(false);
    };
    const onBlur = () => setShiftHeld(false);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  // Gentle auto-scroll during playback so playhead stays visible.
  useEffect(() => {
    if (!playing || interactionRef.current) return;
    const scroller = scrollRef.current;
    if (!scroller) return;
    const labelW = getLabelWidth();
    const visibleW = Math.max(60, scroller.clientWidth - labelW);
    const playheadX = TRACK_PAD + time * pxPerFrame;
    const viewLeft = scroller.scrollLeft;
    const viewRight = viewLeft + visibleW;
    if (playheadX > viewRight - 28) {
      scroller.scrollLeft = Math.max(0, playheadX - visibleW * 0.18);
    } else if (playheadX < viewLeft + 4) {
      scroller.scrollLeft = Math.max(0, playheadX - 24);
    }
  }, [playing, time, pxPerFrame, getLabelWidth]);

  // Clean up any active pointer interaction listeners on unmount.
  useEffect(() => {
    return () => {
      if (activeCleanupRef.current) {
        activeCleanupRef.current();
        activeCleanupRef.current = null;
      }
    };
  }, []);

  const clientXToFrameRaw = useCallback(
    (clientX: number): number => {
      const scroller = scrollRef.current;
      if (!scroller) return 0;
      const rect = scroller.getBoundingClientRect();
      const labelW = getLabelWidth();
      const xInTrack =
        clientX - rect.left + scroller.scrollLeft - labelW - TRACK_PAD;
      return xInTrack / latestRef.current.pxPerFrame;
    },
    [getLabelWidth],
  );

  const clientXToSeekFrame = useCallback(
    (clientX: number): number => {
      const m = latestRef.current.movie;
      let max = Math.max(0, Math.round(latestRef.current.duration));
      for (const c of m.clips) {
        if (c.start + c.length > max) max = c.start + c.length;
      }
      for (const mk of m.markers) {
        if (mk > max) max = mk;
      }
      return clamp(Math.round(clientXToFrameRaw(clientX)), 0, max);
    },
    [clientXToFrameRaw],
  );

  const getSnapTargets = useCallback((excludeClipId?: string): number[] => {
    const { movie: m, time: t, duration: d } = latestRef.current;
    const targets: number[] = [0, Math.round(t), Math.round(d)];
    for (const mk of m.markers) targets.push(mk);
    for (const c of m.clips) {
      if (c.id === excludeClipId) continue;
      targets.push(c.start, c.start + c.length);
    }
    return targets;
  }, []);

  const cancelInteraction = useCallback(() => {
    if (activeCleanupRef.current) {
      activeCleanupRef.current();
      activeCleanupRef.current = null;
    }
    interactionRef.current = null;
    setInteraction(null);
  }, []);

  const beginInteraction = useCallback(
    (
      initial: Interaction,
      captureEl: HTMLElement | null,
      handlers: {
        onMove: (e: PointerEvent, current: Interaction) => Interaction;
        onUp: (e: PointerEvent, current: Interaction) => void;
      },
    ) => {
      cancelInteraction();
      interactionRef.current = initial;
      setInteraction(initial);

      if (captureEl && typeof captureEl.setPointerCapture === "function") {
        try {
          captureEl.setPointerCapture(initial.pointerId);
        } catch {
          // Ignore browsers that reject synthetic pointer capture
        }
      }

      const cleanup = () => {
        window.removeEventListener("pointermove", handleMove);
        window.removeEventListener("pointerup", handleUp);
        window.removeEventListener("pointercancel", handleCancel);
        window.removeEventListener("keydown", handleEscape);
        if (
          captureEl &&
          typeof captureEl.releasePointerCapture === "function"
        ) {
          try {
            if (captureEl.hasPointerCapture(initial.pointerId)) {
              captureEl.releasePointerCapture(initial.pointerId);
            }
          } catch {
            // Ignore
          }
        }
      };

      const handleMove = (e: PointerEvent) => {
        const cur = interactionRef.current;
        if (!cur || e.pointerId !== cur.pointerId) return;
        const next = handlers.onMove(e, cur);
        interactionRef.current = next;
        setInteraction(next);
      };

      const handleUp = (e: PointerEvent) => {
        const cur = interactionRef.current;
        if (!cur || e.pointerId !== cur.pointerId) return;
        cleanup();
        activeCleanupRef.current = null;
        interactionRef.current = null;
        setInteraction(null);
        handlers.onUp(e, cur);
      };

      const handleCancel = (e: PointerEvent) => {
        const cur = interactionRef.current;
        if (!cur || e.pointerId !== cur.pointerId) return;
        cleanup();
        activeCleanupRef.current = null;
        interactionRef.current = null;
        setInteraction(null);
      };

      const handleEscape = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          cleanup();
          activeCleanupRef.current = null;
          interactionRef.current = null;
          setInteraction(null);
        }
      };

      activeCleanupRef.current = cleanup;
      window.addEventListener("pointermove", handleMove);
      window.addEventListener("pointerup", handleUp);
      window.addEventListener("pointercancel", handleCancel);
      window.addEventListener("keydown", handleEscape, true);
    },
    [cancelInteraction],
  );

  // Ruler scrubbing & playhead dragging
  const handleRulerPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>, kind: "scrub" | "playhead") => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      const startFrame = clientXToSeekFrame(e.clientX);
      latestRef.current.seek(startFrame);
      beginInteraction({ kind, pointerId: e.pointerId }, e.currentTarget, {
        onMove: (ev, cur) => {
          latestRef.current.seek(clientXToSeekFrame(ev.clientX));
          return cur;
        },
        onUp: () => {
          // Seek already applied live
        },
      });
    },
    [beginInteraction, clientXToSeekFrame],
  );

  // Trim left/right handles
  const handleTrimPointerDown = useCallback(
    (
      e: ReactPointerEvent<HTMLDivElement>,
      clip: Clip,
      edge: "trim-left" | "trim-right",
    ) => {
      if (e.button !== 0 || clip.locked) return;
      e.preventDefault();
      e.stopPropagation();
      select(clip.id);

      const asset = clip.asset ? assetMap.get(clip.asset) : undefined;
      const assetFrames = asset ? asset.frames : 0;
      const isTimed =
        !clip.frozen &&
        (clip.kind === "video" || clip.kind === "audio") &&
        assetFrames > 0 &&
        clip.rate > 0;
      const rate = clip.rate > 0 && Number.isFinite(clip.rate) ? clip.rate : 1;

      const initial: Interaction = {
        kind: edge,
        pointerId: e.pointerId,
        clipId: clip.id,
        startX: e.clientX,
        origStart: clip.start,
        origLength: clip.length,
        origOffset: clip.offset,
        lane: clip.lane,
        rate,
        isTimed,
        assetFrames,
        nextStart: clip.start,
        nextLength: clip.length,
        nextOffset: clip.offset,
        snapFrame: null,
      };

      beginInteraction(initial, e.currentTarget, {
        onMove: (ev, cur) => {
          if (cur.kind !== "trim-left" && cur.kind !== "trim-right") return cur;
          const { pxPerFrame: ppf, snap: snapOn } = latestRef.current;
          const effectiveSnap = snapOn !== ev.shiftKey;
          const snapRadius = SNAP_PX / ppf;
          const targets = effectiveSnap ? getSnapTargets(cur.clipId) : [];
          const rawDelta = Math.round((ev.clientX - cur.startX) / ppf);

          if (cur.kind === "trim-right") {
            let rawEnd = cur.origStart + cur.origLength + rawDelta;
            let snapFrame: number | null = null;
            if (effectiveSnap) {
              const best = findBestSnap([rawEnd], targets, snapRadius);
              if (best) {
                rawEnd = Math.round(best.target);
                snapFrame = rawEnd;
              }
            }
            let nextLength = Math.max(1, rawEnd - cur.origStart);
            if (cur.isTimed) {
              const maxLen = Math.max(
                1,
                Math.floor((cur.assetFrames - cur.origOffset) / cur.rate),
              );
              if (nextLength > maxLen) {
                nextLength = maxLen;
              }
            }
            if (
              snapFrame !== null &&
              cur.origStart + nextLength !== snapFrame
            ) {
              snapFrame = null;
            }
            return { ...cur, nextLength, snapFrame };
          } else {
            let delta = rawDelta;
            let snapFrame: number | null = null;
            if (effectiveSnap) {
              const best = findBestSnap(
                [cur.origStart + delta],
                targets,
                snapRadius,
              );
              if (best) {
                delta = Math.round(best.target) - cur.origStart;
                snapFrame = Math.round(best.target);
              }
            }
            // Clamp delta so length stays >= 1
            if (cur.origLength - delta < 1) {
              delta = cur.origLength - 1;
            }
            // Clamp start >= 0 for non-main lanes
            if (cur.lane !== 0 && cur.origStart + delta < 0) {
              delta = -cur.origStart;
            }
            // Clamp offset >= 0 for timed media
            let nextOffset = cur.origOffset;
            if (cur.isTimed) {
              const minDeltaOffset = Math.ceil(-cur.origOffset / cur.rate);
              if (delta < minDeltaOffset) {
                delta = minDeltaOffset;
              }
              nextOffset = Math.max(
                0,
                Math.round(cur.origOffset + delta * cur.rate),
              );
            }
            const nextLength = cur.origLength - delta;
            const nextStart =
              cur.lane === 0 ? cur.origStart : cur.origStart + delta;
            if (snapFrame !== null && cur.origStart + delta !== snapFrame) {
              snapFrame = null;
            }
            return { ...cur, nextStart, nextLength, nextOffset, snapFrame };
          }
        },
        onUp: (_ev, cur) => {
          if (cur.kind !== "trim-left" && cur.kind !== "trim-right") return;
          const { edit: doEdit } = latestRef.current;
          if (cur.kind === "trim-right") {
            if (cur.nextLength !== cur.origLength) {
              doEdit(cur.clipId, { length: cur.nextLength });
            }
          } else {
            if (cur.lane === 0) {
              if (cur.isTimed) {
                if (
                  cur.nextLength !== cur.origLength ||
                  cur.nextOffset !== cur.origOffset
                ) {
                  doEdit(cur.clipId, {
                    length: cur.nextLength,
                    offset: cur.nextOffset,
                  });
                }
              } else if (cur.nextLength !== cur.origLength) {
                doEdit(cur.clipId, { length: cur.nextLength });
              }
            } else {
              if (cur.isTimed) {
                if (
                  cur.nextStart !== cur.origStart ||
                  cur.nextLength !== cur.origLength ||
                  cur.nextOffset !== cur.origOffset
                ) {
                  doEdit(cur.clipId, {
                    start: cur.nextStart,
                    length: cur.nextLength,
                    offset: cur.nextOffset,
                  });
                }
              } else if (
                cur.nextStart !== cur.origStart ||
                cur.nextLength !== cur.origLength
              ) {
                doEdit(cur.clipId, {
                  start: cur.nextStart,
                  length: cur.nextLength,
                });
              }
            }
          }
        },
      });
    },
    [assetMap, beginInteraction, getSnapTargets, select],
  );

  // Clip select / seek / move / reorder
  const handleClipPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>, clip: Clip) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      select(clip.id);
      const clickFrame = clientXToSeekFrame(e.clientX);

      if (clip.locked) {
        latestRef.current.seek(clickFrame);
        return;
      }

      // Determine original beforeId for main-lane reorder comparison
      let origBeforeId = "";
      if (clip.lane === 0) {
        const sortedMain = latestRef.current.movie.clips
          .filter((c) => c.lane === 0)
          .sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
        const idx = sortedMain.findIndex((c) => c.id === clip.id);
        origBeforeId =
          idx >= 0 && idx + 1 < sortedMain.length ? sortedMain[idx + 1].id : "";
      }

      const initial: Interaction = {
        kind: "move",
        pointerId: e.pointerId,
        clipId: clip.id,
        startX: e.clientX,
        startY: e.clientY,
        moved: false,
        origStart: clip.start,
        origLength: clip.length,
        origLane: clip.lane,
        origBeforeId,
        nextStart: clip.start,
        nextLane: clip.lane,
        beforeId: origBeforeId,
        insertFrame: null,
        snapFrame: null,
        clickFrame,
      };

      beginInteraction(initial, e.currentTarget, {
        onMove: (ev, cur) => {
          if (cur.kind !== "move") return cur;
          const dist = Math.hypot(
            ev.clientX - cur.startX,
            ev.clientY - cur.startY,
          );
          const moved = cur.moved || dist >= DRAG_THRESHOLD_PX;
          if (!moved) return cur;

          const { pxPerFrame: ppf, snap: snapOn, movie: m } = latestRef.current;

          if (cur.origLane === 0) {
            // Main lane reorder (gapless)
            const sortedOthers = m.clips
              .filter((c) => c.lane === 0 && c.id !== cur.clipId)
              .sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
            const pointerFrame = Math.max(0, clientXToFrameRaw(ev.clientX));
            const slot = computeReorderSlot(sortedOthers, pointerFrame);
            return {
              ...cur,
              moved: true,
              beforeId: slot.beforeId,
              insertFrame: slot.insertFrame,
              snapFrame: null,
            };
          }

          // Free lane horizontal + compatible vertical move
          const deltaFrames = Math.round((ev.clientX - cur.startX) / ppf);
          let rawStart = Math.max(0, cur.origStart + deltaFrames);
          let snapFrame: number | null = null;
          const effectiveSnap = snapOn !== ev.shiftKey;
          if (effectiveSnap) {
            const targets = getSnapTargets(cur.clipId);
            const snapRadius = SNAP_PX / ppf;
            const best = findBestSnap(
              [rawStart, rawStart + cur.origLength],
              targets,
              snapRadius,
            );
            if (best) {
              const candidate = Math.round(rawStart + best.delta);
              if (candidate >= 0) {
                rawStart = candidate;
                snapFrame = Math.round(best.target);
              }
            }
          }

          // Compatible non-zero vertical lane hit test
          let nextLane = cur.origLane;
          let bestDist = Infinity;
          for (const [laneNum, rowEl] of laneRowRefs.current.entries()) {
            const compatible = cur.origLane > 0 ? laneNum >= 1 : laneNum <= -1;
            if (!compatible) continue;
            const rect = rowEl.getBoundingClientRect();
            if (ev.clientY >= rect.top && ev.clientY <= rect.bottom) {
              nextLane = laneNum;
              bestDist = 0;
              break;
            }
            const center = rect.top + rect.height / 2;
            const d = Math.abs(ev.clientY - center);
            if (d < bestDist) {
              bestDist = d;
              nextLane = laneNum;
            }
          }

          return {
            ...cur,
            moved: true,
            nextStart: rawStart,
            nextLane,
            snapFrame,
          };
        },
        onUp: (_ev, cur) => {
          if (cur.kind !== "move") return;
          if (!cur.moved) {
            latestRef.current.seek(cur.clickFrame);
            return;
          }
          if (cur.origLane === 0) {
            if (cur.beforeId !== cur.origBeforeId) {
              latestRef.current.reorder(cur.clipId, cur.beforeId);
            }
            return;
          }
          const change: Partial<Clip> = {};
          if (cur.nextStart !== cur.origStart) change.start = cur.nextStart;
          if (cur.nextLane !== cur.origLane) change.lane = cur.nextLane;
          if (change.start !== undefined || change.lane !== undefined) {
            latestRef.current.edit(cur.clipId, change);
          }
        },
      });
    },
    [
      beginInteraction,
      clientXToFrameRaw,
      clientXToSeekFrame,
      getSnapTargets,
      select,
    ],
  );

  // Zoom controls
  const zoomByFactor = useCallback(
    (factor: number) => {
      const scroller = scrollRef.current;
      const nextPx = clamp(
        pxPerFrame * factor,
        MIN_PX_PER_FRAME,
        MAX_PX_PER_FRAME,
      );
      if (Math.abs(nextPx - pxPerFrame) < 1e-5) return;
      manualZoomRef.current = true;
      if (scroller) {
        const labelW = getLabelWidth();
        const viewW = Math.max(60, scroller.clientWidth - labelW);
        const anchorOffset = viewW / 2 - TRACK_PAD;
        const anchorFrame = Math.max(
          0,
          (anchorOffset + scroller.scrollLeft) / pxPerFrame,
        );
        pendingAnchorRef.current = {
          frame: anchorFrame,
          viewportOffset: anchorOffset,
        };
      }
      setPxPerFrame(nextPx);
    },
    [getLabelWidth, pxPerFrame],
  );

  const handleSliderChange = useCallback(
    (val: number) => {
      const scroller = scrollRef.current;
      const nextPx = sliderToPx(val);
      manualZoomRef.current = true;
      if (scroller) {
        const labelW = getLabelWidth();
        const viewW = Math.max(60, scroller.clientWidth - labelW);
        const anchorOffset = viewW / 2 - TRACK_PAD;
        const anchorFrame = Math.max(
          0,
          (anchorOffset + scroller.scrollLeft) / pxPerFrame,
        );
        pendingAnchorRef.current = {
          frame: anchorFrame,
          viewportOffset: anchorOffset,
        };
      }
      setPxPerFrame(nextPx);
    },
    [getLabelWidth, pxPerFrame],
  );

  // Keyboard navigation on timeline container
  const handleRootKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLDivElement>) => {
      if (e.key === "Escape" && interactionRef.current) {
        e.preventDefault();
        cancelInteraction();
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        const step = e.shiftKey ? FPS : 1;
        const dir = e.key === "ArrowRight" ? 1 : -1;
        seek(clamp(Math.round(time) + dir * step, 0, maxSeekFrame));
      } else if (e.key === "Home") {
        e.preventDefault();
        seek(0);
      } else if (e.key === "End") {
        e.preventDefault();
        seek(Math.max(0, Math.round(duration)));
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        zoomByFactor(1.25);
      } else if (e.key === "-" || e.key === "_") {
        e.preventDefault();
        zoomByFactor(1 / 1.25);
      }
    },
    [cancelInteraction, duration, maxSeekFrame, seek, time, zoomByFactor],
  );

  const handleClipKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLDivElement>, clip: Clip) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
        select(clip.id);
        seek(clip.start);
        return;
      }
      if (e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        if (clip.locked || clip.lane === 0) return;
        e.preventDefault();
        e.stopPropagation();
        const step = e.shiftKey ? 10 : 1;
        const dir = e.key === "ArrowRight" ? 1 : -1;
        const nextStart = Math.max(0, clip.start + dir * step);
        if (nextStart !== clip.start) {
          edit(clip.id, { start: nextStart });
        }
      }
    },
    [edit, seek, select],
  );

  // Build adaptive ticks for ruler
  const { major: majorInterval, minor: minorInterval } = useMemo(
    () => chooseTickInterval(pxPerFrame),
    [pxPerFrame],
  );

  const rulerTicks = useMemo(() => {
    const showFrames = majorInterval < FPS;
    const ticks: { frame: number; major: boolean; label: string }[] = [];
    const step = minorInterval > 0 ? minorInterval : majorInterval;
    const endFrame = Math.ceil((trackWidthPx - TRACK_PAD) / pxPerFrame);
    for (let f = 0; f <= endFrame; f += step) {
      const isMajor = f % majorInterval === 0;
      ticks.push({
        frame: f,
        major: isMajor,
        label: isMajor ? formatRulerTick(f, showFrames) : "",
      });
    }
    return ticks;
  }, [majorInterval, minorInterval, pxPerFrame, trackWidthPx]);

  // Compute main-lane vertical offset & height for reorder insertion marker
  const mainLaneBounds = useMemo(() => {
    let top = 0;
    for (const lane of lanes) {
      const h = lane === 0 ? MAIN_LANE_H : OTHER_LANE_H;
      if (lane === 0) return { top, height: h };
      top += h;
    }
    return { top: 0, height: MAIN_LANE_H };
  }, [lanes]);

  const effectiveSnapActive = snap !== shiftHeld;
  const sliderVal = pxToSlider(pxPerFrame);

  const activeSnapFrame =
    interaction &&
    (interaction.kind === "trim-left" ||
      interaction.kind === "trim-right" ||
      interaction.kind === "move")
      ? interaction.snapFrame
      : null;

  const activeInsertFrame =
    interaction &&
    interaction.kind === "move" &&
    interaction.moved &&
    interaction.origLane === 0
      ? interaction.insertFrame
      : null;

  const activeGhost = useMemo(() => {
    if (
      !interaction ||
      interaction.kind !== "move" ||
      !interaction.moved ||
      interaction.origLane === 0 ||
      interaction.nextLane === interaction.origLane
    ) {
      return null;
    }
    const clip = movie.clips.find((c) => c.id === interaction.clipId);
    if (!clip) return null;
    return {
      clip,
      lane: interaction.nextLane,
      start: interaction.nextStart,
    };
  }, [interaction, movie.clips]);

  const rootCls = [
    "tl-root",
    interaction?.kind === "move" && interaction.moved ? "tl-is-dragging" : "",
    interaction?.kind === "trim-left" || interaction?.kind === "trim-right"
      ? "tl-is-trimming"
      : "",
  ]
    .filter(Boolean)
    .join(" ");

  const playheadX = TRACK_PAD + Math.max(0, time) * pxPerFrame;

  return (
    <div
      ref={rootRef}
      className={rootCls}
      tabIndex={0}
      role="region"
      aria-label="Timeline"
      onKeyDown={handleRootKeyDown}
    >
      {/* Top Timeline Utility Bar */}
      <div className="tl-bar">
        <div className="tl-bar-left">
          <div
            className="tl-timecode"
            aria-live="off"
            aria-label="Current time and total duration"
          >
            <span className="tl-tc-now">{formatTimecode(time)}</span>
            <span className="tl-tc-sep">/</span>
            <span className="tl-tc-total">{formatTimecode(duration)}</span>
          </div>
          <span className="tl-divider" aria-hidden="true" />
          <span
            className={`tl-snap-pill${effectiveSnapActive ? " is-on" : ""}${
              shiftHeld ? " is-shift" : ""
            }`}
            title={
              shiftHeld
                ? `Snapping temporarily ${effectiveSnapActive ? "enabled" : "paused"} (release Shift to restore)`
                : `Snapping ${snap ? "on" : "off"} — hold Shift while dragging to temporarily invert`
            }
          >
            <Magnet size={11} aria-hidden="true" />
            <span className="tl-snap-text">
              {shiftHeld
                ? effectiveSnapActive
                  ? "Snap (Shift)"
                  : "Snap paused"
                : snap
                  ? "Snap"
                  : "Snap off"}
            </span>
          </span>
        </div>

        <div className="tl-bar-right">
          <button
            type="button"
            className="tl-btn"
            onClick={() => zoomByFactor(1 / 1.3)}
            aria-label="Zoom out timeline"
            title="Zoom out (-)"
            disabled={pxPerFrame <= MIN_PX_PER_FRAME + 1e-4}
          >
            <ZoomOut size={13} aria-hidden="true" />
          </button>
          <input
            type="range"
            className="tl-zoom-slider"
            min={0}
            max={100}
            step={0.5}
            value={sliderVal}
            onChange={(e) => handleSliderChange(Number(e.target.value))}
            aria-label="Timeline zoom"
            style={{ "--tl-progress": `${sliderVal}%` } as CSSProperties}
          />
          <button
            type="button"
            className="tl-btn"
            onClick={() => zoomByFactor(1.3)}
            aria-label="Zoom in timeline"
            title="Zoom in (+)"
            disabled={pxPerFrame >= MAX_PX_PER_FRAME - 1e-4}
          >
            <ZoomIn size={13} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="tl-btn tl-fit-btn"
            onClick={fitTimeline}
            aria-label="Fit timeline to view"
            title="Fit timeline to view"
          >
            <Maximize2 size={12} aria-hidden="true" />
            <span className="tl-fit-text">Fit</span>
          </button>
        </div>
      </div>

      {/* Unified Horizontal & Vertical Scroll Area */}
      <div ref={scrollRef} className="tl-scroll">
        <div
          className="tl-canvas"
          style={{ width: `calc(var(--tl-label-w) + ${trackWidthPx}px)` }}
        >
          {/* Sticky Top Ruler */}
          <div className="tl-ruler-row">
            <div ref={cornerRef} className="tl-corner" aria-hidden="true">
              {FPS} fps
            </div>
            <div
              className="tl-ruler"
              role="slider"
              tabIndex={0}
              aria-label="Playhead position"
              aria-valuemin={0}
              aria-valuemax={maxSeekFrame}
              aria-valuenow={clamp(Math.round(time), 0, maxSeekFrame)}
              aria-valuetext={formatTimecode(time)}
              onPointerDown={(e) => handleRulerPointerDown(e, "scrub")}
            >
              {rulerTicks.map((t) => (
                <div
                  key={t.frame}
                  className={`tl-tick ${t.major ? "is-major" : "is-minor"}`}
                  style={{ left: `${TRACK_PAD + t.frame * pxPerFrame}px` }}
                >
                  {t.major && <span className="tl-tick-label">{t.label}</span>}
                </div>
              ))}

              {/* Marker Pins */}
              {movie.markers.map((m, idx) => (
                <button
                  key={`${m}-${idx}`}
                  type="button"
                  className="tl-marker-pin"
                  style={{ left: `${TRACK_PAD + m * pxPerFrame}px` }}
                  aria-label={`Seek to marker at ${formatTimecode(m)}`}
                  title={`Marker · ${formatTimecode(m)}`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    seek(clamp(Math.round(m), 0, maxSeekFrame));
                  }}
                >
                  <span className="tl-marker-head" aria-hidden="true" />
                </button>
              ))}

              {/* Playhead Grab Handle */}
              <div
                className="tl-playhead-handle"
                style={{ left: `${playheadX}px` }}
                aria-hidden="true"
                onPointerDown={(e) => handleRulerPointerDown(e, "playhead")}
              >
                <span className="tl-playhead-cap" />
                <span className="tl-playhead-handle-stem" />
              </div>
            </div>
          </div>

          {/* Track Lanes */}
          <div className="tl-lanes">
            {lanes.map((lane) => {
              const clips = laneClipsMap.get(lane) ?? [];
              const isMain = lane === 0;
              const isAudio = lane < 0;
              const name = laneLabel(lane);
              const laneHeight = isMain ? MAIN_LANE_H : OTHER_LANE_H;
              const isDropTarget =
                interaction?.kind === "move" &&
                interaction.moved &&
                interaction.origLane !== 0 &&
                interaction.nextLane === lane &&
                ((interaction.origLane > 0 && lane >= 1) ||
                  (interaction.origLane < 0 && lane <= -1));

              const rowCls = [
                "tl-lane-row",
                isMain ? "is-main" : "",
                isAudio ? "is-audio" : "",
                isDropTarget ? "is-drop-target" : "",
              ]
                .filter(Boolean)
                .join(" ");

              return (
                <div
                  key={lane}
                  className={rowCls}
                  ref={(el) => {
                    if (el) laneRowRefs.current.set(lane, el);
                    else laneRowRefs.current.delete(lane);
                  }}
                >
                  <div
                    className="tl-lane-label"
                    title={`${name} (${clips.length} clips)`}
                  >
                    <LaneIcon lane={lane} />
                    <span className="tl-lane-name">{name}</span>
                    {clips.length > 0 && (
                      <span className="tl-lane-count">{clips.length}</span>
                    )}
                  </div>
                  <div className="tl-lane-track">
                    {isMain && clips.length === 0 && (
                      <span className="tl-empty-hint">
                        No clips on main track
                      </span>
                    )}

                    {clips.map((clip) => {
                      const isActiveTrim =
                        interaction &&
                        (interaction.kind === "trim-left" ||
                          interaction.kind === "trim-right") &&
                        interaction.clipId === clip.id;
                      const isActiveMove =
                        interaction &&
                        interaction.kind === "move" &&
                        interaction.moved &&
                        interaction.clipId === clip.id;

                      let effStart = clip.start;
                      let effLength = clip.length;
                      let effOffset = clip.offset;
                      let isDragging = false;
                      let isReorderSource = false;

                      if (isActiveTrim) {
                        effLength = interaction.nextLength;
                        effOffset = interaction.nextOffset;
                        if (interaction.kind === "trim-left") {
                          if (clip.lane === 0) {
                            const delta = clip.length - interaction.nextLength;
                            effStart = Math.max(0, clip.start + delta);
                          } else {
                            effStart = interaction.nextStart;
                          }
                        }
                      } else if (isActiveMove) {
                        if (clip.lane === 0) {
                          isReorderSource = true;
                        } else if (interaction.nextLane === clip.lane) {
                          effStart = interaction.nextStart;
                          isDragging = true;
                        } else {
                          isReorderSource = true;
                        }
                      }

                      const leftPx = TRACK_PAD + effStart * pxPerFrame;
                      const widthPx = Math.max(4, effLength * pxPerFrame);
                      const asset = clip.asset
                        ? assetMap.get(clip.asset)
                        : undefined;
                      const pageThumb = clip.page
                        ? pageThumbs[clip.page]
                        : undefined;

                      return (
                        <div
                          key={clip.id}
                          style={{
                            position: "absolute",
                            left: `${leftPx}px`,
                            top: 0,
                            bottom: 0,
                            width: `${widthPx}px`,
                          }}
                        >
                          <ClipVisual
                            clip={clip}
                            asset={asset}
                            pageThumb={pageThumb}
                            effStart={effStart}
                            effLength={effLength}
                            effOffset={effOffset}
                            widthPx={widthPx}
                            laneHeight={laneHeight}
                            isSelected={clip.id === selected}
                            isDragging={isDragging}
                            isTrimming={Boolean(isActiveTrim)}
                            isReorderSource={isReorderSource}
                            isGhost={false}
                            laneName={name}
                            onPointerDown={(e) =>
                              handleClipPointerDown(e, clip)
                            }
                            onTrimDown={(e, edge) =>
                              handleTrimPointerDown(e, clip, edge)
                            }
                            onKeyDown={(e) => handleClipKeyDown(e, clip)}
                          />
                        </div>
                      );
                    })}

                    {/* Ghost preview when moving a non-main clip to another compatible lane */}
                    {activeGhost && activeGhost.lane === lane && (
                      <div
                        style={{
                          position: "absolute",
                          left: `${TRACK_PAD + activeGhost.start * pxPerFrame}px`,
                          top: 0,
                          bottom: 0,
                          width: `${Math.max(4, activeGhost.clip.length * pxPerFrame)}px`,
                          pointerEvents: "none",
                        }}
                      >
                        <ClipVisual
                          clip={activeGhost.clip}
                          asset={
                            activeGhost.clip.asset
                              ? assetMap.get(activeGhost.clip.asset)
                              : undefined
                          }
                          pageThumb={
                            activeGhost.clip.page
                              ? pageThumbs[activeGhost.clip.page]
                              : undefined
                          }
                          effStart={activeGhost.start}
                          effLength={activeGhost.clip.length}
                          effOffset={activeGhost.clip.offset}
                          widthPx={Math.max(
                            4,
                            activeGhost.clip.length * pxPerFrame,
                          )}
                          laneHeight={laneHeight}
                          isSelected={true}
                          isDragging={true}
                          isTrimming={false}
                          isReorderSource={false}
                          isGhost={true}
                          laneName={name}
                        />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Full-height marker guides, snap line, reorder insert line, playhead line */}
            <div className="tl-overlay" aria-hidden="true">
              {movie.markers.map((m, idx) => (
                <div
                  key={`line-${m}-${idx}`}
                  className="tl-marker-line"
                  style={{ left: `${TRACK_PAD + m * pxPerFrame}px` }}
                />
              ))}

              {activeSnapFrame !== null && (
                <div
                  className="tl-snap-line"
                  style={{
                    left: `${TRACK_PAD + activeSnapFrame * pxPerFrame}px`,
                  }}
                />
              )}

              {activeInsertFrame !== null && (
                <div
                  className="tl-insert-line"
                  style={{
                    left: `${TRACK_PAD + activeInsertFrame * pxPerFrame}px`,
                    top: `${mainLaneBounds.top + 2}px`,
                    height: `${mainLaneBounds.height - 4}px`,
                  }}
                />
              )}

              <div
                className="tl-playhead-line"
                style={{ left: `${playheadX}px` }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

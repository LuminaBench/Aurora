import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Captions,
  Check,
  Download,
  Loader2,
  MapPin,
  Merge,
  Mic,
  MicOff,
  Play,
  Plus,
  RotateCcw,
  Scissors,
  Square,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { type Clip, FPS } from "./movie-types";
import "./subtitles.css";

type CueEntry = { start: number; length: number; text: string };
type CueItem = CueEntry & { id: string };
type TabId = "captions" | "voiceover";
type MicStatus = "idle" | "requesting" | "ready" | "error";
type RecState = "idle" | "countdown" | "recording" | "review";
type RecordedTake = {
  blob: Blob;
  url: string;
  durationMs: number;
  mimeType: string;
  insertFrame: number;
};

type SubtitlesProps = {
  initialTab?: TabId;
  clips: Clip[];
  time: number;
  duration: number;
  seek: (frame: number) => void;
  replace: (entries: { start: number; length: number; text: string }[]) => void;
  voice: (file: File, atFrame: number) => Promise<void>;
  toast: (msg: string) => void;
};

type AudioContextCtor = typeof AudioContext;

function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as Window & { webkitAudioContext?: AudioContextCtor };
  return window.AudioContext ?? win.webkitAudioContext ?? null;
}

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, "0");
}

function pad3(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(3, "0");
}

function formatTimecode(frame: number): string {
  const safe = Math.max(0, Math.round(frame));
  const totalSec = Math.floor(safe / FPS);
  const ff = safe % FPS;
  const hh = Math.floor(totalSec / 3600);
  const mm = Math.floor((totalSec % 3600) / 60);
  const ss = totalSec % 60;
  if (hh > 0) return `${pad2(hh)}:${pad2(mm)}:${pad2(ss)}.${pad2(ff)}`;
  return `${pad2(mm)}:${pad2(ss)}.${pad2(ff)}`;
}

function formatVoiceTimecode(frame: number): string {
  const safe = Math.max(0, Math.round(frame));
  const totalSec = Math.floor(safe / FPS);
  const ff = safe % FPS;
  const hh = Math.floor(totalSec / 3600);
  const mm = Math.floor((totalSec % 3600) / 60);
  const ss = totalSec % 60;
  if (hh > 0) return `${pad2(hh)}:${pad2(mm)}:${pad2(ss)}:${pad2(ff)}`;
  return `${pad2(mm)}:${pad2(ss)}:${pad2(ff)}`;
}

function formatDuration(frames: number): string {
  const safe = Math.max(0, Math.round(frames));
  const sec = safe / FPS;
  if (sec >= 60) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${pad2(s)}`;
  }
  return `${sec.toFixed(safe % FPS === 0 ? 1 : 2).replace(/\.(\d)0$/, ".$1")}s`;
}

function formatElapsedMs(ms: number): string {
  const safe = Math.max(0, ms);
  const totalSec = Math.floor(safe / 1000);
  const tenths = Math.floor((safe % 1000) / 100);
  const mm = Math.floor(totalSec / 60);
  const ss = totalSec % 60;
  return `${pad2(mm)}:${pad2(ss)}.${tenths}`;
}

function formatExportTimestamp(frame: number, sep: "," | "."): string {
  const totalMs = Math.round((Math.max(0, frame) / FPS) * 1000);
  const hh = Math.floor(totalMs / 3600000);
  const mm = Math.floor((totalMs % 3600000) / 60000);
  const ss = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return `${pad2(hh)}:${pad2(mm)}:${pad2(ss)}${sep}${pad3(ms)}`;
}

function parseSubtitleTimestampToSec(raw: string): number | null {
  const match = raw
    .trim()
    .match(/^(?:(\d+):)?(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?$/);
  if (!match) return null;
  const hh = match[1] ? Number(match[1]) : 0;
  const mm = Number(match[2]);
  const ss = Number(match[3]);
  const ms = match[4] ? Number(match[4].padEnd(3, "0")) : 0;
  if (
    !Number.isFinite(hh) ||
    !Number.isFinite(mm) ||
    !Number.isFinite(ss) ||
    !Number.isFinite(ms) ||
    ss >= 60 ||
    (match[1] !== undefined && mm >= 60)
  ) {
    return null;
  }
  return hh * 3600 + mm * 60 + ss + ms / 1000;
}

function parseCueInputToFrame(raw: string): number | null {
  const s = raw.trim();
  if (!s || s.startsWith("-")) return null;

  // Colon-separated frames: HH:MM:SS:ff or MM:SS:ff
  const frameColon = s.match(/^(?:(\d+):)?(\d{1,2}):(\d{2}):(\d{1,2})$/);
  if (frameColon) {
    const hh = frameColon[1] ? Number(frameColon[1]) : 0;
    const mm = Number(frameColon[2]);
    const ss = Number(frameColon[3]);
    const ff = Number(frameColon[4]);
    if (ss >= 60 || (frameColon[1] !== undefined && mm >= 60)) return null;
    return Math.max(0, (hh * 3600 + mm * 60 + ss) * FPS + ff);
  }

  // Timecode with optional fractional part: HH:MM:SS(.mmm|.ff|.d) or MM:SS(.mmm|.ff|.d)
  const tc = s.match(/^(?:(\d+):)?(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?$/);
  if (tc) {
    const hh = tc[1] ? Number(tc[1]) : 0;
    const mm = Number(tc[2]);
    const ss = Number(tc[3]);
    if (ss >= 60 || (tc[1] !== undefined && mm >= 60)) return null;
    const baseSec = hh * 3600 + mm * 60 + ss;
    const frac = tc[4];
    if (!frac) return Math.max(0, baseSec * FPS);
    if (frac.length === 3) {
      return Math.max(0, Math.round((baseSec + Number(frac) / 1000) * FPS));
    }
    if (frac.length === 2) {
      // Matches displayed MM:SS.ff round-trip format exactly.
      return Math.max(0, baseSec * FPS + Number(frac));
    }
    // Single digit treated as tenths of a second.
    return Math.max(0, Math.round((baseSec + Number(frac) / 10) * FPS));
  }

  // Plain seconds (e.g. "4", "4.5", "12,25")
  const plain = s.replace(",", ".");
  if (/^\d+(?:\.\d+)?$/.test(plain)) {
    const sec = Number(plain);
    if (Number.isFinite(sec) && sec >= 0) {
      return Math.max(0, Math.round(sec * FPS));
    }
  }

  return null;
}

function stripCueTags(raw: string): string {
  const withoutTags = raw
    .replace(/<\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3}>/g, "")
    .replace(
      /<\/?(?:c(?:\.[^>\s]+)?|i|b|u|s|ruby|rt|v(?:\.[^>\s]+)?(?:\s+[^>]*)?|lang(?:\s+[^>]*)?|font(?:\s+[^>]*)?)>/gi,
      "",
    );
  return withoutTags
    .replace(/&nbsp;/gi, " ")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&");
}

function parseSubtitlesFile(content: string): {
  entries: CueEntry[];
  error?: string;
} {
  const normalized = content
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .trim();
  if (!normalized) {
    return { entries: [], error: "The selected subtitle file is empty." };
  }

  const blocks = normalized.split(/\n[ \t]*\n+/);
  const parsed: CueEntry[] = [];

  for (let i = 0; i < blocks.length; i++) {
    const lines = blocks[i].split("\n");
    if (lines.length === 0) continue;
    const first = lines[0].trim();
    if (!first) continue;

    // Skip WebVTT header and metadata blocks.
    if (i === 0 && /^WEBVTT(?:[\s\t]|$)/i.test(first)) continue;
    if (/^NOTE(?:[\s\t]|$)/i.test(first)) continue;
    if (/^(?:STYLE|REGION)\s*$/i.test(first)) continue;

    const timingIndex = lines.findIndex(
      (line, idx) => idx <= 1 && line.includes("-->"),
    );
    if (timingIndex === -1) continue;

    const timingMatch = lines[timingIndex]
      .trim()
      .match(/^(\S+)\s*-->\s*(\S+)(?:[\s\t].*)?$/);
    if (!timingMatch) continue;

    const startSec = parseSubtitleTimestampToSec(timingMatch[1]);
    const endSec = parseSubtitleTimestampToSec(timingMatch[2]);
    if (startSec === null || endSec === null || endSec < startSec) continue;

    const textLines = lines
      .slice(timingIndex + 1)
      .map((line) => stripCueTags(line).trim())
      .filter((line) => line.length > 0);
    const text = textLines.join("\n").trim();
    if (!text) continue;

    const start = Math.max(0, Math.round(startSec * FPS));
    const end = Math.round(endSec * FPS);
    const length = Math.max(1, end - start);
    parsed.push({ start, length, text });
  }

  if (parsed.length === 0) {
    return {
      entries: [],
      error: "No valid caption cues found. Check SRT or VTT formatting.",
    };
  }

  parsed.sort((a, b) => a.start - b.start || a.length - b.length);
  return { entries: parsed };
}

function serializeSrt(cues: CueEntry[]): string {
  return cues
    .map((cue, index) => {
      const start = formatExportTimestamp(cue.start, ",");
      const end = formatExportTimestamp(cue.start + cue.length, ",");
      return `${index + 1}\n${start} --> ${end}\n${cue.text}`;
    })
    .join("\n\n")
    .concat(cues.length > 0 ? "\n" : "");
}

function serializeVtt(cues: CueEntry[]): string {
  const body = cues
    .map((cue) => {
      const start = formatExportTimestamp(cue.start, ".");
      const end = formatExportTimestamp(cue.start + cue.length, ".");
      return `${start} --> ${end}\n${cue.text}`;
    })
    .join("\n\n");
  return `WEBVTT\n\n${body}${cues.length > 0 ? "\n" : ""}`;
}

function downloadSubtitleFile(
  filename: string,
  content: string,
  mime: string,
): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function normalizeEntries(entries: CueEntry[]): CueEntry[] {
  return entries
    .map((e) => ({
      start: Math.max(0, Math.round(e.start)),
      length: Math.max(1, Math.round(e.length)),
      text: e.text,
    }))
    .sort((a, b) => a.start - b.start || a.length - b.length);
}

function splitCueText(text: string, ratio: number): [string, string] {
  const trimmed = text.trim();
  if (!trimmed) return ["", ""];

  const lines = trimmed
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length >= 2) {
    const cut = Math.min(
      lines.length - 1,
      Math.max(1, Math.round(lines.length * ratio)),
    );
    return [lines.slice(0, cut).join("\n"), lines.slice(cut).join("\n")];
  }

  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    const cut = Math.min(
      words.length - 1,
      Math.max(1, Math.round(words.length * ratio)),
    );
    return [words.slice(0, cut).join(" "), words.slice(cut).join(" ")];
  }

  return [trimmed, ""];
}

function pickAudioMimeType(): string {
  if (
    typeof MediaRecorder === "undefined" ||
    typeof MediaRecorder.isTypeSupported !== "function"
  ) {
    return "";
  }
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/ogg;codecs=opus",
    "audio/mp4",
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // Ignore probe error and keep checking.
    }
  }
  return "";
}

function audioExtensionForMime(mime: string): string {
  const lower = mime.toLowerCase();
  if (lower.includes("ogg")) return "ogg";
  if (lower.includes("mp4") || lower.includes("m4a")) return "m4a";
  return "webm";
}

function describeMicError(err: unknown): string {
  if (err && typeof err === "object" && "name" in err) {
    const name = String((err as { name: unknown }).name);
    if (name === "NotAllowedError" || name === "PermissionDeniedError") {
      return "Microphone access was denied. Allow microphone permission in your browser site settings and try again.";
    }
    if (name === "NotFoundError" || name === "DevicesNotFoundError") {
      return "No microphone was found. Connect a microphone and try again.";
    }
    if (name === "NotReadableError" || name === "TrackStartError") {
      return "Your microphone is busy in another app. Close it and try again.";
    }
    if (name === "SecurityError") {
      return "Microphone recording requires HTTPS or localhost.";
    }
  }
  return "Could not access the microphone. Check browser permissions and try again.";
}

export function Subtitles({
  initialTab = "captions",
  clips,
  time,
  duration,
  seek,
  replace,
  voice,
  toast,
}: SubtitlesProps): React.JSX.Element {
  const [tab, setTab] = useState<TabId>(initialTab);
  const [textDrafts, setTextDrafts] = useState<Record<string, string>>({});
  const [timeDrafts, setTimeDrafts] = useState<Record<string, string>>({});
  const [importError, setImportError] = useState<string | null>(null);

  // Voiceover state lives here so switching tabs never stops a recording or drops a take.
  const [micStatus, setMicStatus] = useState<MicStatus>("idle");
  const [micError, setMicError] = useState<string | null>(null);
  const [recState, setRecState] = useState<RecState>("idle");
  const [countdownEnabled, setCountdownEnabled] = useState<boolean>(true);
  const [countdownLeft, setCountdownLeft] = useState<number>(3);
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [recInsertFrame, setRecInsertFrame] = useState<number>(0);
  const [take, setTake] = useState<RecordedTake | null>(null);
  const [inserting, setInserting] = useState<boolean>(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRefs = useRef<Map<string, HTMLTextAreaElement>>(new Map());
  const tabCaptionsRef = useRef<HTMLButtonElement | null>(null);
  const tabVoiceRef = useRef<HTMLButtonElement | null>(null);
  const meterBarRef = useRef<HTMLDivElement | null>(null);

  // Keep latest draft text synced across blur->click races before parent re-renders.
  const pendingTextRef = useRef<Map<string, string>>(new Map());
  const prevCueMapRef = useRef<Map<string, CueItem>>(new Map());
  const pendingFocusStartRef = useRef<number | null>(null);
  const skipNextBlurCommitRef = useRef<Set<string>>(new Set());

  // Voiceover imperative refs for reliable cleanup.
  const timeRef = useRef<number>(time);
  const unmountedRef = useRef<boolean>(false);
  const discardOnStopRef = useRef<boolean>(false);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const countdownIntervalRef = useRef<number | null>(null);
  const elapsedIntervalRef = useRef<number | null>(null);
  const recStartMsRef = useRef<number>(0);
  const recInsertFrameRef = useRef<number>(0);
  const takeUrlRef = useRef<string | null>(null);
  const peakLevelRef = useRef<number>(0);

  timeRef.current = time;

  const cues = useMemo<CueItem[]>(() => {
    return clips
      .filter((c) => c.kind === "caption")
      .map((c) => ({
        id: c.id,
        start: Math.max(0, Math.round(c.start)),
        length: Math.max(1, Math.round(c.length)),
        text: c.text ?? "",
      }))
      .sort(
        (a, b) =>
          a.start - b.start || a.length - b.length || a.id.localeCompare(b.id),
      );
  }, [clips]);

  // Sync drafts with external clip changes (e.g. undo/redo or timeline drags).
  useEffect(() => {
    const prevMap = prevCueMapRef.current;
    const nextMap = new Map<string, CueItem>();
    for (const cue of cues) nextMap.set(cue.id, cue);

    for (const id of Array.from(pendingTextRef.current.keys())) {
      const nextCue = nextMap.get(id);
      const prevCue = prevMap.get(id);
      if (!nextCue || !prevCue || nextCue.text !== prevCue.text) {
        pendingTextRef.current.delete(id);
      }
    }

    setTextDrafts((prev) => {
      let changed = false;
      const next: Record<string, string> = {};
      for (const [id, val] of Object.entries(prev)) {
        const nextCue = nextMap.get(id);
        const prevCue = prevMap.get(id);
        if (nextCue && prevCue && nextCue.text === prevCue.text) {
          next[id] = val;
        } else {
          changed = true;
        }
      }
      return changed ? next : prev;
    });

    setTimeDrafts((prev) => {
      let changed = false;
      const next: Record<string, string> = {};
      for (const [key, val] of Object.entries(prev)) {
        const sepIdx = key.lastIndexOf(":");
        const id = key.slice(0, sepIdx);
        const field = key.slice(sepIdx + 1);
        const nextCue = nextMap.get(id);
        const prevCue = prevMap.get(id);
        const sameTiming =
          nextCue &&
          prevCue &&
          (field === "start"
            ? nextCue.start === prevCue.start
            : nextCue.start + nextCue.length ===
              prevCue.start + prevCue.length);
        if (sameTiming) {
          next[key] = val;
        } else {
          changed = true;
        }
      }
      return changed ? next : prev;
    });

    prevCueMapRef.current = nextMap;

    // Focus and scroll newly added cue once parent supplies its Clip.
    if (pendingFocusStartRef.current !== null) {
      const targetStart = pendingFocusStartRef.current;
      const target =
        cues.find((c) => c.start === targetStart && c.text === "") ??
        cues.find((c) => c.start === targetStart);
      if (target) {
        pendingFocusStartRef.current = null;
        const el = textareaRefs.current.get(target.id);
        if (el) {
          el.scrollIntoView({ block: "nearest", behavior: "smooth" });
          el.focus();
        }
      }
    }
  }, [cues]);

  // Compute overlaps and out-of-range warnings.
  const warnings = useMemo(() => {
    const overlapIds = new Set<string>();
    const outOfRangeIds = new Set<string>();
    let overlapPairs = 0;

    for (let i = 0; i < cues.length; i++) {
      const curr = cues[i];
      const currEnd = curr.start + curr.length;
      if (duration > 0 && currEnd > duration) {
        outOfRangeIds.add(curr.id);
      }
      if (i < cues.length - 1) {
        const next = cues[i + 1];
        if (currEnd > next.start) {
          overlapPairs += 1;
          overlapIds.add(curr.id);
          overlapIds.add(next.id);
        }
      }
    }

    return { overlapIds, outOfRangeIds, overlapPairs };
  }, [cues, duration]);

  const getDraftAwareEntries = useCallback(
    (excludeId?: string): CueEntry[] => {
      return cues
        .filter((c) => c.id !== excludeId)
        .map((c) => ({
          start: c.start,
          length: c.length,
          text: pendingTextRef.current.get(c.id) ?? c.text,
        }));
    },
    [cues],
  );

  const commitTextForCue = useCallback(
    (cue: CueItem, value: string) => {
      if (value === cue.text) {
        pendingTextRef.current.delete(cue.id);
        setTextDrafts((prev) => {
          if (!(cue.id in prev)) return prev;
          const copy = { ...prev };
          delete copy[cue.id];
          return copy;
        });
        return;
      }
      pendingTextRef.current.set(cue.id, value);
      const entries = normalizeEntries(
        cues.map((c) => ({
          start: c.start,
          length: c.length,
          text:
            c.id === cue.id
              ? value
              : (pendingTextRef.current.get(c.id) ?? c.text),
        })),
      );
      replace(entries);
      setTextDrafts((prev) => {
        if (!(cue.id in prev)) return prev;
        const copy = { ...prev };
        delete copy[cue.id];
        return copy;
      });
    },
    [cues, replace],
  );

  const handleImportClick = () => {
    setImportError(null);
    fileInputRef.current?.click();
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const content = await file.text();
      if (unmountedRef.current) return;
      const result = parseSubtitlesFile(content);
      if (result.error) {
        setImportError(result.error);
        toast(result.error);
        return;
      }
      setImportError(null);
      pendingTextRef.current.clear();
      setTextDrafts({});
      setTimeDrafts({});
      replace(normalizeEntries(result.entries));
      toast(
        `Imported ${result.entries.length} ${result.entries.length === 1 ? "cue" : "cues"}`,
      );
    } catch {
      const msg = "Could not read that subtitle file.";
      setImportError(msg);
      toast(msg);
    }
  };

  const handleExport = (format: "srt" | "vtt") => {
    const entries = normalizeEntries(getDraftAwareEntries());
    if (entries.length === 0) return;
    if (format === "srt") {
      downloadSubtitleFile(
        "captions.srt",
        serializeSrt(entries),
        "application/x-subrip;charset=utf-8",
      );
      toast(`Downloaded ${entries.length} cues as SRT`);
    } else {
      downloadSubtitleFile(
        "captions.vtt",
        serializeVtt(entries),
        "text/vtt;charset=utf-8",
      );
      toast(`Downloaded ${entries.length} cues as VTT`);
    }
  };

  const handleAddCue = () => {
    const at = Math.max(0, Math.round(time));
    const nextCue = cues.find((c) => c.start > at);
    let length = 60;
    if (nextCue) {
      const gap = nextCue.start - at;
      if (gap >= 15) length = Math.min(60, gap);
    }
    pendingFocusStartRef.current = at;
    const entries = normalizeEntries([
      ...getDraftAwareEntries(),
      { start: at, length, text: "" },
    ]);
    replace(entries);
  };

  const handleDeleteCue = (cue: CueItem) => {
    pendingTextRef.current.delete(cue.id);
    setTextDrafts((prev) => {
      if (!(cue.id in prev)) return prev;
      const copy = { ...prev };
      delete copy[cue.id];
      return copy;
    });
    replace(normalizeEntries(getDraftAwareEntries(cue.id)));
  };

  const handleSplitCue = (cue: CueItem) => {
    if (cue.length < 2) return;
    const cueEnd = cue.start + cue.length;
    const playhead = Math.round(time);
    const splitAt =
      playhead > cue.start && playhead < cueEnd
        ? playhead
        : cue.start + Math.floor(cue.length / 2);

    const lenA = splitAt - cue.start;
    const lenB = cueEnd - splitAt;
    if (lenA < 1 || lenB < 1) return;

    const currentText = pendingTextRef.current.get(cue.id) ?? cue.text;
    const [textA, textB] = splitCueText(currentText, lenA / cue.length);

    pendingTextRef.current.delete(cue.id);
    const nextEntries: CueEntry[] = [];
    for (const c of cues) {
      if (c.id === cue.id) {
        nextEntries.push({ start: cue.start, length: lenA, text: textA });
        nextEntries.push({ start: splitAt, length: lenB, text: textB });
      } else {
        nextEntries.push({
          start: c.start,
          length: c.length,
          text: pendingTextRef.current.get(c.id) ?? c.text,
        });
      }
    }
    replace(normalizeEntries(nextEntries));
  };

  const handleMergeNext = (index: number) => {
    if (index < 0 || index >= cues.length - 1) return;
    const curr = cues[index];
    const next = cues[index + 1];
    const currText = (pendingTextRef.current.get(curr.id) ?? curr.text).trim();
    const nextText = (pendingTextRef.current.get(next.id) ?? next.text).trim();
    const mergedEnd = Math.max(
      curr.start + curr.length,
      next.start + next.length,
    );
    const mergedText = [currText, nextText].filter(Boolean).join("\n");

    pendingTextRef.current.delete(curr.id);
    pendingTextRef.current.delete(next.id);

    const nextEntries: CueEntry[] = [];
    for (let i = 0; i < cues.length; i++) {
      if (i === index) {
        nextEntries.push({
          start: curr.start,
          length: Math.max(1, mergedEnd - curr.start),
          text: mergedText,
        });
      } else if (i === index + 1) {
        continue;
      } else {
        const c = cues[i];
        nextEntries.push({
          start: c.start,
          length: c.length,
          text: pendingTextRef.current.get(c.id) ?? c.text,
        });
      }
    }
    replace(normalizeEntries(nextEntries));
  };

  const handleFixOverlaps = () => {
    const entries = normalizeEntries(getDraftAwareEntries());
    let fixed = 0;
    for (let i = 0; i < entries.length - 1; i++) {
      const curr = entries[i];
      const next = entries[i + 1];
      if (curr.start + curr.length > next.start) {
        const trimmedLength = Math.max(1, next.start - curr.start);
        if (trimmedLength !== curr.length) {
          entries[i] = { ...curr, length: trimmedLength };
          fixed += 1;
        }
      }
    }
    if (fixed > 0) {
      replace(entries);
      toast(`Fixed ${fixed} ${fixed === 1 ? "overlap" : "overlaps"}`);
    }
  };

  const commitTimeField = (
    cue: CueItem,
    field: "start" | "end",
    raw: string,
  ) => {
    const key = `${cue.id}:${field}`;
    setTimeDrafts((prev) => {
      if (!(key in prev)) return prev;
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });

    const parsed = parseCueInputToFrame(raw);
    if (parsed === null) {
      toast("Invalid time. Use MM:SS.ff, HH:MM:SS.mmm, or seconds.");
      return;
    }

    const oldEnd = cue.start + cue.length;
    let nextStart = cue.start;
    let nextLength = cue.length;

    if (field === "start") {
      nextStart = Math.max(0, parsed);
      if (nextStart === cue.start) return;
      nextLength = nextStart < oldEnd ? oldEnd - nextStart : cue.length;
    } else {
      if (parsed === oldEnd) return;
      if (parsed <= cue.start) {
        nextLength = 1;
        toast("End time must be after start time.");
      } else {
        nextLength = parsed - cue.start;
      }
    }

    const nextEntries = cues.map((c) => ({
      start: c.id === cue.id ? nextStart : c.start,
      length: c.id === cue.id ? Math.max(1, nextLength) : c.length,
      text: pendingTextRef.current.get(c.id) ?? c.text,
    }));
    replace(normalizeEntries(nextEntries));
  };

  const handleTimeKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    cue: CueItem,
    field: "start" | "end",
  ) => {
    const key = `${cue.id}:${field}`;
    if (e.key === "Enter") {
      e.preventDefault();
      skipNextBlurCommitRef.current.add(key);
      commitTimeField(cue, field, e.currentTarget.value);
      e.currentTarget.blur();
    } else if (e.key === "Escape") {
      e.preventDefault();
      skipNextBlurCommitRef.current.add(key);
      setTimeDrafts((prev) => {
        if (!(key in prev)) return prev;
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
      e.currentTarget.blur();
    }
  };

  // --- Voiceover helpers & strict lifecycle cleanup ---
  const clearCountdown = useCallback(() => {
    if (countdownIntervalRef.current !== null) {
      window.clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
  }, []);

  const clearElapsedTimer = useCallback(() => {
    if (elapsedIntervalRef.current !== null) {
      window.clearInterval(elapsedIntervalRef.current);
      elapsedIntervalRef.current = null;
    }
  }, []);

  const stopMeterLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    peakLevelRef.current = 0;
    if (meterBarRef.current) {
      meterBarRef.current.style.transform = "scaleX(0)";
    }
  }, []);

  const teardownAudioAnalysis = useCallback(() => {
    stopMeterLoop();
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // Ignore disconnect errors.
      }
      sourceNodeRef.current = null;
    }
    analyserRef.current = null;
    if (audioCtxRef.current) {
      const ctx = audioCtxRef.current;
      audioCtxRef.current = null;
      ctx.close().catch(() => {});
    }
  }, [stopMeterLoop]);

  const stopActiveRecorder = useCallback((discard: boolean) => {
    discardOnStopRef.current = discard;
    const rec = recorderRef.current;
    if (rec && rec.state !== "inactive") {
      try {
        rec.stop();
      } catch {
        // Ignore stop errors if stream already ended.
      }
    }
    if (discard) {
      recorderRef.current = null;
      chunksRef.current = [];
    }
  }, []);

  const revokeTakeUrl = useCallback(() => {
    if (takeUrlRef.current) {
      URL.revokeObjectURL(takeUrlRef.current);
      takeUrlRef.current = null;
    }
  }, []);

  const releaseMicResources = useCallback(() => {
    clearCountdown();
    clearElapsedTimer();
    stopActiveRecorder(true);
    teardownAudioAnalysis();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors.
        }
      });
      streamRef.current = null;
    }
  }, [
    clearCountdown,
    clearElapsedTimer,
    stopActiveRecorder,
    teardownAudioAnalysis,
  ]);

  const startMeterLoop = useCallback(
    (stream: MediaStream) => {
      teardownAudioAnalysis();
      const Ctor = getAudioContextCtor();
      if (!Ctor) return;
      try {
        const ctx = new Ctor();
        audioCtxRef.current = ctx;
        if (ctx.state === "suspended") {
          ctx.resume().catch(() => {});
        }
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.65;
        source.connect(analyser);
        sourceNodeRef.current = source;
        analyserRef.current = analyser;

        const data = new Uint8Array(analyser.fftSize);
        const tick = () => {
          if (unmountedRef.current || !analyserRef.current) return;
          analyserRef.current.getByteTimeDomainData(data);
          let sumSq = 0;
          for (let i = 0; i < data.length; i++) {
            const sample = (data[i] - 128) / 128;
            sumSq += sample * sample;
          }
          const rms = Math.sqrt(sumSq / data.length);
          // Gentle boost so normal speaking voice reads comfortably on the bar.
          const target = Math.min(1, Math.pow(rms * 3.2, 0.85));
          const prev = peakLevelRef.current;
          const smoothed = target > prev ? target : prev * 0.86;
          peakLevelRef.current = smoothed < 0.008 ? 0 : smoothed;
          if (meterBarRef.current) {
            meterBarRef.current.style.transform = `scaleX(${peakLevelRef.current.toFixed(3)})`;
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      } catch {
        // Audio meter is optional; recording still works without it.
      }
    },
    [teardownAudioAnalysis],
  );

  const enableMicrophone = async () => {
    setMicError(null);
    setVoiceError(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== "function"
    ) {
      setMicStatus("error");
      setMicError("This browser does not support local microphone recording.");
      return;
    }
    if (typeof MediaRecorder === "undefined") {
      setMicStatus("error");
      setMicError("MediaRecorder is not supported in this browser.");
      return;
    }

    setMicStatus("requesting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (unmountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      setMicStatus("ready");
      startMeterLoop(stream);
    } catch (err) {
      if (unmountedRef.current) return;
      setMicStatus("error");
      setMicError(describeMicError(err));
    }
  };

  const handleReleaseMic = () => {
    releaseMicResources();
    setMicStatus("idle");
    setMicError(null);
    setElapsedMs(0);
    setCountdownLeft(3);
    setRecState((prev) => (prev === "review" ? "review" : "idle"));
  };

  const beginMediaRecording = useCallback(() => {
    const stream = streamRef.current;
    if (!stream || unmountedRef.current) {
      setRecState("idle");
      return;
    }
    if (audioCtxRef.current && audioCtxRef.current.state === "suspended") {
      audioCtxRef.current.resume().catch(() => {});
    }

    setVoiceError(null);
    chunksRef.current = [];
    discardOnStopRef.current = false;

    const preferredMime = pickAudioMimeType();
    let recorder: MediaRecorder;
    try {
      recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);
    } catch {
      try {
        recorder = new MediaRecorder(stream);
      } catch {
        setVoiceError("Could not start audio recording on this device.");
        setRecState("idle");
        return;
      }
    }

    recorderRef.current = recorder;
    const captureFrame = Math.max(0, Math.round(timeRef.current));
    recInsertFrameRef.current = captureFrame;
    setRecInsertFrame(captureFrame);
    recStartMsRef.current = performance.now();
    setElapsedMs(0);
    setRecState("recording");

    recorder.ondataavailable = (ev: BlobEvent) => {
      if (ev.data && ev.data.size > 0) {
        chunksRef.current.push(ev.data);
      }
    };

    recorder.onerror = () => {
      if (unmountedRef.current) return;
      clearElapsedTimer();
      recorderRef.current = null;
      chunksRef.current = [];
      setRecState("idle");
      setVoiceError(
        "Recording stopped unexpectedly due to a microphone error.",
      );
      toast("Recording failed");
    };

    recorder.onstop = () => {
      clearElapsedTimer();
      recorderRef.current = null;
      const shouldDiscard = discardOnStopRef.current || unmountedRef.current;
      discardOnStopRef.current = false;
      const parts = chunksRef.current;
      chunksRef.current = [];
      if (shouldDiscard) return;

      const actualMime = recorder.mimeType || preferredMime || "audio/webm";
      const blob = new Blob(parts, { type: actualMime });
      if (blob.size === 0) {
        setRecState("idle");
        setVoiceError(
          "No audio was captured. Check your microphone and try again.",
        );
        return;
      }

      const durationMs = Math.max(
        100,
        performance.now() - recStartMsRef.current,
      );
      revokeTakeUrl();
      const url = URL.createObjectURL(blob);
      takeUrlRef.current = url;

      setTake({
        blob,
        url,
        durationMs,
        mimeType: actualMime,
        insertFrame: recInsertFrameRef.current,
      });
      setElapsedMs(durationMs);
      setRecState("review");
    };

    try {
      recorder.start();
    } catch {
      recorderRef.current = null;
      setRecState("idle");
      setVoiceError(
        "Could not start recording. Please re-enable the microphone.",
      );
      return;
    }

    clearElapsedTimer();
    elapsedIntervalRef.current = window.setInterval(() => {
      if (unmountedRef.current) return;
      setElapsedMs(performance.now() - recStartMsRef.current);
    }, 100);
  }, [clearElapsedTimer, revokeTakeUrl, toast]);

  const startRecordingFlow = useCallback(() => {
    if (micStatus !== "ready" || !streamRef.current) return;
    setVoiceError(null);
    clearCountdown();

    if (!countdownEnabled) {
      beginMediaRecording();
      return;
    }

    let left = 3;
    setCountdownLeft(left);
    setRecState("countdown");
    countdownIntervalRef.current = window.setInterval(() => {
      left -= 1;
      if (unmountedRef.current) {
        clearCountdown();
        return;
      }
      if (left <= 0) {
        clearCountdown();
        beginMediaRecording();
      } else {
        setCountdownLeft(left);
      }
    }, 1000);
  }, [beginMediaRecording, clearCountdown, countdownEnabled, micStatus]);

  const handleCancelCountdown = () => {
    clearCountdown();
    setCountdownLeft(3);
    setRecState("idle");
  };

  const handleStopRecording = () => {
    clearElapsedTimer();
    stopActiveRecorder(false);
  };

  const handleDiscardTake = () => {
    revokeTakeUrl();
    setTake(null);
    setElapsedMs(0);
    setVoiceError(null);
    setRecState("idle");
  };

  const handleRetake = () => {
    revokeTakeUrl();
    setTake(null);
    setElapsedMs(0);
    setVoiceError(null);
    if (micStatus === "ready" && streamRef.current) {
      startRecordingFlow();
    } else {
      setRecState("idle");
    }
  };

  const handleInsertTake = async () => {
    if (!take || inserting) return;
    setInserting(true);
    setVoiceError(null);
    try {
      const ext = audioExtensionForMime(take.mimeType);
      const stamp = formatVoiceTimecode(take.insertFrame).replace(/:/g, "-");
      const file = new File([take.blob], `voiceover-${stamp}.${ext}`, {
        type: take.mimeType || "audio/webm",
      });
      await voice(file, take.insertFrame);
      if (unmountedRef.current) return;
      toast(`Voiceover inserted at ${formatVoiceTimecode(take.insertFrame)}`);
      revokeTakeUrl();
      setTake(null);
      setElapsedMs(0);
      setRecState("idle");
    } catch {
      if (unmountedRef.current) return;
      const msg =
        "Could not insert the voiceover onto the timeline. Your take is still saved here.";
      setVoiceError(msg);
      toast("Failed to insert voiceover");
    } finally {
      if (!unmountedRef.current) setInserting(false);
    }
  };

  // Strict cleanup on unmount: stop mic tracks, recorder, audio context, timers, rAF, blob URL.
  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      releaseMicResources();
      revokeTakeUrl();
    };
  }, [releaseMicResources, revokeTakeUrl]);

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const next: TabId = tab === "captions" ? "voiceover" : "captions";
      setTab(next);
      if (next === "captions") tabCaptionsRef.current?.focus();
      else tabVoiceRef.current?.focus();
    }
  };

  const isLiveSession = recState === "recording" || recState === "countdown";
  const showMicDot = isLiveSession || micStatus === "ready";
  const hasWarnings =
    warnings.overlapPairs > 0 || warnings.outOfRangeIds.size > 0;

  return (
    <div className="sub-root">
      <div
        className="sub-tabs"
        role="tablist"
        aria-label="Captions and voiceover"
        onKeyDown={handleTabKeyDown}
      >
        <button
          ref={tabCaptionsRef}
          id="sub-tab-captions"
          type="button"
          role="tab"
          aria-selected={tab === "captions"}
          aria-controls="sub-panel-captions"
          tabIndex={tab === "captions" ? 0 : -1}
          className={`sub-tab${tab === "captions" ? " is-active" : ""}`}
          onClick={() => setTab("captions")}
        >
          <Captions size={13} aria-hidden="true" />
          <span className="sub-tab-label">Captions ({cues.length})</span>
        </button>

        <button
          ref={tabVoiceRef}
          id="sub-tab-voiceover"
          type="button"
          role="tab"
          aria-selected={tab === "voiceover"}
          aria-controls="sub-panel-voiceover"
          tabIndex={tab === "voiceover" ? 0 : -1}
          className={`sub-tab${tab === "voiceover" ? " is-active" : ""}`}
          onClick={() => setTab("voiceover")}
        >
          <Mic size={13} aria-hidden="true" />
          <span className="sub-tab-label">Voiceover</span>
          {showMicDot && (
            <span
              className={`sub-tab-dot${isLiveSession ? " is-live" : ""}`}
              aria-hidden="true"
            />
          )}
          {isLiveSession && (
            <span className="sub-sr-only">Recording active</span>
          )}
        </button>
      </div>

      {/* Captions Tab */}
      <div
        id="sub-panel-captions"
        role="tabpanel"
        aria-labelledby="sub-tab-captions"
        className="sub-tabpanel"
        hidden={tab !== "captions"}
      >
        <div className="sub-actions">
          <div className="sub-io-row">
            <input
              ref={fileInputRef}
              type="file"
              accept=".srt,.vtt,text/vtt,application/x-subrip"
              className="sub-file-input"
              aria-label="Import SRT or VTT subtitle file"
              onChange={handleImportFile}
            />
            <button
              type="button"
              className="sub-btn"
              onClick={handleImportClick}
              aria-label="Import SRT or VTT file"
            >
              <Upload size={12} aria-hidden="true" />
              Import
            </button>
            <button
              type="button"
              className="sub-btn"
              onClick={() => handleExport("srt")}
              disabled={cues.length === 0}
              aria-label="Download captions as SRT"
              title="Download SRT"
            >
              <Download size={12} aria-hidden="true" />
              SRT
            </button>
            <button
              type="button"
              className="sub-btn"
              onClick={() => handleExport("vtt")}
              disabled={cues.length === 0}
              aria-label="Download captions as VTT"
              title="Download VTT"
            >
              <Download size={12} aria-hidden="true" />
              VTT
            </button>
          </div>

          <button
            type="button"
            className="sub-btn is-accent is-wide"
            onClick={handleAddCue}
            aria-label={`Add caption cue at ${formatTimecode(time)}`}
          >
            <Plus size={13} aria-hidden="true" />
            Add cue at {formatTimecode(time)}
          </button>
        </div>

        {importError && (
          <div className="sub-banner is-error" role="status" aria-live="polite">
            <div className="sub-banner-copy">
              <AlertTriangle size={13} aria-hidden="true" />
              <span>{importError}</span>
            </div>
            <button
              type="button"
              className="sub-icon-btn"
              aria-label="Dismiss import error"
              onClick={() => setImportError(null)}
            >
              <X size={12} aria-hidden="true" />
            </button>
          </div>
        )}

        {hasWarnings && (
          <div className="sub-banner" role="status" aria-live="polite">
            <div className="sub-banner-copy">
              <AlertTriangle size={13} aria-hidden="true" />
              <span>
                {warnings.overlapPairs > 0 &&
                  `${warnings.overlapPairs} ${warnings.overlapPairs === 1 ? "overlap" : "overlaps"}`}
                {warnings.overlapPairs > 0 &&
                  warnings.outOfRangeIds.size > 0 &&
                  " · "}
                {warnings.outOfRangeIds.size > 0 &&
                  `${warnings.outOfRangeIds.size} past end`}
              </span>
            </div>
            {warnings.overlapPairs > 0 && (
              <button
                type="button"
                className="sub-btn is-warn sub-banner-btn"
                onClick={handleFixOverlaps}
              >
                Fix overlaps
              </button>
            )}
          </div>
        )}

        {cues.length === 0 ? (
          <div className="sub-empty">
            <div className="sub-empty-icon" aria-hidden="true">
              <Captions size={16} />
            </div>
            <div className="sub-empty-title">No captions yet</div>
            <p className="sub-empty-desc">
              Import an SRT or VTT file, or add a cue at the current playhead.
            </p>
          </div>
        ) : (
          <div className="sub-list" role="list" aria-label="Caption cues">
            {cues.map((cue, index) => {
              const cueEnd = cue.start + cue.length;
              const isActive = time >= cue.start && time < cueEnd;
              const isOverlap = warnings.overlapIds.has(cue.id);
              const isOutOfRange = warnings.outOfRangeIds.has(cue.id);
              const startKey = `${cue.id}:start`;
              const endKey = `${cue.id}:end`;
              const textValue = textDrafts[cue.id] ?? cue.text;
              const startValue =
                timeDrafts[startKey] ?? formatTimecode(cue.start);
              const endValue = timeDrafts[endKey] ?? formatTimecode(cueEnd);
              const splitTooltip =
                time > cue.start && time < cueEnd
                  ? `Split at playhead (${formatTimecode(time)})`
                  : "Split cue at midpoint";

              return (
                <div
                  key={cue.id}
                  role="listitem"
                  className={`sub-cue${isActive ? " is-active" : ""}${isOverlap || isOutOfRange ? " has-warn" : ""}`}
                >
                  <div className="sub-cue-head">
                    <div className="sub-cue-meta">
                      <span className="sub-cue-num">#{index + 1}</span>
                      {isOverlap && <span className="sub-badge">Overlap</span>}
                      {isOutOfRange && (
                        <span className="sub-badge">Past end</span>
                      )}
                    </div>
                    <div className="sub-cue-tools">
                      <button
                        type="button"
                        className="sub-icon-btn"
                        aria-label={`Jump to cue ${index + 1}`}
                        title={`Jump to ${formatTimecode(cue.start)}`}
                        onClick={() => seek(cue.start)}
                      >
                        <Play size={12} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="sub-icon-btn"
                        aria-label={`Split cue ${index + 1}`}
                        title={
                          cue.length < 2
                            ? "Cue is too short to split"
                            : splitTooltip
                        }
                        disabled={cue.length < 2}
                        onClick={() => handleSplitCue(cue)}
                      >
                        <Scissors size={12} aria-hidden="true" />
                      </button>
                      {index < cues.length - 1 && (
                        <button
                          type="button"
                          className="sub-icon-btn"
                          aria-label={`Merge cue ${index + 1} with next`}
                          title="Merge with next cue"
                          onClick={() => handleMergeNext(index)}
                        >
                          <Merge size={12} aria-hidden="true" />
                        </button>
                      )}
                      <button
                        type="button"
                        className="sub-icon-btn is-delete"
                        aria-label={`Delete cue ${index + 1}`}
                        title="Delete cue"
                        onClick={() => handleDeleteCue(cue)}
                      >
                        <Trash2 size={12} aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="sub-time-grid">
                    <label className="sub-time-field">
                      <span className="sub-time-label">Start</span>
                      <input
                        type="text"
                        className="sub-time-input"
                        value={startValue}
                        aria-label={`Cue ${index + 1} start time`}
                        spellCheck={false}
                        onChange={(e) =>
                          setTimeDrafts((prev) => ({
                            ...prev,
                            [startKey]: e.target.value,
                          }))
                        }
                        onBlur={(e) => {
                          if (skipNextBlurCommitRef.current.has(startKey)) {
                            skipNextBlurCommitRef.current.delete(startKey);
                            return;
                          }
                          if (startKey in timeDrafts) {
                            commitTimeField(cue, "start", e.target.value);
                          }
                        }}
                        onKeyDown={(e) => handleTimeKeyDown(e, cue, "start")}
                      />
                    </label>

                    <label className="sub-time-field">
                      <span className="sub-time-label">End</span>
                      <input
                        type="text"
                        className="sub-time-input"
                        value={endValue}
                        aria-label={`Cue ${index + 1} end time`}
                        spellCheck={false}
                        onChange={(e) =>
                          setTimeDrafts((prev) => ({
                            ...prev,
                            [endKey]: e.target.value,
                          }))
                        }
                        onBlur={(e) => {
                          if (skipNextBlurCommitRef.current.has(endKey)) {
                            skipNextBlurCommitRef.current.delete(endKey);
                            return;
                          }
                          if (endKey in timeDrafts) {
                            commitTimeField(cue, "end", e.target.value);
                          }
                        }}
                        onKeyDown={(e) => handleTimeKeyDown(e, cue, "end")}
                      />
                    </label>

                    <span className="sub-dur-pill" title="Cue duration">
                      {formatDuration(cue.length)}
                    </span>
                  </div>

                  <textarea
                    ref={(el) => {
                      if (el) textareaRefs.current.set(cue.id, el);
                      else textareaRefs.current.delete(cue.id);
                    }}
                    className="sub-textarea"
                    rows={2}
                    value={textValue}
                    placeholder="Type caption text…"
                    aria-label={`Cue ${index + 1} text`}
                    onChange={(e) => {
                      const val = e.target.value;
                      pendingTextRef.current.set(cue.id, val);
                      setTextDrafts((prev) => ({ ...prev, [cue.id]: val }));
                    }}
                    onBlur={(e) => commitTextForCue(cue, e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                        e.preventDefault();
                        commitTextForCue(cue, e.currentTarget.value);
                        e.currentTarget.blur();
                      }
                    }}
                  />
                </div>
              );
            })}
            <p className="sub-cue-hint">Edits save on blur or Ctrl/Cmd+Enter</p>
          </div>
        )}
      </div>

      {/* Voiceover Tab */}
      <div
        id="sub-panel-voiceover"
        role="tabpanel"
        aria-labelledby="sub-tab-voiceover"
        className="sub-tabpanel"
        hidden={tab !== "voiceover"}
      >
        <div className="sub-vo-card">
          <div className="sub-vo-head">
            <div className="sub-vo-title-wrap">
              <div className="sub-vo-title">Voiceover recorder</div>
              <p className="sub-vo-sub">
                Records directly in your browser. Audio stays on this device.
              </p>
            </div>
            <span className="sub-vo-privacy">Local</span>
          </div>

          {micError && (
            <div
              className="sub-banner is-error"
              role="alert"
              aria-live="polite"
            >
              <div className="sub-banner-copy">
                <AlertTriangle size={13} aria-hidden="true" />
                <span>{micError}</span>
              </div>
            </div>
          )}

          {voiceError && (
            <div
              className="sub-banner is-error"
              role="alert"
              aria-live="polite"
            >
              <div className="sub-banner-copy">
                <AlertTriangle size={13} aria-hidden="true" />
                <span>{voiceError}</span>
              </div>
              <button
                type="button"
                className="sub-icon-btn"
                aria-label="Dismiss voiceover error"
                onClick={() => setVoiceError(null)}
              >
                <X size={12} aria-hidden="true" />
              </button>
            </div>
          )}

          {micStatus !== "ready" && recState !== "review" && (
            <button
              type="button"
              className="sub-btn is-primary is-wide"
              disabled={micStatus === "requesting"}
              onClick={enableMicrophone}
            >
              {micStatus === "requesting" ? (
                <>
                  <Loader2 size={13} className="sub-spin" aria-hidden="true" />
                  Requesting access…
                </>
              ) : (
                <>
                  <Mic size={13} aria-hidden="true" />
                  Enable microphone
                </>
              )}
            </button>
          )}

          {micStatus === "ready" && (
            <div className="sub-meter-wrap">
              <div className="sub-meter-row">
                <span>Input level</span>
                <span className="sub-mono">
                  {recState === "recording" ? "Live" : "Mic ready"}
                </span>
              </div>
              <div
                className="sub-meter-track"
                role="meter"
                aria-label="Microphone input level"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={recState === "recording" ? 50 : 0}
                aria-valuetext={
                  recState === "recording"
                    ? "Recording audio"
                    : "Microphone ready"
                }
              >
                <div ref={meterBarRef} className="sub-meter-fill" />
              </div>
            </div>
          )}

          {micStatus === "ready" && recState === "idle" && (
            <>
              <div className="sub-vo-row">
                <span>Playhead start</span>
                <span className="sub-mono">{formatVoiceTimecode(time)}</span>
              </div>

              <div className="sub-vo-row">
                <span>Countdown</span>
                <div
                  className="sub-seg"
                  role="group"
                  aria-label="Recording countdown"
                >
                  <button
                    type="button"
                    className={`sub-seg-btn${countdownEnabled ? " is-active" : ""}`}
                    aria-pressed={countdownEnabled}
                    onClick={() => setCountdownEnabled(true)}
                  >
                    3s
                  </button>
                  <button
                    type="button"
                    className={`sub-seg-btn${!countdownEnabled ? " is-active" : ""}`}
                    aria-pressed={!countdownEnabled}
                    onClick={() => setCountdownEnabled(false)}
                  >
                    Off
                  </button>
                </div>
              </div>

              <button
                type="button"
                className="sub-btn is-danger is-wide"
                onClick={startRecordingFlow}
              >
                <Mic size={13} aria-hidden="true" />
                Record
              </button>

              <button
                type="button"
                className="sub-btn is-wide"
                onClick={handleReleaseMic}
              >
                <MicOff size={12} aria-hidden="true" />
                Release mic
              </button>
            </>
          )}

          {recState === "countdown" && (
            <>
              <div
                className="sub-countdown-box"
                role="status"
                aria-live="polite"
              >
                <div className="sub-countdown-num">{countdownLeft}</div>
                <div className="sub-countdown-label">
                  Recording starts at {formatVoiceTimecode(time)}
                </div>
              </div>
              <button
                type="button"
                className="sub-btn is-wide"
                onClick={handleCancelCountdown}
              >
                <X size={13} aria-hidden="true" />
                Cancel countdown
              </button>
            </>
          )}

          {recState === "recording" && (
            <>
              <div className="sub-rec-status" role="status" aria-live="polite">
                <div className="sub-rec-left">
                  <span className="sub-rec-dot" aria-hidden="true" />
                  <span>Recording</span>
                </div>
                <span className="sub-rec-timer">
                  {formatElapsedMs(elapsedMs)}
                </span>
              </div>
              <div className="sub-vo-row">
                <span>Insert point</span>
                <span className="sub-mono">
                  {formatVoiceTimecode(recInsertFrame)}
                </span>
              </div>
              <button
                type="button"
                className="sub-btn is-danger is-wide"
                onClick={handleStopRecording}
              >
                <Square size={12} fill="currentColor" aria-hidden="true" />
                Stop recording
              </button>
            </>
          )}

          {recState === "review" && take && (
            <>
              <div className="sub-vo-meta">
                <span>Recorded take</span>
                <span className="sub-mono">
                  {formatElapsedMs(take.durationMs)}
                </span>
              </div>

              <audio
                controls
                src={take.url}
                className="sub-vo-audio"
                aria-label="Preview recorded voiceover"
              />

              <div className="sub-insert-box">
                <div className="sub-insert-top">
                  <span>Insert at</span>
                  <span className="sub-mono">
                    {formatVoiceTimecode(take.insertFrame)}
                  </span>
                </div>
                <div className="sub-insert-actions">
                  <button
                    type="button"
                    className="sub-mini-btn"
                    onClick={() => seek(take.insertFrame)}
                  >
                    <Play size={11} aria-hidden="true" />
                    Jump
                  </button>
                  <button
                    type="button"
                    className="sub-mini-btn"
                    onClick={() =>
                      setTake((prev) =>
                        prev
                          ? {
                              ...prev,
                              insertFrame: Math.max(0, Math.round(time)),
                            }
                          : prev,
                      )
                    }
                  >
                    <MapPin size={11} aria-hidden="true" />
                    Use playhead
                  </button>
                </div>
              </div>

              <button
                type="button"
                className="sub-btn is-primary is-wide"
                disabled={inserting}
                onClick={handleInsertTake}
              >
                {inserting ? (
                  <>
                    <Loader2
                      size={13}
                      className="sub-spin"
                      aria-hidden="true"
                    />
                    Inserting…
                  </>
                ) : (
                  <>
                    <Check size={13} aria-hidden="true" />
                    Insert on timeline
                  </>
                )}
              </button>

              <div className="sub-vo-btn-row">
                <button
                  type="button"
                  className="sub-btn"
                  disabled={inserting || micStatus !== "ready"}
                  title={
                    micStatus !== "ready"
                      ? "Re-enable microphone first"
                      : undefined
                  }
                  onClick={handleRetake}
                >
                  <RotateCcw size={12} aria-hidden="true" />
                  Retake
                </button>
                <button
                  type="button"
                  className="sub-btn is-danger-outline"
                  disabled={inserting}
                  onClick={handleDiscardTake}
                >
                  <Trash2 size={12} aria-hidden="true" />
                  Discard
                </button>
              </div>

              {micStatus === "ready" && (
                <button
                  type="button"
                  className="sub-btn is-wide"
                  disabled={inserting}
                  onClick={handleReleaseMic}
                >
                  <MicOff size={12} aria-hidden="true" />
                  Release mic
                </button>
              )}
              {micStatus !== "ready" && (
                <button
                  type="button"
                  className="sub-btn is-wide"
                  disabled={inserting || micStatus === "requesting"}
                  onClick={enableMicrophone}
                >
                  <Mic size={12} aria-hidden="true" />
                  Re-enable mic to retake
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

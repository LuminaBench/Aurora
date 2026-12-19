import { MotionScenes } from "./motion-scenes";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Library,
  Plus,
  Captions,
  Clapperboard,
  SlidersHorizontal,
  Upload,
  Type,
  Music,
  Copy,
  Trash2,
  Magnet,
  Undo2,
  Redo2,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Scissors,
  Download,
  StepBack,
  StepForward,
  Play,
  Pause,
  Flag,
  Save,
  Film,
  PanelLeftClose,
  X,
  RectangleHorizontal,
  RectangleVertical,
  Square,
  LoaderCircle,
} from "lucide-react";
import { Editor, saveBlob, type Page } from "./editor";
import { uid } from "./project";
import { Icon } from "./controls";
import { Timeline } from "./timeline";
import { Subtitles } from "./subtitles";
import { ClipControls } from "./clip-controls";
import { type Clip, type Movie, FPS } from "./movie-types";
import {
  assemble,
  isActive,
  clamp,
  clock,
  createClip,
  duration,
  endOfMain,
  freeLane,
  fromAsset,
  limit,
  newMovie,
  pose,
  splitClip,
} from "./sequence";
import { MAX_TEXT, MediaStore, audible } from "./movie-media";
import { encode, sizeFor, supported, type Format } from "./movie-render";
import { usePlayback } from "./playback";
import { renderPage } from "./render";
import "./movie.css";

const LibraryDialog = lazy(() =>
  import("./projects").then((m) => ({ default: m.Projects })),
);
const tabs = {
  Media: Clapperboard,
  Clip: SlidersHorizontal,
  Captions,
  Export: Download,
};
type Tab = keyof typeof tabs;
const scene = (p: Page, i: number) =>
  createClip({ page: p.id, name: p.name || "Page " + (i + 1), kind: "page" });
function init(ed: Editor) {
  const m = newMovie(ed.w, ed.h);
  if (
    ed.page.json.objects.length ||
    (ed.page.json.background && ed.page.json.background !== "#ffffff")
  )
    m.clips = [scene(ed.page, ed.index)];
  return m;
}
function outputs(m: Movie) {
  return [
    [1920, 1080],
    [1080, 1920],
    [1080, 1080],
  ].map(([width, height]) => ({ ...m, width, height }));
}
function ExportPanel({
  m,
  run,
}: {
  m: Movie;
  run: (format: Format, edge: number, all: boolean) => void;
}) {
  const [format, F] = useState<Format>("MP4"),
    [edge, E] = useState(1920);
  const [ok, O] = useState<boolean>(),
    [all, A] = useState(false);
  const { width, height } = sizeFor(m, edge);
  const sound = audible(m).length > 0;
  useEffect(() => {
    let live = true;
    O(undefined);
    Promise.all(
      (all ? outputs(m) : [m]).map((v) => supported(format, v, edge)),
    ).then(
      (v) => {
        if (live) O(v.every(Boolean));
      },
      () => {
        if (live) O(false);
      },
    );
    return () => {
      live = false;
    };
  }, [format, edge, m, all]);
  return (
    <div className="mvStack">
      <strong>Download video</strong>
      <label>Format</label>
      <div className="mvGroup">
        {(["MP4", "WebM"] as const).map((v) => (
          <button
            key={v}
            aria-pressed={v === format}
            className={v === format ? "chosen" : ""}
            onClick={() => F(v)}
          >
            {v}
          </button>
        ))}
      </div>
      <label>Resolution</label>
      <div className="mvGroup">
        {[960, 1280, 1920].map((v, i) => (
          <button
            key={v}
            className={edge === v ? "chosen" : ""}
            onClick={() => E(v)}
          >
            {["540p", "720p", "1080p"][i]}
          </button>
        ))}
      </div>
      <div className="mvFacts">
        <strong>
          {all ? "16:9 · 9:16 · 1:1" : width + " × " + height + " px"}
        </strong>
        <span>
          {clock(duration(m))} · {FPS} fps
        </span>
        <span>
          {format === "MP4" ? "H.264" : "VP8"} ·{" "}
          {sound ? (format === "MP4" ? "AAC" : "Opus") : "No sound"}
        </span>
      </div>
      <label className="row">
        <input
          type="checkbox"
          checked={all}
          onChange={(e) => A(e.target.checked)}
        />
        Export three sizes as a ZIP
      </label>
      <button
        className="primary wide"
        disabled={!ok || !duration(m)}
        onClick={() => run(format, edge, all)}
      >
        <Download size={16} />
        Download {all ? "video ZIP" : format}
      </button>
      <p>
        {ok === false
          ? "This browser cannot encode that combination. Try another format or resolution."
          : "Video is rendered on this device. Save your project separately to keep it editable."}
      </p>
    </div>
  );
}
export default function VideoEditor({
  ed,
  files,
  close,
}: {
  ed: Editor;
  files: File[];
  close: () => void;
}) {
  const [initial] = useState(() => init(ed)),
    [store] = useState(() => new MediaStore());
  const m = (ed.suite.movie as Movie | undefined) ?? initial;
  const length = duration(m);
  const [draft, D] = useState<Clip>();
  const [voice, V] = useState(false),
    [library, showLibrary] = useState(false);
  const painted = useMemo(
    () =>
      draft
        ? { ...m, clips: m.clips.map((c) => (c.id === draft.id ? draft : c)) }
        : m,
    [draft, m],
  );
  const { time, canvas, playing, play, seek, pause, size } = usePlayback(
    painted,
    ed.pages,
    store,
    ed.toast,
  );
  const drag = useRef<{ x: number; y: number; clip: Clip; change?: Clip }>(
    null,
  );
  const [selected, S] = useState(m.clips[0]?.id ?? ""),
    [tab, T] = useState<Tab>("Media"),
    [panel, B] = useState(true);
  const [snap, N] = useState(true),
    [height, H] = useState(240),
    [busy, U] = useState(""),
    [progress, G] = useState(0),
    [pageThumbs, A] = useState<Record<string, string>>({});
  const active = m.clips.find((c) => c.id === selected);
  const ref = useRef<HTMLInputElement>(null),
    target = useRef(""),
    started = useRef(false),
    abort = useRef<AbortController | null>(null);
  const historyStart = useRef(ed.undoStack.at(-1));
  const canUndo =
    ed.undoStack.length > 0 && ed.undoStack.at(-1) !== historyStart.current;
  const undoable = useRef(0);
  const [mobile, J] = useState(innerWidth <= 730);
  const captions = useMemo(
    () =>
      m.clips
        .filter((c) => c.kind === "caption")
        .sort((a, b) => a.start - b.start),
    [m.clips],
  );
  function open(t: Tab) {
    V(false);
    T(t);
    B(true);
    if (t === "Export") pause();
  }
  function saveMovie(next: Movie, key = "", page?: Page) {
    const result = assemble(next);
    if (
      duration(result) > limit ||
      result.clips.length > 600 ||
      result.assets.length > 200
    ) {
      ed.toast("Keep the movie within five minutes, 600 clips and 200 files.");
      return false;
    }
    if (result.assets.reduce((n, a) => n + a.src.length, 0) > MAX_TEXT) {
      ed.toast("This project can hold up to 96 MB of media.");
      return false;
    }
    if (
      result.clips.some(
        (c) =>
          Math.abs(c.lane) > 600 ||
          c.keys.length > 1000 ||
          (c.levels?.length ?? 0) > 1000 ||
          (c.text && c.text.length > 8192),
      ) ||
      result.markers.length > 1800
    ) {
      ed.toast("This project has too many elements in a track.");
      return false;
    }
    pause();
    undoable.current = 0;
    if (page) {
      const before = ed.state;
      ed.pages = [...ed.pages, page];
      ed.suite = { ...ed.suite, movie: result };
      ed.history(before);
    } else ed.patch({ movie: result }, key ? "movie:" + key : "");
    return true;
  }
  function commit(clips: Clip[], key = "") {
    return saveMovie({ ...m, clips }, key);
  }
  function edit(id: string, change: Partial<Clip>, key = "") {
    commit(
      m.clips.map((c) =>
        c.id === id && (!c.locked || change.locked === false)
          ? { ...c, ...change }
          : c,
      ),
      key ? id + key : "",
    );
  }
  function reorder(id: string, beforeId: string) {
    const c = m.clips.find((c) => c.id === id);
    if (!c || c.locked || id === beforeId) return;
    const list = m.clips.filter((v) => v.id !== id);
    const i = list.findIndex((v) => v.id === beforeId);
    list.splice(i < 0 ? list.length : i, 0, c);
    commit(list);
  }
  function select(id: string) {
    S(id);
    if (id) {
      T("Clip");
      B(!mobile);
    }
  }
  function focus(c: Clip, frame = c.start) {
    S(c.id);
    requestAnimationFrame(() => seek(frame));
    if (mobile) B(false);
  }
  function append(clip: Clip, adjust = false) {
    if (commit([...m.clips, clip])) {
      focus(clip, clip.lane ? clip.start : endOfMain(m));
      if (adjust) open("Clip");
    }
  }
  function addScene(p: Page, c: Clip) {
    if (ed.pages.length >= 500)
      return ed.toast("The project already has 500 pages.");
    const start = endOfMain(m);
    const next = { ...m, clips: [...m.clips, c] };
    if (!m.clips.length) {
      next.width = p.w;
      next.height = p.h;
    }
    if (saveMovie(next, "", p)) focus(c, start);
  }
  function moveClip(e: React.PointerEvent<HTMLCanvasElement>) {
    const state = drag.current;
    if (
      !state ||
      (!state.change &&
        Math.hypot(e.clientX - state.x, e.clientY - state.y) < 3)
    )
      return;
    const rect = e.currentTarget.getBoundingClientRect(),
      c = state.clip;
    const n = clamp(time - c.start, 0, c.length - 1),
      p = pose(c, n, false);
    const coordinate = (value: number, px: number) =>
      snap !== e.shiftKey && Math.abs(value * px) < 6 ? 0 : clamp(value, -1, 1);
    p.x = coordinate(p.x + (e.clientX - state.x) / rect.width, rect.width);
    p.y = coordinate(p.y + (e.clientY - state.y) / rect.height, rect.height);
    const change = c.keys.length
      ? {
          ...c,
          keys: [
            ...c.keys.filter((k) => k.frame !== n),
            { ...p, frame: n },
          ].sort((a, b) => a.frame - b.frame),
        }
      : { ...c, ...p };
    state.change = change;
    D(change);
  }
  function title() {
    append(
      createClip({
        kind: "title",
        name: "Your title",
        text: "Your title",
        y: m.clips.some((c) => c.kind !== "audio") ? 0.28 : 0,
        lane: freeLane(m.clips),
        start: time,
        length: Math.min(90, Math.max(1, (length || 90) - time)),
        size: 10,
        motion: "Rise",
      }),
      true,
    );
  }
  function remove() {
    if (!active || active.locked) return;
    const rest = m.clips.filter((c) => c !== active);
    if (commit(rest)) S(rest[0]?.id ?? "");
  }
  function duplicate() {
    if (!active || active.locked) return;
    const copy = { ...active, id: uid(), start: active.start + active.length };
    if (commit(m.clips.flatMap((c) => (c === active ? [c, copy] : [c]))))
      focus(copy);
  }
  const canSplit =
    active &&
    !active.locked &&
    time > active.start &&
    time < active.start + active.length;
  function split() {
    if (!active || !canSplit) return;
    const pair = splitClip(active, time);
    if (commit(m.clips.flatMap((c) => (c === active ? pair : [c]))))
      S(pair[1].id);
  }
  function undo(redo = false) {
    if (busy || ed.busy || (redo ? !undoable.current : !canUndo)) return;
    pause();
    undoable.current += redo ? -1 : 1;
    ed.run(() => ed.undo(redo));
  }
  function marker() {
    saveMovie({
      ...m,
      markers: m.markers.includes(time)
        ? m.markers.filter((t) => t !== time)
        : [...m.markers, time].sort((a, b) => a - b),
    });
  }
  function detach() {
    if (!active) return;
    const audio = {
      ...active,
      id: uid(),
      kind: "audio" as const,
      name: active.name + " audio",
      lane: freeLane(m.clips, true),
      transition: undefined,
      overlap: 0,
    };
    if (
      commit([
        ...m.clips.map((c) => (c === active ? { ...c, silent: true } : c)),
        audio,
      ])
    )
      select(audio.id);
  }
  function changeMedia(id = "") {
    target.current = id;
    if (ref.current) ref.current.multiple = !id;
    ref.current?.click();
  }
  async function ingest(list: File[], at = time, replace = "", voice = false) {
    pause();
    U("Reading media…");
    let next = m;
    let first: Clip | undefined;
    try {
      const total = next.assets.reduce((n, a) => n + a.src.length, 0);
      if (
        total + list.reduce((n, f) => n + Math.ceil((f.size * 4) / 3), 0) >
        MAX_TEXT
      )
        throw Error("Choose up to 96 MB of media per project.");
      for (const file of list) {
        if (file.size > 0 && next.assets.length >= 200)
          throw Error("Remove unused media before adding more files.");
        const asset = await store.add(file);
        next = { ...next, assets: [...next.assets, asset] };
        const c = next.clips.find((v) => v.id === replace);
        if (c) {
          if ((c.kind === "audio") !== (asset.kind === "audio"))
            throw Error("Choose the same media type to replace this clip.");
          first = {
            ...c,
            kind: asset.kind,
            asset: asset.id,
            name: asset.name,
            offset: 0,
            silent: false,
            frozen: false,
          };
          next = {
            ...next,
            clips: next.clips.map((v) => (v === c ? first! : v)),
          };
        } else {
          const clip = fromAsset(next, asset, at);
          first ??= clip;
          next = { ...next, clips: [...next.clips, clip] };
        }
      }
      if (!saveMovie(next)) {
        store.retain(m.assets);
        if (voice) throw Error("Recording exceeds the timeline limit.");
        return;
      }
      if (first) focus(first);
    } catch (error) {
      store.retain(m.assets);
      if (voice) throw error;
      ed.toast(
        error instanceof Error ? error.message : "Could not open that media.",
      );
    } finally {
      U("");
    }
  }
  async function download(format: Format, edge: number, all: boolean) {
    pause();
    U("Rendering " + format);
    G(0);
    const control = (abort.current = new AbortController());
    try {
      if (!all) {
        const blob = await encode(
          m,
          ed.pages,
          store,
          edge,
          format,
          control.signal,
          G,
        );
        saveBlob(blob, ed.title + "." + format.toLowerCase());
      } else {
        const { Zip, ZipPassThrough } = await import("fflate");
        const chunks: Blob[] = [];
        const zip = new Zip((error, bytes) => {
          if (error) throw error;
          chunks.push(new Blob([new Uint8Array(bytes)]));
        });
        try {
          for (const [i, variant] of outputs(m).entries()) {
            U("Rendering " + (i + 1) + " of 3");
            const blob = await encode(
              variant,
              ed.pages,
              store,
              edge,
              format,
              control.signal,
              (amount) => G((i + amount) / 3),
            );
            const { width, height } = sizeFor(variant, edge);
            const entry = new ZipPassThrough(
              width + "x" + height + "." + format.toLowerCase(),
            );
            zip.add(entry);
            entry.push(new Uint8Array(await blob.arrayBuffer()), true);
          }
          zip.end();
          control.signal.throwIfAborted();
          saveBlob(
            new Blob(chunks, { type: "application/zip" }),
            ed.title + " - video.zip",
          );
        } catch (e) {
          zip.terminate();
          throw e;
        }
      }
      ed.toast("Video downloaded");
    } catch (e) {
      ed.toast(control.signal.aborted ? "Export cancelled" : String(e));
    } finally {
      abort.current = null;
      U("");
    }
  }
  function design() {
    pause();
    const linked =
      active?.page ??
      m.clips.find((c) => c.page && !c.lane && isActive(c, time))?.page;
    const index = ed.pages.findIndex((p) => p.id === linked);
    if (index >= 0 && ed.index !== index)
      ed.run(async () => {
        await ed.changePage("goto", index);
        close();
      });
    else close();
  }
  function save() {
    if (!ed.suite.movie) ed.patch({ movie: m });
    ed.save();
  }
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (files.length) void ingest(files, 0);
  }, []);
  useEffect(() => {
    let live = true;
    const thumbs: Record<string, string> = {};
    void (async () => {
      for (const p of ed.pages) {
        if (!live) return;
        try {
          thumbs[p.id] = p.thumb ?? (await renderPage(p, 160));
        } catch {
          continue;
        }
        if (
          live &&
          (Object.keys(thumbs).length % 10 === 0 || p === ed.pages.at(-1))
        )
          A({ ...thumbs });
      }
    })();
    return () => {
      live = false;
    };
  }, [ed.pages]);
  useEffect(() => {
    const size = () => J(innerWidth <= 730);
    window.addEventListener("resize", size);
    return () => window.removeEventListener("resize", size);
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (library) return;
      if (e.defaultPrevented) return;
      if (busy) {
        if (e.key === "Escape") abort.current?.abort();
        e.preventDefault();
        return;
      }
      if (
        e.target instanceof HTMLElement &&
        e.target.closest("input,select,textarea,[contenteditable=true]")
      )
        return;
      const cmd = e.metaKey || e.ctrlKey,
        k = e.key.toLowerCase();
      if (cmd && k === "z") undo(e.shiftKey);
      else if (cmd && k === "s") save();
      else if (cmd && k === "d") duplicate();
      else if (cmd || e.altKey) return;
      else if (
        k === " " &&
        e.target instanceof HTMLButtonElement &&
        e.target.matches(":focus-visible")
      )
        return;
      else if (k === " ") void play();
      else if (k === "s") split();
      else if (k === "m") marker();
      else if (k === "arrowleft" || k === "arrowright")
        seek(time + (k === "arrowleft" ? -1 : 1) * (e.shiftKey ? 30 : 1));
      else if (k === "delete" || k === "backspace") remove();
      else if (k === "escape") {
        pause();
        B(false);
      } else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  return (
    <div
      className="movie"
      onDrop={(e) => {
        e.stopPropagation();
        e.preventDefault();
        if (!busy && !library && e.dataTransfer.files.length)
          void ingest([...e.dataTransfer.files]);
      }}
    >
      <div className="mvTop" inert={!!busy}>
        <button
          className="mvBack"
          disabled={!!busy}
          onClick={design}
          aria-label="Back to design"
        >
          <ArrowLeft size={17} />
          <span>Design</span>
        </button>
        <i />
        <Icon
          title="Undo video edit"
          icon={Undo2}
          disabled={!canUndo || !!busy}
          onClick={() => undo()}
        />
        <Icon
          title="Redo video edit"
          icon={Redo2}
          disabled={!undoable.current || !!busy}
          onClick={() => undo(true)}
        />
        <input
          aria-label="Video name"
          value={ed.title}
          maxLength={80}
          onChange={(e) => {
            ed.title = e.target.value;
            ed.mark();
          }}
          onBlur={() => {
            ed.title = ed.title.trim() || "Untitled video";
            ed.tick();
          }}
        />
        <div className="grow" />
        <Icon
          icon={Library}
          title="My projects"
          onClick={() => {
            pause();
            if (!ed.suite.movie) ed.patch({ movie: m });
            showLibrary(true);
          }}
        />
        <button
          onClick={save}
          aria-label="Save video project"
          className="outline"
        >
          <Save size={16} />
          <span>Save project</span>
        </button>
        <button
          className="primary"
          onClick={() => open("Export")}
          aria-label="Export video"
        >
          <Download size={17} />
          Export
        </button>
      </div>
      <div className="mvBody" inert={!!busy}>
        <div className="mvRail">
          {(Object.keys(tabs) as Tab[]).map((t) => {
            const Symbol = tabs[t];
            return (
              <button
                key={t}
                aria-label={t}
                aria-pressed={panel && tab === t}
                onClick={() => (panel && tab === t ? B(false) : open(t))}
              >
                <Symbol size={20} />
                {t}
              </button>
            );
          })}
        </div>
        <input
          hidden
          type="file"
          multiple
          accept="video/*,audio/*,image/jpeg,image/png,image/webp,image/avif"
          ref={ref}
          aria-label="Video media files"
          onChange={(e) => {
            if (e.target.files?.length)
              void ingest([...e.target.files], time, target.current);
            e.target.value = "";
          }}
        />
        {panel && (
          <div className="mvPanel" key={tab}>
            <div className="mvHeading">
              <h2>{tab}</h2>
              <Icon
                icon={mobile ? X : PanelLeftClose}
                title="Close video panel"
                onClick={() => B(false)}
              />
            </div>
            {tab === "Media" && (
              <div className="mvStack">
                <button className="primary wide" onClick={() => changeMedia()}>
                  <Upload size={16} />
                  Import media
                </button>
                <div className="mvPair">
                  <button className="outline" onClick={title}>
                    <Type size={16} />
                    Add title
                  </button>
                  <button
                    className="outline"
                    onClick={() => {
                      open("Captions");
                      V(true);
                    }}
                  >
                    <Music size={15} />
                    Voiceover
                  </button>
                </div>
                <p>
                  Drop local video, photos or audio here. Up to 96 MB per
                  project and five minutes on the timeline.
                </p>
                {m.assets.length > 0 && (
                  <>
                    <strong>Project media</strong>
                    <div className="mvLibrary">
                      {m.assets.map((a) => (
                        <div key={a.id}>
                          <button
                            data-tip={"Add " + a.name}
                            onClick={() => append(fromAsset(m, a, time))}
                          >
                            {a.thumb ? (
                              <img src={a.thumb} />
                            ) : (
                              <Music size={20} />
                            )}
                            <span>{a.name}</span>
                          </button>
                          {a.kind !== "audio" && (
                            <Icon
                              title="Add as overlay"
                              icon={Plus}
                              onClick={() =>
                                append({
                                  ...fromAsset(m, a, time, true),
                                  zoom: 0.45,
                                })
                              }
                            />
                          )}
                          <Icon
                            title="Remove unused media"
                            icon={Trash2}
                            disabled={m.clips.some((c) => c.asset === a.id)}
                            onClick={() =>
                              saveMovie({
                                ...m,
                                assets: m.assets.filter((v) => v !== a),
                              })
                            }
                          />
                        </div>
                      ))}
                    </div>
                  </>
                )}
                <MotionScenes add={addScene} />
                <div className="mvHeading">
                  <strong>Design pages</strong>
                  {ed.pages.length > 1 && (
                    <button
                      className="outline"
                      onClick={() => {
                        const scenes = ed.pages.flatMap((p, i) =>
                          p.hidden ? [] : [scene(p, i)],
                        );
                        if (scenes.length && commit([...m.clips, ...scenes]))
                          focus(scenes[0], endOfMain(m));
                      }}
                    >
                      Add visible
                    </button>
                  )}
                </div>
                <div className="mvPages">
                  {ed.pages.map((p, i) => (
                    <button
                      key={p.id}
                      onClick={() => append(scene(p, i))}
                      aria-label={"Add page " + (i + 1) + " to video"}
                    >
                      <div>
                        {pageThumbs[p.id] && <img src={pageThumbs[p.id]} />}
                        <Plus size={16} />
                      </div>
                      <span>{p.name || "Page " + (i + 1)}</span>
                    </button>
                  ))}
                </div>
                <p>
                  Changes to a design page update all its scenes. Use Design to
                  edit artwork.
                </p>
                <label className="mvRow">
                  Canvas colour
                  <input
                    type="color"
                    value={m.background}
                    onChange={(e) =>
                      saveMovie(
                        { ...m, background: e.target.value },
                        "background",
                      )
                    }
                  />
                </label>
              </div>
            )}
            {tab === "Clip" &&
              (active ? (
                <ClipControls
                  key={active.id}
                  m={m}
                  c={active}
                  time={time}
                  seek={seek}
                  edit={(change, key) => edit(active.id, change, key)}
                  detach={detach}
                  pages={ed.pages}
                  replace={() => changeMedia(active.id)}
                  overlay={() =>
                    edit(active.id, {
                      lane: active.lane ? 0 : freeLane(m.clips),
                      start: time,
                      zoom: active.lane ? 1 : 0.5,
                      transition: undefined,
                    })
                  }
                />
              ) : (
                <p>
                  Select a timeline clip to edit its timing, sound and
                  animation.
                </p>
              ))}
            {tab === "Captions" && (
              <Subtitles
                initialTab={voice ? "voiceover" : "captions"}
                clips={captions}
                time={time}
                duration={length}
                seek={seek}
                toast={ed.toast}
                voice={(file, at) => ingest([file], at, "", true)}
                replace={(entries) => {
                  if (captions.some((c) => c.locked)) {
                    ed.toast("Unlock caption clips first.");
                    return;
                  }
                  const list = m.clips.filter((c) => c.kind !== "caption"),
                    lane = freeLane(list);
                  const added = entries.map((v, i) =>
                    createClip({
                      kind: "caption",
                      lane,
                      y: 0.35,
                      background: "#13131b",
                      size: 5,
                      ...(captions[i] as Clip | undefined),
                      ...v,
                      name: v.text.slice(0, 35) || "Caption",
                    }),
                  );
                  commit([...list, ...added], "subtitles");
                }}
              />
            )}
            {tab === "Export" && <ExportPanel m={m} run={download} />}
          </div>
        )}
        <div className="mvScreen">
          <div className="mvFormat">
            {(
              [
                [1920, 1080, RectangleHorizontal, "16:9"],
                [1080, 1920, RectangleVertical, "9:16"],
                [1080, 1080, Square, "1:1"],
              ] as const
            ).map(([width, height, Symbol, title]) => (
              <button
                key={title}
                className={
                  width / height === m.width / m.height ? "chosen" : ""
                }
                onClick={() => saveMovie({ ...m, width, height })}
              >
                <Symbol size={15} />
                {title}
              </button>
            ))}
            <span className="grow" />
            <small>{FPS} fps</small>
          </div>
          <div className="mvStage">
            <canvas
              ref={canvas}
              {...size}
              style={{ aspectRatio: size.width + "/" + size.height }}
              aria-label="Video preview"
              onPointerDown={(e) => {
                if (
                  e.button !== 0 ||
                  playing ||
                  !active ||
                  active.locked ||
                  active.kind === "audio" ||
                  !isActive(active, time)
                )
                  return;
                drag.current = { x: e.clientX, y: e.clientY, clip: active };
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={moveClip}
              onPointerCancel={() => {
                drag.current = null;
                D(undefined);
              }}
              onPointerUp={() => {
                const change = drag.current?.change;
                if (change) {
                  edit(change.id, change);
                  D(undefined);
                } else if (length) void play();
                else changeMedia();
                drag.current = null;
              }}
            />
            {!length && (
              <div className="mvEmpty">
                <Film size={35} />
                <strong>Start your video</strong>
                <button className="primary" onClick={() => changeMedia()}>
                  <Upload size={15} />
                  Choose media
                </button>
                <button onClick={title}>Start with text</button>
              </div>
            )}
          </div>
          <div className="mvPlayer">
            <Icon
              title="Previous frame"
              icon={StepBack}
              onClick={() => seek(time - 1)}
              disabled={!time}
            />
            <Icon
              title={playing ? "Pause video" : "Play video"}
              icon={playing ? Pause : Play}
              onClick={() => void play()}
              disabled={!length}
              className="mvPlay"
            />
            <Icon
              title="Next frame"
              icon={StepForward}
              onClick={() => seek(time + 1)}
              disabled={time + 1 >= length}
            />
            <output>
              {clock(time)} <span>/ {clock(length)}</span>
            </output>
          </div>
        </div>
      </div>
      <div inert={!!busy} className="mvBottom" style={{ height }}>
        <div
          role="separator"
          aria-label="Resize timeline"
          aria-orientation="horizontal"
          className="mvHandle"
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId))
              H(clamp(innerHeight - e.clientY, 158, innerHeight * 0.6));
          }}
        />
        <div className="mvTools">
          <Icon
            icon={Scissors}
            title="Split at playhead (S)"
            disabled={!canSplit}
            onClick={split}
          />
          <Icon
            icon={Copy}
            title="Duplicate clip"
            disabled={!active || active.locked}
            onClick={duplicate}
          />
          <Icon
            icon={Trash2}
            title="Delete clip"
            disabled={!active || active.locked}
            onClick={remove}
          />
          <Icon
            icon={active?.locked ? Lock : Unlock}
            title={active?.locked ? "Unlock clip" : "Lock clip"}
            active={active?.locked}
            disabled={!active}
            onClick={() =>
              active && edit(active.id, { locked: !active.locked })
            }
          />
          <Icon
            icon={active?.hidden ? EyeOff : Eye}
            title={active?.hidden ? "Show clip" : "Hide clip"}
            active={active?.hidden}
            disabled={!active || active.locked}
            onClick={() =>
              active && edit(active.id, { hidden: !active.hidden })
            }
          />
          <i />
          <Icon icon={Type} title="Insert text" onClick={title} />
          <Icon
            icon={Flag}
            title="Toggle marker (M)"
            active={m.markers.includes(time)}
            onClick={marker}
          />
          <Icon
            icon={Magnet}
            title="Snap clips (hold Shift to reverse)"
            active={snap}
            onClick={() => N(!snap)}
          />
          <span className="grow" />
          <small>Space to play · S to split · M to mark</small>
        </div>
        <Timeline
          movie={m}
          duration={length}
          time={time}
          selected={selected}
          select={select}
          seek={seek}
          edit={edit}
          reorder={reorder}
          snap={snap}
          playing={playing}
          pageThumbs={pageThumbs}
        />
      </div>
      {library && (
        <Suspense fallback={<div className="busy" />}>
          <LibraryDialog ed={ed} close={() => showLibrary(false)} />
        </Suspense>
      )}
      {!!busy && (
        <div className="mvBusy" role="status">
          <div>
            <LoaderCircle size={21} />
            <strong>{busy}</strong>
            {abort.current && (
              <>
                <progress value={progress} max={1} />
                <button
                  className="outline"
                  onClick={() => abort.current?.abort()}
                >
                  Cancel export
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

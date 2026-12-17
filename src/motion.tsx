import { useEffect, useRef, useState } from "react";
import {
  Play,
  Pause,
  Download,
  Diamond,
  Type,
  Trash2,
  Film,
  Volume2,
  VolumeX,
  Flag,
  SkipBack,
  Square,
  Eye,
  PanelLeft,
} from "lucide-react";
import { StaticCanvas, IText, Group, Rect } from "fabric";
import { Editor, Layer, saveBlob, dataURL } from "./editor";
import { Track, uid } from "./project";
import { stage } from "./links";
import { Icon, Options, Slider } from "./controls";
const make = (kind: Track["kind"], name: string, duration: number): Track => ({
  id: uid(),
  kind,
  name,
  start: 0,
  end: duration,
  offset: 0,
  preset: "Still",
  x: 0,
  y: 0,
  zoom: 1,
  volume: 1,
  muted: false,
  ease: "Smooth",
  keys: [],
});
const ease = (f: number, t: Track) =>
  t.ease === "Linear"
    ? f
    : t.ease === "Out"
      ? 1 - (1 - f) ** 3
      : f * f * (3 - 2 * f);
function fade(t: Track, time: number) {
  return Math.max(
    0,
    Math.min(
      1,
      t.fadeIn ? (time - t.start) / t.fadeIn : 1,
      t.fadeOut ? (t.end - time) / t.fadeOut : 1,
    ),
  );
}
function transform(t: Track, time: number) {
  let pose = {
    x: t.x,
    y: t.y,
    scale: t.zoom,
    angle: t.angle ?? 0,
    opacity: t.opacity ?? 1,
  };
  if (t.keys.length) {
    const keys = t.keys;
    const b = keys.find((k) => k.time >= time) || keys.at(-1)!,
      a = keys[Math.max(0, keys.indexOf(b) - 1)];
    const f =
      a === b
        ? 0
        : ease(
            Math.max(0, Math.min(1, (time - a.time) / (b.time - a.time))),
            t,
          );
    for (const key of ["x", "y", "scale", "angle", "opacity"] as const)
      pose[key] = a[key] + (b[key] - a[key]) * f;
  }
  const progress = Math.min(
    1,
    Math.max(0, (time - t.start) / Math.max(0.05, t.end - t.start)),
  );
  const intro = ease(Math.min(1, progress * 3), t);
  if (t.preset === "Rise") {
    pose.y += (1 - intro) * 0.12;
    pose.opacity *= intro;
  }
  if (t.preset === "Drift") pose.x += (progress - 0.5) * 0.16;
  if (t.preset === "Fade") pose.opacity *= intro;
  if (t.preset === "Zoom") pose.scale *= 1 + 0.2 * progress;
  if (t.preset === "Pop") {
    pose.scale *= 0.35 + intro * 0.65 + Math.sin(intro * Math.PI) * 0.19;
    pose.opacity *= intro;
  }
  if (t.preset === "Spin") pose.angle += 360 * progress;
  pose.opacity *= fade(t, time);
  if (time < t.start || time > t.end || t.muted) pose.opacity = 0;
  return pose;
}
type Media = {
  el: HTMLMediaElement;
  gain: GainNode;
  source: MediaElementAudioSourceNode;
};
export function initialMovie(ed: Editor) {
  return {
    duration: 5,
    tracks: ed.items.map((o, i) => ({
      ...make(
        "Layer",
        o instanceof IText
          ? o.text.slice(0, 30)
          : o.name || o.type + " " + (i + 1),
        5,
      ),
      layer: o.uid,
      preset:
        o.chart?.kind === "Bar"
          ? "Grow"
          : o.backdrop
            ? "Zoom"
            : o instanceof IText
              ? "Rise"
              : "Still",
    })),
  };
}
export function Motion({ ed }: { ed: Editor }) {
  const page = ed.page;
  const [initial] = useState(() => initialMovie(ed));
  const movie = ed.suite.movies[page.id] || initial;
  const { duration } = movie;
  const tracks = [
    ...movie.tracks.filter(
      (t) => !t.layer || ed.items.some((o) => o.uid === t.layer),
    ),
    ...initial.tracks.filter(
      (t) => !movie.tracks.some((v) => v.layer === t.layer),
    ),
  ];
  const [sel, S] = useState(""),
    [time, T] = useState(Math.min(1.8, duration * 0.4)),
    [play, P] = useState(false),
    [recording, R] = useState(false),
    [safe, G] = useState(false),
    [inspector, B] = useState(innerWidth > 760);
  const selected =
    tracks.find((t) => t.id === sel) ||
    tracks.find((t) => t.preset === "Rise") ||
    tracks[0];
  const screen = useRef<HTMLCanvasElement>(null),
    file = useRef<HTMLInputElement>(null),
    anim = useRef(0),
    rec = useRef<MediaRecorder | null>(null);
  const loaded = useRef<{
    sc: StaticCanvas;
    base: {
      left: number;
      top: number;
      angle: number;
      scaleX: number;
      scaleY: number;
      opacity: number;
    }[];
  } | null>(null);
  const sound = useRef<{
    ctx: AudioContext;
    dest: MediaStreamAudioDestinationNode;
    media: Map<string, Media>;
  } | null>(null);
  const head = useRef(time),
    untouched = useRef(true),
    running = useRef(false),
    alive = useRef(true);
  const scale = Math.min(1, 1920 / Math.max(page.w, page.h)),
    w = Math.max(2, Math.round((page.w * scale) / 2) * 2),
    h = Math.max(2, Math.round((page.h * scale) / 2) * 2);
  function update(list: Track[], length = duration, key = "") {
    ed.patch(
      {
        movies: {
          ...ed.suite.movies,
          [page.id]: { duration: length, tracks: list },
        },
      },
      key,
    );
  }
  function set(ch: Partial<Track>, key = "") {
    update(
      tracks.map((t) => (t === selected ? { ...t, ...ch } : t)),
      duration,
      key && selected.id + key,
    );
  }
  function add(t: Track) {
    update([...tracks, t]);
    S(t.id);
    B(true);
  }
  function soundBus() {
    if (!sound.current) {
      const ctx = new AudioContext();
      sound.current = {
        ctx,
        dest: ctx.createMediaStreamDestination(),
        media: new Map(),
      };
    }
    return sound.current;
  }
  function draw(at: number) {
    const loadedScene = loaded.current,
      out = screen.current;
    if (!loadedScene || !out) return;
    const { sc, base } = loadedScene;
    sc.getObjects().forEach((o: Layer, i) => {
      const t = tracks.find((t) => t.layer === o.uid);
      if (!t) return;
      const k = transform(t, at),
        v = base[i];
      if (o.chart && o instanceof Group) {
        const f =
          t.preset === "Grow"
            ? Math.min(
                1,
                Math.max(
                  0.001,
                  ((at - t.start) * 2.5) / Math.max(0.1, t.end - t.start),
                ),
              )
            : 1;
        for (const bar of o.getObjects().slice(1)) {
          if (!(bar instanceof Rect)) continue;
          const bottom = bar.top + (bar.height * bar.scaleY) / 2;
          bar.set({ scaleY: f, top: bottom - (bar.height * f) / 2 });
        }
        o.dirty = true;
      }
      o.set({
        left: v.left + k.x * page.w,
        top: v.top + k.y * page.h,
        angle: v.angle + k.angle,
        opacity: k.opacity * v.opacity,
        scaleX: v.scaleX * k.scale,
        scaleY: v.scaleY * k.scale,
      });
    });
    sc.renderAll();
    const c = out.getContext("2d")!;
    c.clearRect(0, 0, w, h);
    c.drawImage(sc.getElement(), 0, 0, w, h);
    tracks.forEach((t) => {
      const k = transform(t, at);
      if (t.src) {
        const media = sound.current?.media.get(t.id);
        if (!media) return;
        const { el, gain } = media,
          instant = at - t.start + t.offset;
        const active =
          at >= t.start && at <= t.end && !t.muted && instant < el.duration;
        gain.gain.value = active ? t.volume * fade(t, at) : 0;
        if (
          active &&
          Math.abs(el.currentTime - instant) > (running.current ? 0.16 : 0.035)
        )
          el.currentTime = instant;
        if (active && running.current && el.paused) el.play().catch(() => {});
        if ((!active || !running.current) && !el.paused) el.pause();
        if (active && el instanceof HTMLVideoElement && el.readyState >= 2) {
          const size =
            Math.min(w / el.videoWidth, h / el.videoHeight) * k.scale;
          c.save();
          c.translate(w * (0.5 + k.x), h * (0.5 + k.y));
          c.rotate((k.angle * Math.PI) / 180);
          c.globalAlpha = k.opacity;
          c.drawImage(
            el,
            (-el.videoWidth * size) / 2,
            (-el.videoHeight * size) / 2,
            el.videoWidth * size,
            el.videoHeight * size,
          );
          c.restore();
        }
      }
    });
    tracks
      .filter((t) => t.kind === "Caption")
      .forEach((t) => {
        const k = transform(t, at);
        if (!k.opacity) return;
        const size = Math.round(Math.min(w / 20, h / 14) * k.scale);
        c.save();
        c.globalAlpha = k.opacity;
        c.translate(w * (0.5 + k.x), h * (0.86 + k.y));
        c.rotate((k.angle * Math.PI) / 180);
        c.font = "650 " + size + "px Inter";
        c.textAlign = "center";
        c.fillStyle = "#000000ba";
        const width = Math.min(w * 0.9, c.measureText(t.name).width) + size;
        c.fillRect(-width / 2, -size * 1.14, width, size * 1.52);
        c.fillStyle = "white";
        c.fillText(t.name, 0, 0, w * 0.9);
        c.restore();
      });
  }
  const paint = useRef(draw);
  paint.current = draw;
  useEffect(() => {
    let live = true;
    alive.current = true;
    stage(page).then((sc) => {
      if (!live) {
        sc.dispose();
        return;
      }
      sc.setDimensions({ width: w, height: h });
      sc.setZoom(w / page.w);
      sc.skipOffscreen = false;
      loaded.current = {
        sc,
        base: sc
          .getObjects()
          .map(({ left, top, angle, scaleX, scaleY, opacity }) => ({
            left,
            top,
            angle,
            scaleX,
            scaleY,
            opacity,
          })),
      };
      paint.current(head.current);
    });
    return () => {
      live = false;
      alive.current = false;
      running.current = false;
      cancelAnimationFrame(anim.current);
      if (rec.current?.state === "recording") rec.current.stop();
      loaded.current?.sc.dispose();
      sound.current?.media.forEach(({ el }) => {
        el.pause();
        el.removeAttribute("src");
        el.load();
      });
      sound.current?.ctx.close();
    };
  }, []);
  useEffect(() => {
    const bus = sound.current;
    bus?.media.forEach(({ el, source, gain }, key) => {
      if (!tracks.some((t) => t.id === key)) {
        el.pause();
        source.disconnect();
        gain.disconnect();
        bus.media.delete(key);
      }
    });
    tracks
      .filter((t) => t.src)
      .forEach((t) => {
        const b = soundBus();
        if (b.media.has(t.id)) return;
        const el = document.createElement(
          t.kind === "Video" ? "video" : "audio",
        );
        el.onseeked = el.onloadeddata = () => {
          if (!running.current) paint.current(head.current);
        };
        el.src = t.src!;
        el.preload = "auto";
        const source = b.ctx.createMediaElementSource(el),
          gain = b.ctx.createGain();
        source.connect(gain);
        gain.connect(b.dest);
        gain.connect(b.ctx.destination);
        b.media.set(t.id, { el, gain, source });
      });
    if (!running.current) draw(time);
  });
  function seek(v: number) {
    untouched.current = false;
    head.current = Math.min(duration, Math.max(0, v));
    T(head.current);
    paint.current(head.current);
  }
  function stop() {
    running.current = false;
    P(false);
    cancelAnimationFrame(anim.current);
    sound.current?.media.forEach((m) => m.el.pause());
    if (rec.current?.state === "recording") rec.current.stop();
  }
  async function start(exporting = false) {
    try {
      if (!loaded.current) return;
      if (running.current) {
        stop();
        return;
      }
      await sound.current?.ctx.resume();
      if (untouched.current || exporting || time >= duration) seek(0);
      if (exporting) {
        const mimeType = [
          "video/webm;codecs=vp9,opus",
          "video/webm;codecs=vp8,opus",
          "video/mp4",
          "video/webm",
        ].find((m) => MediaRecorder.isTypeSupported(m));
        if (!mimeType)
          throw Error("Video recording unavailable in this browser");
        const stream = screen.current!.captureStream(30);
        sound.current?.dest.stream
          .getAudioTracks()
          .forEach((t) => stream.addTrack(t));
        const chunks: Blob[] = [],
          r = (rec.current = new MediaRecorder(stream, {
            mimeType,
            videoBitsPerSecond: 8000000,
          }));
        r.ondataavailable = (e) => {
          if (e.data.size) chunks.push(e.data);
        };
        r.onstop = () => {
          stream.getVideoTracks().forEach((t) => t.stop());
          R(false);
          if (alive.current && chunks.length)
            saveBlob(
              new Blob(chunks, { type: mimeType }),
              ed.title + (mimeType.includes("mp4") ? ".mp4" : ".webm"),
            );
        };
        r.start();
        R(true);
      }
      const base = performance.now() - head.current * 1000;
      running.current = true;
      P(true);
      function frame() {
        seek((performance.now() - base) / 1000);
        if (head.current >= duration) stop();
        else anim.current = requestAnimationFrame(frame);
      }
      frame();
    } catch (e) {
      stop();
      ed.toast(String(e));
    }
  }
  async function importClip(f: File) {
    const isVideo = f.type.startsWith("video/");
    if (!isVideo && !f.type.startsWith("audio/"))
      throw Error("Choose audio or video");
    if (f.size > 90e6)
      throw Error("Use a clip under 90 MB for portable projects");
    const el = document.createElement(isVideo ? "video" : "audio");
    const src = await dataURL(f);
    await new Promise<void>((ok, no) => {
      el.onloadedmetadata = () => ok();
      el.onerror = () => no(Error("Unsupported codec"));
      el.src = src;
    });
    const end = Number.isFinite(el.duration)
      ? Math.min(600, el.duration)
      : duration;
    const t = { ...make(isVideo ? "Video" : "Audio", f.name, end), src };
    update([...tracks, t], Math.max(duration, Math.ceil(end)));
    S(t.id);
  }
  function keyframe() {
    const k = {
      time: +time.toFixed(2),
      x: selected.x,
      y: selected.y,
      scale: selected.zoom,
      angle: selected.angle ?? 0,
      opacity: selected.opacity ?? 1,
    };
    set({
      keys: [
        ...selected.keys.filter((v) => Math.abs(v.time - k.time) > 0.025),
        k,
      ].sort((a, b) => a.time - b.time),
    });
  }
  return (
    <div className="desk">
      <div className="toolRow clipActions">
        <button title="Video / audio" onClick={() => file.current?.click()}>
          <Film size={16} />
          Video / audio
        </button>
        <input
          hidden
          type="file"
          accept="video/*,audio/*"
          ref={file}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) ed.run(() => importClip(f));
            e.target.value = "";
          }}
        />
        <button
          title="Caption"
          onClick={() =>
            add({
              ...make("Caption", "New caption", duration),
              start: Math.min(time, duration - 0.1),
            })
          }
        >
          <Type size={16} />
          Caption
        </button>
        <button
          title="Cue"
          onClick={() =>
            add({
              ...make("Cue", "Sound cue", Math.min(duration, time + 0.1)),
              start: time,
            })
          }
        >
          <Flag size={16} />
          Cue
        </button>
        <Icon
          icon={Download}
          title="Download sound cue sheet"
          onClick={() =>
            saveBlob(
              new Blob([
                JSON.stringify(
                  {
                    fps: 30,
                    duration,
                    events: tracks
                      .filter((t) => t.kind === "Cue")
                      .map((t) => ({
                        frame: Math.round(t.start * 30),
                        name: t.name,
                      })),
                  },
                  null,
                  2,
                ),
              ]),
              "sound-cues.json",
            )
          }
        />
        <span className="grow" />
        <Icon
          icon={Eye}
          active={safe}
          title="Safe area"
          onClick={() => G(!safe)}
        />
        <Icon
          icon={PanelLeft}
          title="Track settings"
          onClick={() => B(!inspector)}
        />
        <button
          title={recording ? "Finish now" : "Export video"}
          className="primary"
          disabled={play && !recording}
          onClick={() => start(true)}
        >
          {recording ? (
            <>
              <Square size={16} />
              Finish now
            </>
          ) : (
            <>
              <Download size={16} />
              Export video
            </>
          )}
        </button>
      </div>
      <div className="motionGrid">
        <div className="desk">
          <div className="motionScene">
            <div
              className={safe ? "screen safe" : "screen"}
              style={{ aspectRatio: w + "/" + h }}
            >
              <canvas ref={screen} width={w} height={h} />
            </div>
          </div>
          <div className="toolRow">
            <Icon
              title="Start"
              icon={SkipBack}
              onClick={() => {
                stop();
                seek(0);
              }}
            />
            <Icon
              title={play ? "Pause" : "Play"}
              icon={play ? Pause : Play}
              onClick={() => start()}
            />
            <span className="time">{time.toFixed(2)}s</span>
            <input
              className="grow"
              type="range"
              aria-label="Playhead"
              min={0}
              max={duration}
              step={0.01}
              value={time}
              onChange={(e) => {
                stop();
                seek(+e.target.value);
              }}
            />
            <label className="row">
              <input
                aria-label="Duration"
                type="number"
                min={1}
                max={600}
                value={duration}
                onChange={(e) => {
                  const value = Math.max(1, Math.min(+e.target.value, 600));
                  update(
                    tracks.map((t) => ({
                      ...t,
                      start: Math.min(t.start, value - 0.05),
                      end:
                        t.end === duration && !t.src
                          ? value
                          : Math.min(t.end, value),
                    })),
                    value,
                  );
                  seek(Math.min(time, value));
                }}
              />{" "}
              s
            </label>
          </div>
          <div className="timeline">
            {tracks.map((t) => (
              <div key={t.id} className="track">
                <button
                  className={selected === t ? "chosen" : ""}
                  onClick={() => {
                    S(t.id);
                    B(true);
                  }}
                >
                  {t.name}
                </button>
                <div
                  className="trackLine"
                  onClick={(e) => {
                    stop();
                    S(t.id);
                    seek(
                      ((e.clientX -
                        e.currentTarget.getBoundingClientRect().left) /
                        e.currentTarget.clientWidth) *
                        duration,
                    );
                  }}
                >
                  <div
                    className={
                      "clip " + t.kind + (selected === t ? " picked" : "")
                    }
                    style={{
                      left: (t.start / duration) * 100 + "%",
                      width:
                        Math.max(0.2, ((t.end - t.start) / duration) * 100) +
                        "%",
                      opacity: t.muted ? 0.35 : 1,
                    }}
                  >
                    {t.preset !== "Still" ? t.preset : t.kind}
                  </div>
                  {t.keys.map((k) => (
                    <b
                      key={k.time}
                      style={{ left: (k.time / duration) * 100 + "%" }}
                    >
                      ◆
                    </b>
                  ))}
                  <span style={{ left: (time / duration) * 100 + "%" }} />
                </div>
              </div>
            ))}
          </div>
        </div>
        {inspector && (
          <div className="libraryPane scrollable">
            {selected ? (
              <>
                <div className="row">
                  <h2>{selected.kind}</h2>
                  <span className="grow" />
                  <Icon
                    icon={selected.muted ? VolumeX : Volume2}
                    title="Toggle track"
                    onClick={() => set({ muted: !selected.muted })}
                  />
                  {selected.kind !== "Layer" && (
                    <Icon
                      title="Remove track"
                      icon={Trash2}
                      onClick={() =>
                        update(tracks.filter((t) => t !== selected))
                      }
                    />
                  )}
                </div>
                <input
                  aria-label="Track name or caption"
                  value={selected.name}
                  onChange={(e) => set({ name: e.target.value }, "name")}
                />
                <Slider
                  title="Start"
                  suffix="s"
                  max={Math.max(0, selected.end - 0.05)}
                  value={selected.start}
                  step={0.05}
                  set={(start) => set({ start }, "start")}
                />
                {selected.kind !== "Cue" && (
                  <Slider
                    title="End"
                    suffix="s"
                    min={selected.start + 0.05}
                    max={duration}
                    step={0.05}
                    value={selected.end}
                    set={(end) => set({ end }, "end")}
                  />
                )}
                {selected.src && (
                  <>
                    <Slider
                      title="Trim in"
                      suffix="s"
                      max={
                        sound.current?.media.get(selected.id)?.el.duration ||
                        600
                      }
                      step={0.05}
                      value={selected.offset}
                      set={(offset) => set({ offset }, "offset")}
                    />
                    <Slider
                      title="Volume"
                      max={1}
                      value={selected.volume}
                      step={0.01}
                      set={(volume) => set({ volume }, "volume")}
                    />
                  </>
                )}
                {selected.kind !== "Cue" && (
                  <details>
                    <summary>Fades</summary>
                    <Slider
                      title="Fade in"
                      suffix="s"
                      max={selected.end - selected.start}
                      step={0.05}
                      value={selected.fadeIn || 0}
                      set={(fadeIn) => set({ fadeIn }, "fadeIn")}
                    />
                    <Slider
                      title="Fade out"
                      suffix="s"
                      max={selected.end - selected.start}
                      step={0.05}
                      value={selected.fadeOut || 0}
                      set={(fadeOut) => set({ fadeOut }, "fadeOut")}
                    />
                  </details>
                )}
                {!["Cue", "Audio"].includes(selected.kind) && (
                  <>
                    <h3>Animation</h3>
                    <div className="themeGrid">
                      {[
                        "Still",
                        "Rise",
                        "Fade",
                        "Drift",
                        "Pop",
                        "Spin",
                        "Zoom",
                        ...(ed.items.some(
                          (o) =>
                            o.uid === selected.layer && o.chart?.kind === "Bar",
                        )
                          ? ["Grow"]
                          : []),
                      ].map((preset) => (
                        <button
                          key={preset}
                          className={
                            preset === selected.preset ? "chosen" : "outline"
                          }
                          onClick={() => set({ preset })}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                    <Options
                      items={["Smooth", "Out", "Linear"]}
                      value={selected.ease}
                      set={(ease) => set({ ease })}
                    />
                    {(["x", "y", "zoom"] as const).map((key, i) => (
                      <Slider
                        key={key}
                        title={["Horizontal", "Vertical", "Scale"][i]}
                        min={i === 2 ? 0.1 : -1}
                        max={i === 2 ? 3 : 1}
                        step={0.01}
                        value={selected[key]}
                        set={(v) => set({ [key]: v }, key)}
                      />
                    ))}
                    <Slider
                      title="Rotation"
                      suffix="°"
                      min={-360}
                      max={360}
                      value={selected.angle || 0}
                      set={(angle) => set({ angle }, "angle")}
                    />
                    <Slider
                      title="Opacity"
                      min={0}
                      max={100}
                      value={(selected.opacity ?? 1) * 100}
                      set={(v) => set({ opacity: v / 100 }, "opacity")}
                    />
                    <button className="outline" onClick={keyframe}>
                      <Diamond size={14} />
                      Set keyframe at {time.toFixed(2)}s
                    </button>
                    {selected.keys.map((k) => (
                      <div key={k.time} className="row">
                        <button
                          onClick={() => {
                            seek(k.time);
                            set({
                              x: k.x,
                              y: k.y,
                              zoom: k.scale,
                              angle: k.angle,
                              opacity: k.opacity,
                            });
                          }}
                        >
                          ◆ {k.time}s
                        </button>
                        <span className="grow" />
                        <Icon
                          icon={Trash2}
                          title="Delete keyframe"
                          onClick={() =>
                            set({ keys: selected.keys.filter((v) => v !== k) })
                          }
                        />
                      </div>
                    ))}
                  </>
                )}
              </>
            ) : (
              <p>Add a layer in Design or import a clip.</p>
            )}
            <p>
              Video records in real time at up to 30 fps. Keep this tab visible
              until export finishes.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

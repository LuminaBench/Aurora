import { stage } from "./render";
import type { Layer, Page } from "./editor";
import { FPS, type Movie, type Clip } from "./movie-types";
import {
  animate,
  assetOf,
  basePose,
  isActive,
  pose,
  duration,
} from "./sequence";
import { Frames, MediaStore, schedule, audible } from "./movie-media";
import {
  AudioBufferSource,
  BufferTarget,
  CanvasSource,
  Output,
  Mp4OutputFormat,
  WebMOutputFormat,
  canEncodeVideo,
  canEncodeAudio,
} from "mediabunny";

export const sizeFor = (movie: Movie, edge: number) => {
  const scale = edge / Math.max(movie.width, movie.height);
  const even = (n: number) => Math.max(2, Math.round((n * scale) / 2) * 2);
  return { width: even(movie.width), height: even(movie.height) };
};
function label(ctx: CanvasRenderingContext2D, c: Clip, w: number, h: number) {
  const size =
    ((c.size ?? (c.kind === "title" ? 10 : 5)) * Math.min(w, h)) / 100;
  ctx.font = "700 " + size + "px Inter, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const lines: string[] = [];
  for (const para of (c.text ?? "").split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      const text = line ? line + " " + word : word;
      if (line && ctx.measureText(text).width > w * 0.86) {
        lines.push(line);
        line = word;
      } else line = text;
    }
    lines.push(line);
  }
  const step = size * 1.23;
  lines.forEach((text, i) => {
    const y = step * (i - (lines.length - 1) / 2),
      width = Math.min(w * 0.86, ctx.measureText(text).width) + size * 0.62;
    if (c.background) {
      ctx.fillStyle = c.background + "e5";
      ctx.beginPath();
      ctx.roundRect(
        -width / 2,
        y - step * 0.52,
        width,
        step * 1.04,
        size * 0.14,
      );
      ctx.fill();
    } else {
      ctx.shadowColor = "#0006";
      ctx.shadowBlur = size * 0.12;
    }
    ctx.fillStyle = c.color ?? "#ffffff";
    ctx.fillText(text, 0, y, w * 0.86);
  });
}

async function pageSource(p: Page, w: number, h: number) {
  const stageCanvas = await stage(
    p,
    Math.min(1920 / Math.max(p.w, p.h), Math.max(w / p.w, h / p.h)),
  );
  const layers = stageCanvas
    .getObjects()
    .map((o: Layer, i) => ({
      o,
      id: o.uid ?? String(i),
      base: {
        left: o.left,
        top: o.top,
        angle: o.angle,
        visible: o.visible,
        scaleX: o.scaleX,
        scaleY: o.scaleY,
        opacity: o.opacity,
      },
    }));
  let altered = false;
  return {
    draw(c: Clip, n: number) {
      if (c.layers || altered) {
        for (const { o, id, base } of layers) {
          const l = c.layers?.[id];
          if (!l || n < l.start || n >= l.end || l.hidden) {
            o.set({ ...base, visible: l ? false : base.visible });
            continue;
          }
          const a = animate(
            { ...basePose },
            l.motion,
            n - l.start,
            Math.max(1, l.end - l.start),
          );
          o.set({
            left: base.left + p.w * a.x,
            top: base.top + p.h * a.y,
            angle: base.angle + a.angle,
            visible: base.visible && !l.hidden && n >= l.start && n < l.end,
            scaleX: base.scaleX * a.zoom,
            scaleY: base.scaleY * a.zoom,
            opacity: base.opacity * a.opacity,
          });
        }
        stageCanvas.renderAll();
        altered = !!c.layers;
      }
      return stageCanvas.getElement();
    },
    dispose: () => stageCanvas.dispose(),
  };
}
export class Compositor {
  private pages = new Map<Page, Awaited<ReturnType<typeof pageSource>>>();
  private frames: Frames;
  private active = new Set<Clip>();
  private dead = false;
  constructor(
    store: MediaStore,
    private designs: Page[],
    private width: number,
    private height: number,
  ) {
    this.frames = new Frames(store);
  }
  dispose() {
    this.dead = true;
    this.frames.stop();
    for (const p of this.pages.values()) void p.dispose();
    this.pages.clear();
  }
  async paint(canvas: HTMLCanvasElement, m: Movie, f: number) {
    const clips = m.clips
      .filter((c) => c.kind !== "audio" && isActive(c, f))
      .sort((a, b) => a.lane - b.lane);
    const ctx = canvas.getContext("2d")!,
      w = this.width,
      h = this.height;
    for (const c of this.active) if (!clips.includes(c)) this.frames.stop(c);
    this.active = new Set(clips);
    ctx.fillStyle = m.background;
    ctx.fillRect(0, 0, w, h);
    for (const c of clips) {
      if (this.dead) return;
      const n = f - c.start;
      let source:
        HTMLCanvasElement | OffscreenCanvas | HTMLImageElement | undefined;
      if (c.kind === "page") {
        const page = this.designs.find((p) => p.id === c.page);
        if (!page)
          throw Error(
            "A design page was removed. Relink the scene or remove it.",
          );
        let cached = this.pages.get(page);
        if (!cached) {
          cached = await pageSource(page, w, h);
          if (this.dead) {
            void cached.dispose();
            return;
          }
          if (this.pages.size >= 4) {
            const oldest = this.pages.keys().next().value!;
            void this.pages.get(oldest)?.dispose();
            this.pages.delete(oldest);
          }
          this.pages.set(page, cached);
        }
        source = cached.draw(c, n);
      } else if (c.kind === "photo" || c.kind === "video") {
        const asset = assetOf(m, c);
        if (!asset) throw Error("Missing clip. Replace the media to continue.");
        source = await this.frames.frame(asset, c, f);
      }
      ctx.save();
      const k = pose(c, n);
      if (c.transition && c.overlap && n < c.overlap) {
        const t = (n + 1) / c.overlap;
        if (c.transition === "Wipe") {
          ctx.beginPath();
          ctx.rect(0, 0, w * t, h);
          ctx.clip();
        } else if (c.transition === "Dip") {
          ctx.fillStyle = "#000";
          ctx.globalAlpha = Math.min(1, 2 * t);
          ctx.fillRect(0, 0, w, h);
          k.opacity *= Math.max(0, 2 * t - 1);
        } else k.opacity *= t;
      }
      ctx.globalAlpha = k.opacity;
      ctx.translate(w * (0.5 + k.x), h * (0.5 + k.y));
      ctx.rotate((k.angle * Math.PI) / 180);
      ctx.scale(k.zoom, k.zoom);
      if (source) {
        const scale = (c.fit === "cover" ? Math.max : Math.min)(
          w / source.width,
          h / source.height,
        );
        const dw = source.width * scale,
          dh = source.height * scale;
        if (c.mask && c.mask !== "None") {
          const short = Math.min(dw, dh),
            r = short / 2;
          ctx.beginPath();
          if (c.mask === "Circle") ctx.arc(0, 0, r, 0, 2 * Math.PI);
          else if (c.mask === "Arch")
            ctx.roundRect(-r, -dh / 2, short, dh, [r, r, 0, 0]);
          else ctx.roundRect(-dw / 2, -dh / 2, dw, dh, 0.1 * short);
          ctx.clip();
        }
        if (c.filter && c.filter !== "Original" && !("filter" in ctx))
          throw Error("This browser cannot render clip filters.");
        if (c.filter && c.filter !== "Original")
          ctx.filter = {
            Monochrome: "grayscale(1)",
            Amber: "sepia(.5) saturate(1.3)",
            Vivid: "contrast(1.15) saturate(1.45)",
            Cool: "hue-rotate(15deg) saturate(.88)",
            Soft: "brightness(1.08) contrast(.84)",
          }[c.filter];
        ctx.drawImage(source, -dw / 2, -dh / 2, dw, dh);
      } else label(ctx, c, w, h);
      ctx.restore();
    }
  }
}

export type Format = "MP4" | "WebM";
export const codecs = (format: Format) =>
  format === "MP4"
    ? ({ video: "avc", audio: "aac" } as const)
    : ({ video: "vp8", audio: "opus" } as const);
const audioConfig = { numberOfChannels: 2, sampleRate: 48000, bitrate: 160000 };
export async function supported(format: Format, m: Movie, edge: number) {
  const codec = codecs(format);
  return (
    (await canEncodeVideo(codec.video, {
      ...sizeFor(m, edge),
      frameRate: FPS,
    })) &&
    (!audible(m).length || (await canEncodeAudio(codec.audio, audioConfig)))
  );
}
export async function encode(
  m: Movie,
  pages: Page[],
  store: MediaStore,
  edge: number,
  format: Format,
  signal: AbortSignal,
  report: (n: number) => void,
) {
  const length = duration(m);
  if (!length) throw Error("Add a clip before exporting.");
  if (!(await supported(format, m, edge)))
    throw Error(
      format + " encoding is unavailable here. Try another format or browser.",
    );
  const canvas = document.createElement("canvas");
  const { width, height } = sizeFor(m, edge);
  canvas.width = width;
  canvas.height = height;
  const compositor = new Compositor(store, pages, width, height);
  const output = new Output({
    format:
      format === "MP4"
        ? new Mp4OutputFormat({ fastStart: "in-memory" })
        : new WebMOutputFormat(),
    target: new BufferTarget(),
  });
  const codec = codecs(format);
  const video = new CanvasSource(canvas, {
    codec: codec.video,
    bitrate: Math.max(1500000, 4 * width * height),
    keyFrameInterval: 2,
  });
  output.addVideoTrack(video, { frameRate: FPS });
  const audio = audible(m).length
    ? new AudioBufferSource({
        codec: codec.audio,
        bitrate: audioConfig.bitrate,
      })
    : null;
  if (audio) output.addAudioTrack(audio);
  try {
    let mix: AudioBuffer | undefined;
    if (audio) {
      const ctx = new OfflineAudioContext(2, 1600 * length, 48000);
      await schedule(ctx, m, store, 0);
      signal.throwIfAborted();
      mix = await ctx.startRendering();
    }
    signal.throwIfAborted();
    await output.start();
    // Interleave sound and picture, keeping at most one second of encoded lead.
    for (let i = 0; i < length; i++) {
      signal.throwIfAborted();
      if (mix && audio && i % FPS === 0) {
        const block = new AudioBuffer({
          length: Math.min(48000, mix.length - i * 1600),
          numberOfChannels: 2,
          sampleRate: 48000,
        });
        for (let ch = 0; ch < 2; ch++)
          block
            .getChannelData(ch)
            .set(
              mix
                .getChannelData(ch)
                .subarray(i * 1600, i * 1600 + block.length),
            );
        await audio.add(block);
      }
      await compositor.paint(canvas, m, i);
      await video.add(i / FPS, 1 / FPS);
      if (i % 6 === 0) {
        report((i + 1) / length);
        await new Promise<void>((r) => setTimeout(r, 0));
      }
    }
    signal.throwIfAborted();
    await output.finalize();
    signal.throwIfAborted();
    return new Blob([output.target.buffer!], {
      type: "video/" + format.toLowerCase(),
    });
  } catch (e) {
    if (output.state === "started") await output.cancel().catch(() => {});
    throw e;
  } finally {
    compositor.dispose();
  }
}

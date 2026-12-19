import {
  MP4,
  QTFF,
  WEBM,
  MATROSKA,
  MP3,
  WAVE,
  FLAC,
  OGG,
  ADTS,
  Input,
  BlobSource,
  CanvasSink,
  AudioBufferSink,
  type InputAudioTrack,
  type WrappedCanvas,
} from "mediabunny";
import { uid } from "./project";
import { dataURL } from "./editor";
import { FPS, type MovieAsset, type Movie, type Clip } from "./movie-types";
import { limit, assetOf, fade, gainAt } from "./sequence";

type Source = {
  input?: Input;
  sink?: CanvasSink;
  image?: HTMLImageElement;
  audio?: AudioBuffer;
  zero: number;
  first: number;
  frames: number;
};
type Cursor = {
  next: number;
  iterator: AsyncGenerator<WrappedCanvas | null, void, unknown>;
};
const MAX = 96 * 1024 * 1024;
export const MAX_TEXT = Math.ceil((MAX * 4) / 3) + 4096;
export const seconds = (c: Clip, frame: number) =>
  (c.frozen
    ? (c.holdFrame ?? c.offset)
    : c.offset + (frame - c.start) * c.rate) / FPS;

async function decodeAudio(
  track: InputAudioTrack,
  zero: number,
  length: number,
) {
  const sink = new AudioBufferSink(track);
  let output: AudioBuffer | undefined;
  for await (const { buffer, timestamp } of sink.buffers()) {
    const rate = buffer.sampleRate;
    if (!output)
      output = new AudioBuffer({
        sampleRate: rate,
        numberOfChannels: Math.min(2, buffer.numberOfChannels),
        length: Math.ceil(length * rate),
      });
    if (rate !== output.sampleRate)
      throw Error("The sample rate changed within this track.");
    const offset = Math.round((timestamp - zero) * rate),
      from = Math.max(0, -offset),
      to = Math.min(buffer.length, output.length - offset);
    if (to <= from) continue;
    for (let ch = 0; ch < output.numberOfChannels; ch++)
      output
        .getChannelData(ch)
        .set(
          buffer
            .getChannelData(Math.min(ch, buffer.numberOfChannels - 1))
            .subarray(from, to),
          Math.max(0, offset),
        );
  }
  if (!output) throw Error("The audio track could not be read.");
  return output;
}
async function decode(blob: Blob): Promise<Source> {
  if (/^image\/(png|jpeg|webp|avif|gif)$/i.test(blob.type)) {
    const url = URL.createObjectURL(blob);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      return { image, zero: 0, first: 0, frames: 0 };
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  const input = new Input({
    source: new BlobSource(blob),
    formats: [MP4, QTFF, WEBM, MATROSKA, WAVE, MP3, FLAC, OGG, ADTS],
  });
  try {
    const v = await input.getPrimaryVideoTrack(),
      a = await input.getPrimaryAudioTrack();
    if (!v && !a) throw Error("Choose a video, photo or sound file.");
    if (v && !(await v.canDecode()))
      throw Error("Unsupported video codec. Try an H.264 MP4 or VP8 WebM.");
    if (a && !(await a.canDecode()))
      throw Error("Unsupported sound codec. Try AAC, Opus or WAV.");
    const tracks = v && a ? [v, a] : [v ?? a!];
    const zero = Math.max(0, await input.getFirstTimestamp(tracks));
    // AAC packets often have trailing padding. The final picture determines
    // the cut when both tracks are present, avoiding a phantom extra frame.
    const length = (await input.computeDuration(v ? [v] : tracks)) - zero;
    if (!Number.isFinite(length) || length <= 0 || length > limit / FPS + 0.001)
      throw Error("Choose a clip up to five minutes long.");
    const source: Source = {
      input,
      zero,
      first: v ? await v.getFirstTimestamp() : 0,
      frames: Math.max(1, Math.round(length * FPS)),
    };
    if (v) {
      const w = await v.getDisplayWidth(),
        h = await v.getDisplayHeight();
      const scale = Math.min(1, 1920 / Math.max(w, h));
      source.sink = new CanvasSink(v, {
        width: Math.max(1, Math.round(w * scale)),
        height: Math.max(1, Math.round(h * scale)),
        fit: "fill",
        poolSize: 3,
      });
    }
    if (a) source.audio = await decodeAudio(a, zero, length);
    return source;
  } catch (e) {
    input.dispose();
    throw e;
  }
}
function waveform(buffer: AudioBuffer) {
  const peaks: number[] = [],
    data = buffer.getChannelData(0),
    step = Math.max(1, Math.ceil(data.length / 640));
  for (let i = 0; i < data.length; i += step) {
    let peak = 0;
    for (let j = i; j < Math.min(data.length, i + step); j++)
      peak = Math.max(peak, Math.abs(data[j]));
    peaks.push(Math.round(peak * 1000) / 1000);
  }
  return peaks;
}
export class MediaStore {
  sources = new Map<string, Promise<Source>>();
  async add(file: File) {
    if (!file.size || file.size > MAX)
      throw Error("Choose a non-empty file under 96 MB.");
    const item = await decode(file);
    try {
      const kind = item.image ? "photo" : item.sink ? "video" : "audio";
      const supplied = file.type.split(";")[0];
      const type = /^(image|audio|video)\//.test(supplied)
        ? supplied
        : item.sink
          ? "video/mp4"
          : "audio/mpeg";
      if (!/^(audio|image|video)\/[a-z0-9_.+-]+$/i.test(type))
        throw Error("Choose a supported media file.");
      const a: MovieAsset = {
        id: uid(),
        name: file.name,
        src: await dataURL(file.slice(0, file.size, type)),
        kind,
        frames: item.frames,
        sound: !!item.audio,
      };
      if (item.audio) a.peaks = waveform(item.audio);
      const image =
        item.image ??
        (await item.sink?.getCanvas(Math.max(item.first, item.zero)))?.canvas;
      if (image) {
        const c = document.createElement("canvas");
        c.width = 144;
        c.height = 82;
        const f = Math.max(144 / image.width, 82 / image.height);
        c.getContext("2d")!.drawImage(
          image,
          (144 - image.width * f) / 2,
          (82 - image.height * f) / 2,
          image.width * f,
          image.height * f,
        );
        a.thumb = c.toDataURL("image/jpeg", 0.7);
      }
      this.sources.set(a.id, Promise.resolve(item));
      return a;
    } catch (error) {
      item.input?.dispose();
      throw error;
    }
  }
  load(asset: MovieAsset) {
    if (!this.sources.has(asset.id)) {
      const request = fetch(asset.src)
        .then((r) => r.blob())
        .then(decode);
      this.sources.set(asset.id, request);
    }
    return this.sources.get(asset.id)!;
  }
  retain(assets: MovieAsset[]) {
    for (const [id, entry] of this.sources)
      if (!assets.some((a) => a.id === id)) {
        this.sources.delete(id);
        void entry.then(
          (m) => m.input?.dispose(),
          () => {},
        );
      }
  }
}
export class Frames {
  private cursors = new Map<Clip, Cursor>();
  constructor(private store: MediaStore) {}
  stop(c?: Clip) {
    for (const [key, cur] of this.cursors)
      if (!c || key === c) {
        this.cursors.delete(key);
        void cur.iterator.return().catch(() => {});
      }
  }
  async frame(a: MovieAsset, c: Clip, f: number) {
    const media = await this.store.load(a);
    if (media.image) return media.image;
    if (!media.sink) throw Error("Missing video track in " + a.name);
    let cursor = this.cursors.get(c);
    if (!cursor || cursor.next > f || cursor.next + 5 < f) {
      this.stop(c);
      function* times() {
        for (let i = f; i < c.start + c.length; i++)
          yield Math.max(media.first, media.zero + seconds(c, i) + 0.000001);
      }
      cursor = { next: f, iterator: media.sink.canvasesAtTimestamps(times()) };
      this.cursors.set(c, cursor);
    }
    while (cursor.next <= f) {
      const result = await cursor.iterator.next();
      if (result.done || !result.value)
        throw Error("Could not read a frame from " + a.name);
      if (cursor.next++ === f) return result.value.canvas;
    }
    throw Error("A video frame was skipped.");
  }
}
export function audible(m: Movie) {
  const all = m.clips.filter(
    (c) => !c.hidden && !c.frozen && !c.silent && assetOf(m, c)?.sound,
  );
  const solo = all.some((c) => c.solo);
  return all.filter(
    (c) =>
      (!solo || c.solo) &&
      !c.muted &&
      (c.levels?.length ? c.levels.some((k) => k.gain > 0) : c.volume > 0),
  );
}
// Reuse identical envelopes, source offsets and rates for live and offline audio.
export async function schedule(
  ctx: BaseAudioContext,
  m: Movie,
  store: MediaStore,
  at: number,
) {
  const clips = audible(m).filter((c) => c.start + c.length > at);
  const media = await Promise.all(clips.map((c) => store.load(assetOf(m, c)!)));
  const when =
    ctx.currentTime + (ctx instanceof OfflineAudioContext ? 0 : 0.05);
  const nodes = media.map(({ audio }, i) => {
    const c = clips[i];
    if (!audio) throw Error("Missing audio in " + c.name);
    const node = ctx.createBufferSource(),
      gain = ctx.createGain();
    node.buffer = audio;
    node.playbackRate.value = c.rate;
    node.connect(gain);
    gain.connect(ctx.destination);
    const first = Math.max(at, c.start),
      start = when + (first - at) / FPS;
    const len = c.start + c.length - first;
    const envelope = new Float32Array(len + 1);
    for (let j = 0; j <= len; j++)
      envelope[j] =
        gainAt(c, first - c.start + j) * fade(c, first - c.start + j);
    gain.gain.setValueCurveAtTime(envelope, start, len / FPS);
    node.start(start, seconds(c, first));
    node.stop(start + len / FPS);
    return node;
  });
  return {
    when,
    stop: () =>
      nodes.forEach((n) => {
        n.disconnect();
        n.stop();
      }),
  };
}

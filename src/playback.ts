import { useEffect, useRef, useState } from "react";
import type { Page } from "./editor";
import { FPS, type Movie } from "./movie-types";
import { clamp, duration } from "./sequence";
import { MediaStore, schedule } from "./movie-media";
import { Compositor, sizeFor } from "./movie-render";

// Only one decode may advance a given frame iterator. Coalesce pointer scrubs
// and display complete frames so a slow seek cannot overwrite a newer one.
export function usePlayback(
  m: Movie,
  pages: Page[],
  store: MediaStore,
  toast: (s: string) => void,
) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const queue = useRef<((frame: number) => void) | null>(null);
  const [time, T] = useState(0),
    [playing, P] = useState(false);
  const sound = useRef<AudioContext | null>(null),
    stop = useRef<(() => void) | null>(null);
  const generation = useRef(0),
    raf = useRef(0),
    head = useRef(0);
  const size = sizeFor(m, 960);
  const length = duration(m);
  const latest = useRef(m);
  latest.current = m;
  function pause() {
    generation.current++;
    stop.current?.();
    stop.current = null;
    cancelAnimationFrame(raf.current);
    P(false);
  }
  function move(f: number) {
    const n = clamp(
      Math.round(f),
      0,
      Math.max(0, duration(latest.current) - 1),
    );
    head.current = n;
    T(n);
    queue.current?.(n);
  }
  function seek(f: number) {
    pause();
    move(f);
  }
  async function play() {
    if (playing) {
      pause();
      return;
    }
    if (!length) return;
    const key = ++generation.current;
    P(true);
    try {
      const ctx = (sound.current ??= new AudioContext());
      await ctx.resume();
      const start = head.current >= length - 1 ? 0 : head.current;
      move(start);
      const playback = await schedule(ctx, m, store, start);
      if (key !== generation.current) {
        playback.stop();
        return;
      }
      stop.current = playback.stop;
      function tick() {
        if (key !== generation.current) return;
        const next =
          start +
          Math.max(0, Math.floor((ctx.currentTime - playback.when) * FPS));
        if (next >= length) {
          pause();
          move(length - 1);
          return;
        }
        if (next !== head.current) move(next);
        raf.current = requestAnimationFrame(tick);
      }
      tick();
    } catch (e) {
      pause();
      toast(String(e));
    }
  }
  useEffect(() => {
    const { width, height } = size;
    const painter = new Compositor(store, pages, width, height);
    const buffer = document.createElement("canvas");
    buffer.width = width;
    buffer.height = height;
    let frame: number | undefined,
      running = false,
      live = true;
    queue.current = async (n) => {
      frame = n;
      if (running) return;
      running = true;
      try {
        while (frame !== undefined && live) {
          const f = frame,
            project = latest.current;
          frame = undefined;
          await painter.paint(buffer, project, f);
          if (live && canvas.current && project === latest.current)
            canvas.current.getContext("2d")!.drawImage(buffer, 0, 0);
        }
      } catch (e) {
        if (live) {
          pause();
          toast(String(e));
        }
      } finally {
        running = false;
      }
    };
    return () => {
      live = false;
      painter.dispose();
      queue.current = null;
    };
  }, [size.width, size.height, pages, store]);
  useEffect(() => {
    seek(head.current);
    store.retain(m.assets);
  }, [m, pages]);
  useEffect(
    () => () => {
      pause();
      store.retain([]);
      void sound.current?.close();
    },
    [],
  );
  return { canvas, time, playing, play, seek, pause, size };
}

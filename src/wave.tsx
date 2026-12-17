import { useRef, useEffect } from "react";
import { Activity } from "lucide-react";
import type { Note } from "./project";

type Wave = NonNullable<Note["wave"]>;
export function waveGraph(
  { frequency, amplitude }: Wave,
  c = document.createElement("canvas"),
) {
  c.width = 1200;
  c.height = 390;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#191932";
  ctx.fillRect(0, 0, 1200, 390);
  ctx.font = "500 21px Inter, sans-serif";
  ctx.lineWidth = 2;
  for (let i = 0; i <= 10; i++) {
    const x = 60 + 108 * i;
    ctx.strokeStyle = "#353654";
    ctx.beginPath();
    ctx.moveTo(x, 36);
    ctx.lineTo(x, 324);
    ctx.stroke();
    ctx.fillStyle = "#ced0e8";
    ctx.textAlign = "center";
    ctx.fillText(i + (i === 10 ? " ms" : ""), x, 360);
  }
  ctx.strokeStyle = "#75779d";
  ctx.beginPath();
  ctx.moveTo(60, 180);
  ctx.lineTo(1140, 180);
  ctx.stroke();
  const gradient = ctx.createLinearGradient(60, 0, 1140, 0);
  gradient.addColorStop(0, "#be9aff");
  gradient.addColorStop(1, "#7befdf");
  ctx.lineJoin = "round";
  ctx.strokeStyle = gradient;
  ctx.lineWidth = 6;
  ctx.beginPath();
  for (let i = 0; i <= 1080; i++)
    ctx.lineTo(
      60 + i,
      180 - 136 * amplitude * Math.sin((2 * Math.PI * frequency * i) / 108000),
    );
  ctx.stroke();
  return c;
}
export function WaveLab({
  wave,
  change,
}: {
  wave: Wave;
  change: (v: Partial<Note>) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    waveGraph(wave, ref.current!);
  }, [wave]);
  return (
    <div className="waveLab">
      <div className="row">
        <Activity size={16} />
        Sine wave
        <span className="grow" />
        {Number((1000 / wave.frequency).toFixed(2))} ms per cycle
      </div>
      <canvas
        ref={ref}
        role="img"
        aria-label={wave.frequency / 100 + " cycles in ten milliseconds"}
      />
      <div className="row">
        <label>
          Frequency · {wave.frequency} Hz
          <input
            type="range"
            min={50}
            max={800}
            step={10}
            value={wave.frequency}
            onChange={(e) =>
              change({ wave: { ...wave, frequency: +e.target.value } })
            }
          />
        </label>
        <label>
          Amplitude · {Math.round(wave.amplitude * 100)}%
          <input
            type="range"
            min={0.05}
            max={1}
            step={0.05}
            value={wave.amplitude}
            onChange={(e) =>
              change({ wave: { ...wave, amplitude: +e.target.value } })
            }
          />
        </label>
      </div>
    </div>
  );
}

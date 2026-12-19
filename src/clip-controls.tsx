import { Diamond } from "lucide-react";
import {
  type Clip,
  FPS,
  type Movie,
  type Motion,
  type Pose,
} from "./movie-types";
import {
  assetOf,
  clamp,
  gainAt,
  clock,
  motions,
  pose,
  poseOf,
  limit,
} from "./sequence";
import type { Page } from "./editor";
import { Slider } from "./controls";
import { useState } from "react";
export function Seconds({
  label,
  value,
  set,
  max = limit,
  min = 0,
}: {
  label: string;
  value: number;
  set: (n: number) => void;
  max?: number;
  min?: number;
}) {
  return (
    <label className="mvTime">
      {label}
      <input
        key={value}
        type="number"
        step={1 / FPS}
        min={min / FPS}
        max={max / FPS}
        defaultValue={+(value / FPS).toFixed(3)}
        onBlur={(e) => {
          const val =
            e.target.value === ""
              ? value
              : clamp(Math.round(Number(e.target.value) * FPS), min, max);
          e.target.value = String(+(val / FPS).toFixed(3));
          if (val !== value) set(val);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
    </label>
  );
}
type Props = {
  m: Movie;
  c: Clip;
  time: number;
  seek: (frame: number) => void;
  edit: (data: Partial<Clip>, key?: string) => void;
  detach: () => void;
  pages: Page[];
  overlay: () => void;
  replace: () => void;
};
export function ClipControls({
  m,
  c,
  time,
  seek,
  edit,
  detach,
  pages,
  overlay,
  replace,
}: Props) {
  const a = assetOf(m, c);
  const n = clamp(time - c.start, 0, c.length - 1);
  const key = c.keys.find((k) => k.frame === n);
  const current = pose(c, n, false);
  const hasSound = a?.sound && !c.silent && !c.frozen;
  const volume = gainAt(c, n);
  const hasLevel = c.levels?.some((k) => k.frame === n);
  function level(gain: number, add = false) {
    if (!add && !c.levels?.length) edit({ volume: gain }, "volume");
    else
      edit(
        {
          levels: [
            ...(c.levels ?? []).filter((k) => k.frame !== n),
            { frame: n, gain },
          ].sort((a, b) => a.frame - b.frame),
        },
        "gain" + n,
      );
  }
  const visual = c.kind !== "audio";
  const page = pages.find((p) => p.id === c.page);
  const [layer, L] = useState("");
  const items = (page?.json?.objects ?? []) as Record<string, any>[];
  const itemId =
    items.find((o) => o.uid === layer)?.uid ?? items[0]?.uid ?? "0";
  const config = c.layers?.[itemId] ?? {
    motion: "Still",
    start: 0,
    end: c.length,
    hidden: false,
  };
  function updateLayer(ch: Partial<typeof config>) {
    edit({ layers: { ...c.layers, [itemId]: { ...config, ...ch } } });
  }
  function setPose(p: Partial<Pose>, force = false) {
    if (!c.keys.length && !force) edit(p, Object.keys(p)[0]);
    else
      edit(
        {
          keys: [
            ...c.keys.filter((k) => k.frame !== n),
            { ...current, ...p, frame: n },
          ].sort((a, b) => a.frame - b.frame),
        },
        "frame" + n + Object.keys(p)[0],
      );
  }
  const named = c.kind === "caption" || c.kind === "title";
  return (
    <div className="mvStack">
      <div className="mvHeading">
        <strong>{c.name}</strong>
        <small>{c.kind}</small>
      </div>
      {c.locked ? (
        <p>Unlock this clip in the timeline toolbar to edit it.</p>
      ) : (
        <>
          {named && (
            <>
              <textarea
                rows={3}
                aria-label="Clip text"
                maxLength={2048}
                value={c.text ?? ""}
                onChange={(e) =>
                  edit(
                    {
                      text: e.target.value,
                      name: e.target.value.slice(0, 36) || "Text",
                    },
                    "text",
                  )
                }
              />
              <div className="row">
                <input
                  type="color"
                  aria-label="Text colour"
                  value={c.color ?? "#ffffff"}
                  onChange={(e) => edit({ color: e.target.value }, "color")}
                />
                <label className="row">
                  <input
                    type="checkbox"
                    checked={!!c.background}
                    onChange={(e) =>
                      edit({
                        background: e.target.checked ? "#15151a" : undefined,
                      })
                    }
                  />
                  Background
                </label>
                {c.background && (
                  <input
                    type="color"
                    aria-label="Text background"
                    value={c.background}
                    onChange={(e) => edit({ background: e.target.value }, "bg")}
                  />
                )}
              </div>
              <Slider
                title="Type size"
                min={1}
                max={35}
                value={c.size ?? 5}
                set={(size) => edit({ size }, "size")}
                suffix="%"
              />
            </>
          )}
          <div className="mvPair">
            {c.lane !== 0 ? (
              <Seconds
                label="Start (s)"
                value={c.start}
                set={(start) => edit({ start })}
              />
            ) : (
              <div className="mvTime">
                Starts at<strong>{clock(c.start)}</strong>
              </div>
            )}
            <Seconds
              label="Duration (s)"
              min={1}
              value={c.length}
              set={(length) => edit({ length })}
            />
          </div>
          {a && (
            <button className="outline wide" onClick={replace}>
              Replace media
            </button>
          )}
          {c.kind === "video" && (
            <button
              className="outline"
              onClick={() =>
                edit(
                  c.frozen
                    ? { frozen: false, holdFrame: undefined }
                    : {
                        frozen: true,
                        holdFrame: Math.min(
                          (a?.frames || 1) - 1,
                          Math.round(c.offset + n * c.rate),
                        ),
                      },
                )
              }
            >
              {c.frozen
                ? "Resume motion from frame"
                : "Freeze on current frame"}
            </button>
          )}
          {!!a?.frames && !c.frozen && (
            <>
              <label className="mvRow">
                Speed
                <select
                  value={c.rate}
                  onChange={(e) => {
                    const rate = Number(e.target.value);
                    edit({
                      rate,
                      length: Math.max(
                        1,
                        Math.round((c.length * c.rate) / rate),
                      ),
                    });
                  }}
                >
                  {[0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4].map((v) => (
                    <option value={v} key={v}>
                      {v}×
                    </option>
                  ))}
                </select>
              </label>
              <Slider
                title="Slip source"
                value={c.offset}
                max={Math.max(0, a.frames - Math.round(c.length * c.rate))}
                set={(offset) => edit({ offset }, "slip")}
                suffix="f"
              />
            </>
          )}
          {hasSound && (
            <>
              <div className="mvHeading">
                <strong>Sound</strong>
                <button
                  className={c.muted ? "chosen" : ""}
                  onClick={() => edit({ muted: !c.muted })}
                >
                  {c.muted ? "Unmute" : "Mute"}
                </button>
              </div>
              <Slider
                title="Volume"
                max={200}
                value={Math.round(volume * 100)}
                set={(v) => level(v / 100)}
                suffix="%"
              />
              <div className="mvRow">
                <button
                  className={c.solo ? "chosen" : "outline"}
                  onClick={() => edit({ solo: !c.solo })}
                >
                  Solo
                </button>
                <button
                  className="outline"
                  onClick={() =>
                    hasLevel
                      ? edit({
                          levels: c.levels?.filter((k) => k.frame !== n),
                          volume,
                        })
                      : level(volume, true)
                  }
                >
                  <Diamond size={13} />
                  {hasLevel ? "Remove level" : "Add level"}
                </button>
              </div>
              {!!c.levels?.length && (
                <div className="mvKeys">
                  {c.levels.map((k) => (
                    <button
                      key={k.frame}
                      className={n === k.frame ? "chosen" : "outline"}
                      onClick={() => seek(c.start + k.frame)}
                    >
                      {clock(k.frame)} · {Math.round(k.gain * 100)}%
                    </button>
                  ))}
                </div>
              )}
              {c.kind === "video" && (
                <button className="outline" onClick={detach}>
                  Detach audio
                </button>
              )}
            </>
          )}
          <div className="mvPair">
            <Seconds
              label="Fade in (s)"
              max={c.length}
              value={c.fadeIn}
              set={(fadeIn) => edit({ fadeIn })}
            />
            <Seconds
              label="Fade out (s)"
              max={c.length}
              value={c.fadeOut}
              set={(fadeOut) => edit({ fadeOut })}
            />
          </div>
          {visual && (
            <>
              {c.lane === 0 && c.start > 0 && (
                <>
                  <label className="mvRow">
                    Transition
                    <select
                      value={c.transition ?? ""}
                      onChange={(e) =>
                        edit({
                          transition:
                            (e.target.value as Clip["transition"]) || undefined,
                          overlap: c.overlap || 12,
                        })
                      }
                    >
                      <option value="">Cut</option>
                      <option>Dissolve</option>
                      <option>Wipe</option>
                      <option>Dip</option>
                    </select>
                  </label>
                  {c.transition && (
                    <Slider
                      title="Overlap"
                      max={Math.min(90, Math.floor(c.length / 2))}
                      value={c.overlap ?? 0}
                      suffix="f"
                      set={(overlap) => edit({ overlap }, "overlap")}
                    />
                  )}
                </>
              )}
              {!named && (
                <div className="mvRow">
                  <button className="outline" onClick={overlay}>
                    {c.lane ? "Move to main" : "Make overlay"}
                  </button>
                  <select
                    aria-label="Fit media"
                    value={c.fit}
                    onChange={(e) =>
                      edit({ fit: e.target.value as Clip["fit"] })
                    }
                  >
                    <option value="contain">Fit</option>
                    <option value="cover">Fill</option>
                  </select>
                </div>
              )}
              {!named && (
                <div className="mvPair">
                  <label className="mvTime">
                    Filter
                    <select
                      aria-label="Clip filter"
                      value={c.filter ?? "Original"}
                      onChange={(e) =>
                        edit({ filter: e.target.value as Clip["filter"] })
                      }
                    >
                      {[
                        "Original",
                        "Monochrome",
                        "Amber",
                        "Vivid",
                        "Cool",
                        "Soft",
                      ].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                  <label className="mvTime">
                    Mask
                    <select
                      aria-label="Clip mask"
                      value={c.mask ?? "None"}
                      onChange={(e) =>
                        edit({ mask: e.target.value as Clip["mask"] })
                      }
                    >
                      {["None", "Circle", "Arch", "Rounded"].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                </div>
              )}
              <label className="mvRow">
                Animation
                <select
                  value={c.motion}
                  onChange={(e) => edit({ motion: e.target.value as Motion })}
                >
                  {motions.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <div className="mvHeading">
                <strong>Transform</strong>
                <button
                  className={key ? "chosen" : "outline"}
                  onClick={() =>
                    key
                      ? edit({
                          keys: c.keys.filter((k) => k !== key),
                          ...(c.keys.length === 1 ? poseOf(key) : {}),
                        })
                      : setPose({}, true)
                  }
                >
                  <Diamond size={13} fill={key ? "currentColor" : "none"} />
                  {key ? "Remove key" : "Add key"}
                </button>
              </div>
              {!!c.keys.length && (
                <div className="mvKeys">
                  {c.keys.map((k) => (
                    <button
                      key={k.frame}
                      className={k === key ? "chosen" : "outline"}
                      onClick={() => seek(c.start + k.frame)}
                    >
                      {clock(k.frame)}
                    </button>
                  ))}
                </div>
              )}
              <p>
                Drag in the preview to position this clip. Add keys at different
                times to animate the change.
              </p>
              <Slider
                title="Zoom"
                min={5}
                max={400}
                value={Math.round(current.zoom * 100)}
                suffix="%"
                set={(v) => setPose({ zoom: v / 100 })}
              />
              <Slider
                title="Horizontal"
                min={-100}
                max={100}
                value={Math.round(current.x * 100)}
                suffix="%"
                set={(v) => setPose({ x: v / 100 })}
              />
              <Slider
                title="Vertical"
                min={-100}
                max={100}
                value={Math.round(current.y * 100)}
                suffix="%"
                set={(v) => setPose({ y: v / 100 })}
              />
              <Slider
                title="Rotate"
                min={-360}
                max={360}
                value={Math.round(current.angle)}
                suffix="°"
                set={(angle) => setPose({ angle })}
              />
              <Slider
                title="Opacity"
                value={Math.round(current.opacity * 100)}
                suffix="%"
                set={(v) => setPose({ opacity: v / 100 })}
              />
              {c.kind === "page" && (
                <>
                  <strong>Design layers</strong>
                  <select
                    aria-label="Linked page"
                    value={c.page}
                    onChange={(e) =>
                      edit({
                        page: e.target.value,
                        layers: undefined,
                        name:
                          pages.find((p) => p.id === e.target.value)?.name ||
                          "Page",
                      })
                    }
                  >
                    {!page && (
                      <option value={c.page}>Choose a replacement</option>
                    )}
                    {pages.map((p, i) => (
                      <option key={p.id} value={p.id}>
                        {i + 1} · {p.name || "Page"}
                      </option>
                    ))}
                  </select>
                  {!!items.length && (
                    <>
                      <select
                        aria-label="Layer to animate"
                        value={itemId}
                        onChange={(e) => L(e.target.value)}
                      >
                        {items.map((o, i) => (
                          <option key={i} value={o.uid ?? String(i)}>
                            {i + 1} ·{" "}
                            {String(o.text || o.name || o.type).slice(0, 30)}
                          </option>
                        ))}
                      </select>
                      <label className="mvRow">
                        Layer motion
                        <select
                          value={config.motion}
                          onChange={(e) =>
                            updateLayer({ motion: e.target.value as Motion })
                          }
                        >
                          {motions.map((x) => (
                            <option key={x}>{x}</option>
                          ))}
                        </select>
                      </label>
                      <div className="mvPair">
                        <Seconds
                          label="In (s)"
                          value={config.start}
                          max={config.end - 1}
                          set={(start) => updateLayer({ start })}
                        />
                        <Seconds
                          label="Out (s)"
                          value={config.end}
                          min={config.start + 1}
                          max={c.length}
                          set={(end) => updateLayer({ end })}
                        />
                      </div>
                      <label className="row">
                        <input
                          type="checkbox"
                          checked={config.hidden}
                          onChange={(e) =>
                            updateLayer({ hidden: e.target.checked })
                          }
                        />
                        Hide layer in this scene
                      </label>
                    </>
                  )}
                </>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

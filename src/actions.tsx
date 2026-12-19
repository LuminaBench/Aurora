import { useEffect, useState } from "react";
import { Copy } from "lucide-react";
import {
  FabricImage,
  IText,
  Group,
  Rect,
  Ellipse,
  ActiveSelection,
} from "fabric";
import { Editor, Layer, isComponent } from "./editor";
import { Dialog, Options, Slider } from "./controls";
import { checkpoint } from "./recovery";

export function distribute(ed: Editor, vertical: boolean) {
  const a = ed.c.getActiveObjects();
  if (a.length < 3) return;
  ed.c.discardActiveObject();
  const pos = vertical ? "top" : "left",
    size = vertical ? "height" : "width";
  a.sort((a, b) => a.getBoundingRect()[pos] - b.getBoundingRect()[pos]);
  const first = a[0].getBoundingRect(),
    last = a.at(-1)!.getBoundingRect();
  const gap =
    (last[pos] +
      last[size] -
      first[pos] -
      a.reduce((s, o) => s + o.getBoundingRect()[size], 0)) /
    (a.length - 1);
  let p = first[pos];
  for (const o of a) {
    const b = o.getBoundingRect();
    o[pos] += p - b[pos];
    o.setCoords();
    p += gap + b[size];
  }
  ed.select(a);
  ed.commit();
}
export function Inspector({ ed }: { ed: Editor }) {
  const a = ed.active;
  if (!a)
    return (
      <>
        <p>
          Select a layer to change its dimensions or use the canvas tools below.
        </p>
        <button
          className="outline"
          onClick={() => {
            ed.guidesOn = !ed.guidesOn;
            ed.tick();
          }}
        >
          {ed.guidesOn ? "Hide" : "Show"} rulers &amp; guides
        </button>
      </>
    );
  const box = a.getBoundingRect();
  return (
    <>
      <input
        key={a.uid || "selection"}
        defaultValue={a.name || a.type}
        aria-label="Layer name"
        onBlur={(e) => {
          if (e.target.value !== a.name) ed.update({ name: e.target.value });
        }}
      />
      <div className="fieldGrid">
        {["X", "Y", "Width", "Height", "Angle", "Opacity"].map((k, i) => {
          const v =
            Math.round(
              [
                box.left,
                box.top,
                a.getScaledWidth(),
                a.getScaledHeight(),
                a.angle,
                a.opacity * 100,
              ][i] * 10,
            ) / 10;
          return (
            <label key={k}>
              {k}
              <input
                type="number"
                key={v}
                defaultValue={v}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                }}
                onBlur={(e) => {
                  const val = Number(e.target.value);
                  if (v === val || !isFinite(val) || Math.abs(val) > 20000)
                    return;
                  if (i < 2)
                    ed.update(
                      i
                        ? { top: a.top + val - box.top }
                        : { left: a.left + val - box.left },
                    );
                  else if (i < 4 && val > 0)
                    ed.update(
                      i === 2
                        ? { scaleX: (a.scaleX * val) / a.getScaledWidth() }
                        : { scaleY: (a.scaleY * val) / a.getScaledHeight() },
                    );
                  else if (i === 4) {
                    a.rotate(val);
                    ed.commit();
                  } else if (i === 5)
                    ed.update({ opacity: Math.max(0, Math.min(1, val / 100)) });
                }}
              />
            </label>
          );
        })}
      </div>
      {a instanceof ActiveSelection && (
        <>
          <h3>Distribute spacing</h3>
          <div className="row">
            {["Horizontal", "Vertical"].map((label, i) => (
              <button
                key={i}
                className="outline grow"
                disabled={a.size() < 3}
                onClick={() => distribute(ed, !!i)}
              >
                {label}
              </button>
            ))}
          </div>
        </>
      )}
      {a &&
        !isComponent(a) &&
        a instanceof Group &&
        !(a instanceof ActiveSelection) && (
          <>
            <h3>Inside group</h3>
            {a.getObjects().map((o: Layer, i) => (
              <button
                key={i}
                onClick={() => {
                  ed.group();
                  ed.select([o]);
                }}
              >
                {o.name || o.type} · Ungroup &amp; edit
              </button>
            ))}
          </>
        )}
      {a instanceof IText && (
        <>
          <Slider
            title="Font weight"
            min={100}
            max={900}
            step={50}
            value={Number(a.fontWeight) || 400}
            set={(fontWeight) => ed.update({ fontWeight }, a)}
          />
          <p>Continuous weights are available on variable fonts.</p>
        </>
      )}
      {a instanceof FabricImage && (
        <>
          <h3>Mask</h3>
          <Options
            items={["None", "Oval", "Rounded"]}
            value={
              !a.clipPath
                ? "None"
                : a.clipPath instanceof Ellipse
                  ? "Oval"
                  : "Rounded"
            }
            set={(s) =>
              ed.update({
                clipPath:
                  s === "None"
                    ? undefined
                    : s === "Oval"
                      ? new Ellipse({ rx: a.width / 2, ry: a.height / 2 })
                      : new Rect({
                          width: a.width,
                          height: a.height,
                          rx: a.width * 0.1,
                          ry: a.width * 0.1,
                        }),
              })
            }
          />
          <button
            className="outline"
            onClick={() =>
              ed.run(async () => {
                const el = a.getElement() as HTMLImageElement,
                  c = document.createElement("canvas");
                c.width = a.getOriginalSize().width;
                c.height = a.getOriginalSize().height;
                const ctx = c.getContext("2d")!;
                ctx.drawImage(el, 0, 0);
                const data = ctx.getImageData(0, 0, c.width, c.height),
                  p = data.data;
                const [r, g, b] = p.slice(0, 3);
                for (let i = 0; i < p.length; i += 4) {
                  const d = Math.hypot(p[i] - r, p[i + 1] - g, p[i + 2] - b);
                  p[i + 3] *= Math.min(1, Math.max(0, (d - 22) / 36));
                }
                ctx.putImageData(data, 0, 0);
                const src = c.toDataURL();
                const img = await FabricImage.fromURL(src);
                a.setElement(img.getElement());
                ed.commit();
              })
            }
          >
            Remove flat background
          </button>
          <p>Uses the top-left pixel as a colour key. Undo to restore.</p>
        </>
      )}
      <button className="outline" onClick={() => ed.copyImage(true)}>
        <Copy size={15} />
        Copy selection as PNG
      </button>
      <button
        className="outline"
        onClick={() => {
          ed.guidesOn = !ed.guidesOn;
          ed.tick();
        }}
      >
        {ed.guidesOn ? "Hide" : "Show"} rulers &amp; guides
      </button>
    </>
  );
}

export function Recovery({ ed, close }: { ed: Editor; close: () => void }) {
  const [data, D] = useState<string>();
  const [message, report] = useState("No recovery copy saved yet.");
  useEffect(() => {
    checkpoint("read")
      .then(D)
      .catch(() => report("Browser storage unavailable"));
  }, []);
  return (
    <Dialog title="Local recovery" close={close}>
      <p>
        Aurora normally keeps your work in memory. Enable one automatic
        checkpoint for this session on this device. The latest edit replaces the
        previous checkpoint, including across tabs.
      </p>
      <label>
        <input
          type="checkbox"
          checked={ed.recovery}
          onChange={() => {
            ed.recovery = !ed.recovery;
            ed.mark();
          }}
        />{" "}
        Save a recovery copy in this browser
      </label>
      <p aria-live="polite">
        {data
          ? "Recovery copy · " +
            (new Blob([data]).size / 1e6).toFixed(2) +
            " MB"
          : message}
      </p>
      <button
        className="primary"
        disabled={!data}
        onClick={() => {
          if (!data) return;
          close();
          ed.run(async () => {
            await ed.open(new File([data], "recovered.aurora"));
            ed.mark();
          });
        }}
      >
        Restore copy
      </button>
      <button
        className="outline"
        onClick={() => {
          ed.recovery = false;
          ed.mark();
          checkpoint("clear").then(() => {
            D(undefined);
            report("Recovery copy deleted");
          });
        }}
      >
        Disable and delete recovery copy
      </button>
    </Dialog>
  );
}

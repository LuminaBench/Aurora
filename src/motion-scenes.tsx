import { useEffect, useState } from "react";
import {
  compose,
  preview,
  templateSize,
  templates,
  type Template,
} from "./library";
import { uid } from "./project";
import { createClip } from "./sequence";
import type { Page, Layer } from "./editor";
import type { Clip, Motion } from "./movie-types";
import { IText } from "fabric";
const scenes = [
  "Afterglow",
  "Night shift",
  "Sound check",
  "Orbit launch",
  "Alpine",
  "Daybreak",
  "Fieldwork",
  "Everyday colour",
];
export function MotionScenes({ add }: { add: (p: Page, c: Clip) => void }) {
  const [images, I] = useState<Record<string, string>>({});
  const [error, E] = useState(""),
    [working, W] = useState(false);
  useEffect(() => {
    let live = true;
    void (async () => {
      for (const name of scenes) {
        if (!live) break;
        const template = templates.find((t) => t[0] === name)!;
        try {
          const src = await preview(template);
          if (live) I((prev) => ({ ...prev, [name]: src }));
        } catch {
          continue;
        }
      }
    })();
    return () => {
      live = false;
    };
  }, []);
  async function append(name: string) {
    W(true);
    E("");
    try {
      const template = templates.find((t) => t[0] === name) as Template;
      const [w, h] = templateSize(template),
        items = (await compose(template)) as Layer[];
      const layers: NonNullable<Clip["layers"]> = {};
      const index = scenes.indexOf(name);
      const objects = items.map((item, i) => {
        const id = (item.uid = uid());
        const motion: Motion =
          item instanceof IText
            ? index % 2
              ? "Slide"
              : "Rise"
            : item.type === "image"
              ? "Pop"
              : i % 4 === 1
                ? "Rise"
                : "Still";
        if (motion !== "Still")
          layers[id] = {
            start: Math.min(26, 3 + i * 2),
            end: 150,
            hidden: false,
            motion,
          };
        const json = item.toObject();
        item.dispose();
        return json;
      });
      const p: Page = {
        id: uid(),
        name,
        w,
        h,
        json: { background: "#ffffff", objects },
        thumb: images[name],
      };
      add(
        p,
        createClip({ page: p.id, name, kind: "page", length: 150, layers }),
      );
    } catch (e) {
      E(String(e));
    } finally {
      W(false);
    }
  }
  return (
    <>
      <div className="mvHeading">
        <strong>Animated scenes</strong>
        <small>5 seconds</small>
      </div>
      <div className="mvPages">
        {scenes.map((name) => (
          <button
            key={name}
            onClick={() => void append(name)}
            disabled={working}
            aria-label={"Animate " + name}
          >
            <div>{images[name] && <img src={images[name]} />}</div>
            <span>{name}</span>
          </button>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
    </>
  );
}

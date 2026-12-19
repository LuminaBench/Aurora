import { TablesPanel } from "./tables";
import { Charts } from "./charts-panel";
import { Gallery } from "./home";
import { motifGroups } from "./motifs";
import { outline } from "./ink";
import { registerFont } from "./library";
import { dataURL } from "./editor";
import { Lasso, Pencil, PenTool } from "lucide-react";
import { useState, useEffect, useRef } from "react";
import {
  ImagePlus,
  Eye,
  EyeOff,
  Lock,
  LockOpen,
  Trash2,
  Plus,
  Pen,
  Highlighter,
  Eraser,
  PenLine,
  Type,
  Shapes,
  Image,
  Layers,
  GripVertical,
} from "lucide-react";
import { FabricImage, IText, Group } from "fabric";
import { shapes } from "./library";
import { Editor, Layer } from "./editor";
import {
  SearchBox,
  Fonts,
  Colors,
  Slider,
  Range,
  Icon,
  Options,
  Swatch,
} from "./controls";
type Props = { ed: Editor };
function Templates({ ed, newDesign }: { ed: Editor; newDesign: () => void }) {
  const [q, Q] = useState(""),
    [kind, K] = useState("All");
  return (
    <>
      <SearchBox q={q} set={Q} placeholder="Search templates" />
      <button className="wide outline" onClick={newDesign}>
        <Plus size={16} />
        Blank design
      </button>
      <Gallery {...{ ed, q, kind, K }} />
    </>
  );
}
const iconTopics: Record<string, string[]> = {
  Popular:
    "heart star check circle-check arrow-right sparkles download camera image mail phone map-pin globe search menu user settings calendar clock house bookmark sun moon pen bell shopping-cart message-circle play music link lock share-2".split(
      " ",
    ),
  Arrows: "arrow chevron move corner undo redo turn".split(" "),
  Media:
    "image film camera play pause music volume mic audio video monitor headphones podcast radio".split(
      " ",
    ),
  Work: "briefcase chart hand-coins wallet folder file notebook presentation calendar clipboard book building bank receipt".split(
    " ",
  ),
  Nature:
    "tree cloud sun moon leaf flower mountain sprout wind snow bird fish cat rabbit paw rain waves".split(
      " ",
    ),
  Social:
    "users user smile message mail phone share send heart thumb bell at-sign contact hashtag".split(
      " ",
    ),
};
const shapeNames = Object.keys(shapes);
const shapeGroups = Object.entries({
  "Basic shapes": shapeNames.slice(0, 8),
  "Lines & arrows": [...shapeNames.slice(8, 12), ...shapeNames.slice(24, 28)],
  Geometry: motifGroups.Geometry,
  Connectors: motifGroups.Connectors,
  "Labels & callouts": motifGroups["Labels & callouts"],
  Flowchart: motifGroups.Flowchart,
  "Symbols & frames": [
    ...shapeNames.slice(12, 24),
    ...shapeNames.slice(28, 32),
  ],
  "Stars & bursts": shapeNames
    .slice(32)
    .filter((k) => /^(Star|Burst) /.test(k)),
  Polygons: shapeNames.slice(32).filter((k) => k.startsWith("Polygon")),
  ...motifGroups,
});
let symbols: Record<string, string> = {};
function Elements({ ed, initialMode }: Props & { initialMode: string }) {
  const [style, Style] = useState("Solid"),
    [weight, W] = useState(4),
    [iconWeight, IconWeight] = useState(1.8),
    [topic, Topic] = useState("Popular"),
    hollow = style === "Hollow";
  const [mode, M] = useState(initialMode),
    [limit, N] = useState(80);
  useEffect(() => {
    if (!Object.keys(symbols).length)
      fetch("./icons.json")
        .then((r) => r.json())
        .then((v) => {
          symbols = v;
          ed.tick();
        })
        .catch(() => ed.toast("Could not load icons"));
  }, []);

  const [q, set] = useState(""),
    [color, C] = useState("#000000");
  const search = q.toLowerCase().trim();
  const query = search.replace(/\s+/g, "-");
  const groups = shapeGroups
    .map(([group, names]) => ({
      group,
      list: names.filter((name) =>
        (group + " " + name).toLowerCase().includes(search),
      ),
    }))
    .filter((g) => g.list.length);
  const ids = Object.keys(symbols);
  const matches =
    mode !== "Icons"
      ? []
      : query
        ? ids
            .filter((id) => id.includes(query))
            .sort(
              (a, b) =>
                Number(b.startsWith(query)) - Number(a.startsWith(query)) ||
                a.length - b.length,
            )
        : topic === "Popular"
          ? iconTopics.Popular.filter((id) => symbols[id])
          : topic === "All"
            ? ids
            : ids.filter((id) =>
                iconTopics[topic].some(
                  (word) => id.split("-").includes(word) || id.startsWith(word),
                ),
              );
  const icons = mode === "Icons";
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const panel = top.current?.closest(".panel");
    if (panel) panel.scrollTop = 0;
  }, [mode, q, topic]);
  const tabs = (
    <Options
      items={["Shapes", "Icons", "Tables"]}
      value={mode}
      set={(s) => {
        M(s);
        set("");
        N(80);
      }}
    />
  );
  if (mode === "Tables")
    return (
      <>
        <div className="elementTools" ref={top}>
          {tabs}
        </div>
        <TablesPanel ed={ed} />
      </>
    );
  return (
    <>
      <div className="elementTools" ref={top}>
        {tabs}
        <SearchBox
          {...{ q, set }}
          placeholder={
            mode === "Shapes"
              ? "Search shapes and lines"
              : "Search " +
                Object.keys(symbols).length.toLocaleString() +
                " icons"
          }
        />
        <div className="insertStyle">
          {icons ? (
            <b>Stroke weight</b>
          ) : (
            <Options items={["Solid", "Hollow"]} value={style} set={Style} />
          )}
          <label
            className="inlineWeight"
            title={
              icons
                ? "Icon weight"
                : hollow
                  ? "Outline width"
                  : "Choose Hollow to change width"
            }
          >
            <Range
              aria-label={icons ? "Icon weight" : "Outline width"}
              min={icons ? 0.75 : 1}
              max={icons ? 3.5 : 16}
              step={icons ? 0.05 : 1}
              disabled={!icons && !hollow}
              value={icons ? iconWeight : weight}
              onChange={(e) =>
                icons ? IconWeight(+e.target.value) : W(+e.target.value)
              }
            />
            <span>{icons ? iconWeight : hollow ? weight : "—"}</span>
          </label>
          <Swatch title="Insert colour" color={color} set={C} />
        </div>
      </div>
      {icons ? (
        <>
          <div className="filters iconFilters">
            {[...Object.keys(iconTopics), "All"].map((label) => (
              <button
                key={label}
                aria-pressed={!query && topic === label}
                className={!query && topic === label ? "chosen" : ""}
                onClick={() => {
                  set("");
                  Topic(label);
                  N(80);
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="shapes">
            {matches.slice(0, limit).map((id) => (
              <button
                title={id}
                aria-label={id}
                key={id}
                onClick={() => ed.addSymbol(id, symbols[id], color, iconWeight)}
              >
                <svg
                  viewBox="-2 -2 28 28"
                  strokeWidth={iconWeight}
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d={symbols[id]} />
                </svg>
              </button>
            ))}
          </div>
          {matches.length > limit ? (
            <button className="wide outline" onClick={() => N(limit + 100)}>
              Load more icons
            </button>
          ) : (
            !matches.length && <p>No icons match that search.</p>
          )}
          <p>
            Icons by{" "}
            <a href="./ICON-LICENSE.txt" target="_blank" rel="noreferrer">
              Lucide
            </a>
          </p>
        </>
      ) : (
        <>
          {!groups.length && <p>No shapes match that search.</p>}
          {groups.map(({ group, list }) => (
            <div key={group}>
              <h3>{group}</h3>
              <div className="shapes">
                {list.map((n) => (
                  <button
                    key={n}
                    title={n}
                    aria-label={n}
                    onClick={() => ed.addShape(n, color, hollow, weight)}
                  >
                    <svg viewBox="-8 -8 116 116">
                      <path
                        d={shapes[n]}
                        fill={hollow ? "none" : "currentColor"}
                        stroke={hollow ? "currentColor" : "none"}
                        strokeWidth={weight}
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </>
      )}
    </>
  );
}
function TextPanel({ ed }: Props) {
  const size = Math.min(ed.w, ed.h);
  return (
    <>
      <button
        className="wide primary"
        onClick={() => ed.addText("Your text", Math.round(size * 0.055))}
      >
        <Plus size={17} />
        Add text box
      </button>
      <div className="textpresets">
        {["Add a heading", "Add a subheading", "Add body text"].map((p, i) => (
          <button
            key={p}
            onClick={() =>
              ed.addText(
                p,
                Math.round(size * [0.1, 0.066, 0.038][i]),
                "Inter",
                [750, 600, 400][i],
              )
            }
          >
            {p}
          </button>
        ))}
      </div>
      <label className="importBtn">
        <Plus size={16} />
        Import font
        <input
          hidden
          type="file"
          accept=".woff,.woff2,.otf,.ttf"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            ed.run(async () => {
              const name =
                "Custom " +
                f.name
                  .replace(/\.[^.]+$/, "")
                  .replace(/[^a-zA-Z0-9 -]/g, " ")
                  .slice(0, 64);
              const src =
                "data:font/" +
                f.name.split(".").pop()!.toLowerCase() +
                ";base64," +
                (await dataURL(f)).split(",")[1];
              await registerFont(name, src);
              ed.patch({ fonts: { ...ed.suite.fonts, [name]: src } });
              ed.toast(name + " available in this project");
            });
            e.target.value = "";
          }}
        />
      </label>
      <h3>Font library</h3>
      <Fonts
        current={(ed.active as IText)?.fontFamily}
        pick={(f) =>
          ed.active instanceof IText
            ? ed.update({ fontFamily: f })
            : ed.addText("Your text", Math.round(size * 0.1), f, 400)
        }
      />
    </>
  );
}
function Draw({ ed }: Props) {
  return (
    <>
      <div className="brushes">
        {[Pen, PenLine, Highlighter, Eraser, Pencil, PenTool].map((I, i) => {
          const name = [
            "Pen",
            "Marker",
            "Highlighter",
            "Eraser",
            "Pencil",
            "Calligraphy",
          ][i];
          return (
            <button
              className={
                (
                  ed.tool === "Eraser"
                    ? i === 3
                    : ed.tool === "Draw" && ed.brush === name
                )
                  ? "chosen"
                  : ""
              }
              onClick={() => {
                if (name !== "Eraser") ed.brush = name;
                ed.setTool(i === 3 ? "Eraser" : "Draw");
              }}
              key={name}
            >
              <I size={21} />
              {name}
            </button>
          );
        })}
      </div>
      <Options
        items={
          ed.tool === "Eraser" ? ["Stroke", "Partial"] : ["Freehand", "Line"]
        }
        value={
          ed.tool === "Eraser"
            ? ed.partial
              ? "Partial"
              : "Stroke"
            : ed.lineMode
              ? "Line"
              : "Freehand"
        }
        set={(v) => {
          if (ed.tool === "Eraser") ed.partial = v === "Partial";
          else {
            ed.lineMode = v === "Line";
            ed.setTool("Draw");
          }
          ed.tick();
        }}
      />
      {ed.tool === "Eraser" ? (
        <>
          <Slider
            title="Eraser size"
            suffix=" px"
            disabled={!ed.partial}
            min={2}
            max={120}
            value={ed.thickness}
            set={(v) => {
              ed.thickness = v;
              ed.tick();
            }}
          />
          <p>
            {ed.partial
              ? "Erase part of a stroke. Older strokes erase as a whole."
              : "Touch a stroke to remove it. Choose Partial to erase a smaller area."}
          </p>
        </>
      ) : (
        <>
          <Slider
            title="Stroke width"
            min={1}
            max={160}
            suffix=" px"
            value={ed.thickness}
            set={(v) => {
              ed.thickness = v;
              ed.setTool("Draw");
            }}
          />
          <Slider
            title="Smoothing"
            disabled={ed.lineMode}
            min={0}
            max={0.95}
            step={0.05}
            value={ed.smoothing}
            set={(v) => {
              ed.smoothing = v;
              ed.tick();
            }}
          />
          <div className="row lineSnap">
            <b>Angle snap</b>
            <Options
              items={["Free", "15°", "45°"]}
              value={ed.angleStep ? ed.angleStep + "°" : "Free"}
              set={(v) => {
                ed.angleStep = parseInt(v) || 0;
                ed.tick();
              }}
            />
          </div>
          <label className="row">
            <input
              type="checkbox"
              disabled={ed.lineMode}
              checked={ed.straight}
              onChange={() => {
                ed.straight = !ed.straight;
                ed.tick();
              }}
            />{" "}
            Straighten near-lines
          </label>
          <p className="drawHint">
            {ed.lineMode ? (
              <>
                Hold <kbd>Shift</kbd> to draw at any angle without snapping to
                guides.
              </>
            ) : (
              <>
                Hold <kbd>Shift</kbd> for a line. Release for freehand. Hold{" "}
                <kbd>Alt</kbd> with Shift to ignore snaps.
              </>
            )}
          </p>
          <svg className="nib" viewBox="0 0 270 76" aria-label="Brush preview">
            <path
              fill={ed.ink}
              opacity={
                ed.brush === "Highlighter"
                  ? 0.36
                  : ed.brush === "Pencil"
                    ? 0.68
                    : 1
              }
              d={outline(
                Array.from({ length: 68 }, (_, i) => [
                  18 + i * 3.45,
                  ed.lineMode ? 38 : 38 + Math.sin(i / 9) * 16,
                  ed.brush === "Pen"
                    ? 0.5
                    : 0.1 + Math.sin((i / 68) * Math.PI) * 0.87,
                ]),
                Math.min(ed.thickness, 33),
                ed.brush,
                ed.smoothing,
              )}
            />
          </svg>
          <h3>Ink colour</h3>
          <Colors
            color={ed.ink}
            set={(v) => {
              ed.ink = v;
              ed.setTool("Draw");
            }}
          />
        </>
      )}
      <div className="row drawActions">
        <button className="grow outline" onClick={() => ed.setTool("Lasso")}>
          <Lasso size={16} />
          Lasso select
        </button>
        <button
          className="grow outline"
          onClick={() => ed.setTool(ed.tool === "Select" ? "Draw" : "Select")}
        >
          {ed.tool === "Select" ? "Resume drawing" : "Done drawing"}
        </button>
      </div>
    </>
  );
}
function LayersPanel({ ed }: Props) {
  const drag = useRef<Layer | null>(null);
  const [query, find] = useState("");
  const [renaming, rename] = useState("");
  const layers = ed.items.filter((o) =>
    [
      o.name,
      o.type,
      o instanceof IText ? o.text : "",
      o.role,
      o.visible ? "visible" : "hidden",
      o.selectable ? "unlocked" : "locked",
    ]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <SearchBox q={query} set={find} placeholder="Search layers or text" />
      <p>
        Drag to reorder. Double-click a name to rename. Shift-click to select
        multiple layers.
      </p>
      {!layers.length && query && <p>No matching layers.</p>}
      <div className="layerList">
        {layers
          .slice()
          .reverse()
          .map((o, i) => {
            const selected = ed.c.getActiveObjects().includes(o),
              I =
                o instanceof IText
                  ? Type
                  : o instanceof FabricImage
                    ? Image
                    : o instanceof Group
                      ? Layers
                      : Shapes;
            return (
              <div
                className={"row layer " + (selected ? "chosen" : "")}
                key={o.uid || i}
                draggable={
                  !ed.page.locked && o.selectable && renaming !== o.uid
                }
                onDragEnd={() => {
                  drag.current = null;
                }}
                onDragStart={() => (drag.current = o)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (drag.current) {
                    ed.c.discardActiveObject();
                    ed.c.moveObjectTo(drag.current, ed.items.indexOf(o));
                    ed.commit();
                    drag.current = null;
                  }
                }}
              >
                <GripVertical size={14} />
                {renaming && renaming === o.uid ? (
                  <input
                    autoFocus
                    className="grow"
                    maxLength={80}
                    aria-label="Layer name"
                    defaultValue={o.name || o.type}
                    onFocus={(e) => e.currentTarget.select()}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                      if (e.key === "Escape") {
                        e.currentTarget.value = "";
                        e.currentTarget.blur();
                      }
                    }}
                    onBlur={(e) => {
                      const name = e.target.value.trim();
                      rename("");
                      if (name && name !== o.name) ed.update({ name }, o);
                    }}
                  />
                ) : (
                  <button
                    className="grow"
                    onDoubleClick={() => rename(o.uid || "")}
                    disabled={!o.selectable || !o.visible}
                    onClick={(e) => {
                      const current = ed.c.getActiveObjects();
                      ed.select(
                        !e.shiftKey
                          ? [o]
                          : selected
                            ? current.filter((x) => x !== o)
                            : [...current, o],
                      );
                    }}
                  >
                    <I size={16} />
                    <span>
                      {o.name || (o instanceof IText ? o.text : o.type)}
                    </span>
                  </button>
                )}
                <Icon
                  title={o.selectable ? "Lock" : "Unlock"}
                  icon={o.selectable ? LockOpen : Lock}
                  onClick={() => ed.lock(o)}
                />
                <Icon
                  title={o.visible ? "Hide" : "Show"}
                  icon={o.visible ? Eye : EyeOff}
                  onClick={() => {
                    ed.c.discardActiveObject();
                    ed.update({ visible: !o.visible }, o);
                  }}
                />
                <Icon
                  title="Delete layer"
                  disabled={!o.selectable || !!ed.page.locked}
                  icon={Trash2}
                  onClick={() => {
                    ed.c.discardActiveObject();
                    ed.c.remove(o);
                    ed.commit();
                  }}
                />
              </div>
            );
          })}
        {!ed.items.length && <p>New elements will appear here.</p>}
      </div>
    </>
  );
}
export function Panel({
  ed,
  panel,
  newDesign,
  upload,
}: Props & { panel: string; newDesign: () => void; upload: () => void }) {
  switch (panel) {
    case "Templates":
      return <Templates {...{ ed, newDesign }} />;
    case "Text":
      return <TextPanel ed={ed} />;
    case "Elements":
    case "Tables":
      return (
        <Elements
          ed={ed}
          initialMode={panel === "Tables" ? "Tables" : "Shapes"}
        />
      );
    case "Draw":
      return <Draw ed={ed} />;
    case "Charts":
      return <Charts ed={ed} />;
    case "Layers":
      return <LayersPanel ed={ed} />;
    case "Images":
      return (
        <>
          <button className="drop" onClick={upload}>
            <ImagePlus size={30} />
            <b>Add images</b>
            <span>Drop, paste or choose files</span>
          </button>
          <p>
            PNG, JPEG, WebP, AVIF, GIF or simple SVG. Images stay on this
            device.
          </p>
          {!!ed.items.length && (
            <div className="templates">
              {ed.items.map(
                (o, i) =>
                  o instanceof FabricImage && (
                    <button
                      className="thumb"
                      key={i}
                      onClick={() =>
                        ed.run(async () => {
                          const image = await o.clone();
                          image.set({
                            selectable: true,
                            evented: true,
                            backdrop: false,
                          });
                          image.scaleToWidth(ed.w * 0.5);
                          ed.insert(image);
                        })
                      }
                    >
                      <img src={o.getSrc()} alt="Reuse image" />
                    </button>
                  ),
              )}
            </div>
          )}
        </>
      );
  }
}

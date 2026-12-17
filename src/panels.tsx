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
import { templates, preview, shapes, Chart } from "./library";
import { Editor, Layer } from "./editor";
import {
  SearchBox,
  Fonts,
  Colors,
  Slider,
  Icon,
  Options,
  Swatch,
} from "./controls";
type Props = { ed: Editor };
const images = new Map<string, string>();
function Templates({ ed, newDesign }: { ed: Editor; newDesign: () => void }) {
  const [q, set] = useState(""),
    [kind, K] = useState("All"),
    [, tick] = useState(0);
  useEffect(() => {
    let stop = false;
    async function init() {
      for (const t of templates) {
        if (stop) return;
        if (!images.has(t[0])) {
          await new Promise((ok) => setTimeout(ok, 12));
          images.set(t[0], await preview(t));
          tick((x) => x + 1);
        }
      }
    }
    void init();
    return () => {
      stop = true;
    };
  }, []);
  const list = templates.filter(
    ([id, category]) =>
      (kind === "All" || category === kind) &&
      (id + " " + category).toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <>
      <SearchBox {...{ q, set }} placeholder="Search templates" />
      <div className="chips">
        {["All", "Social", "Poster", "Music"].map((s) => (
          <button
            key={s}
            className={s === kind ? "chosen" : ""}
            onClick={() => K(s)}
          >
            {s}
          </button>
        ))}
      </div>
      <button className="wide outline" onClick={newDesign}>
        <Plus size={17} />
        Blank design
      </button>
      <h3>
        {kind === "All" && !q
          ? "Featured templates"
          : list.length + " templates"}
      </h3>
      <div className="templates">
        {list.map((t) => (
          <button
            className="thumb"
            aria-label={"Apply " + t[0] + " to this page"}
            key={t[0]}
            title={"Apply " + t[0] + " to this page"}
            onClick={() => ed.run(() => ed.applyTemplate(t))}
          >
            {images.get(t[0]) && <img src={images.get(t[0])} alt={t[0]} />}
          </button>
        ))}
      </div>
      {!list.length && <p>Try another name or category.</p>}
    </>
  );
}
let symbols: Record<string, string> = {};
function Elements({ ed }: Props) {
  const [mode, M] = useState("Shapes"),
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
    [color, C] = useState("#9274ff");
  const matches = Object.keys(symbols).filter((id) =>
    id.includes(q.toLowerCase().trim().replaceAll(" ", "-")),
  );
  return (
    <>
      <Options
        items={["Shapes", "Icons"]}
        value={mode}
        set={(s) => {
          M(s);
          set("");
          N(80);
        }}
      />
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
      <div className="row">
        <b>Insert colour</b>
        <span className="grow" />
        <Swatch color={color} set={C} />
      </div>
      {mode === "Icons" ? (
        <>
          <div className="shapes">
            {matches.slice(0, limit).map((id) => (
              <button
                title={id}
                key={id}
                onClick={() => ed.addSymbol(id, symbols[id], color)}
              >
                <svg
                  viewBox="-2 -2 28 28"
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
        Object.entries({
          "Basic shapes": Object.keys(shapes).slice(0, 8),
          "Lines & arrows": [
            ...Object.keys(shapes).slice(8, 12),
            ...Object.keys(shapes).slice(24, 28),
          ],
          "Symbols & frames": [
            ...Object.keys(shapes).slice(12, 24),
            ...Object.keys(shapes).slice(28, 32),
          ],
          "Stars & bursts": Object.keys(shapes)
            .slice(32)
            .filter((k) => /^(Star|Burst) /.test(k)),
          Polygons: Object.keys(shapes)
            .slice(32)
            .filter((k) => k.startsWith("Polygon")),
          ...motifGroups,
        }).map(([group, names]) => {
          const list = names.filter((n) =>
            (group + " " + n).toLowerCase().includes(q.toLowerCase()),
          );
          return (
            !!list.length && (
              <div key={group}>
                <h3>{group}</h3>
                <div className="shapes">
                  {list.map((n) => (
                    <button
                      key={n}
                      title={n}
                      onClick={() => ed.addShape(n, color)}
                    >
                      <svg viewBox="-1 -1 102 102">
                        <path d={shapes[n]} fill="currentColor" />
                      </svg>
                    </button>
                  ))}
                </div>
              </div>
            )
          );
        })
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
                ed.brush = name;
                ed.thickness = [7, 20, 35, 28, 4, 22][i];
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
      {ed.tool === "Eraser" ? (
        <>
          <Options
            items={["Stroke", "Partial"]}
            value={ed.partial ? "Partial" : "Stroke"}
            set={(s) => {
              ed.partial = s === "Partial";
              ed.tick();
            }}
          />
          <Slider
            title="Eraser size"
            min={2}
            max={120}
            value={ed.thickness}
            set={(v) => {
              ed.thickness = v;
              ed.tick();
            }}
          />
          <p>
            Partial erasing splits new strokes. Older strokes erase as a whole.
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
            min={0}
            max={0.95}
            step={0.05}
            value={ed.smoothing}
            set={(v) => {
              ed.smoothing = v;
              ed.tick();
            }}
          />
          <label>
            <input
              type="checkbox"
              checked={ed.straight}
              onChange={() => {
                ed.straight = !ed.straight;
                ed.tick();
              }}
            />{" "}
            Straighten near-lines
          </label>
          <svg className="nib" viewBox="0 0 270 76" aria-label="Brush preview">
            <path
              fill={ed.ink}
              opacity={ed.brush === "Highlighter" ? 0.4 : 1}
              d={outline(
                Array.from({ length: 68 }, (_, i) => [
                  18 + i * 3.45,
                  38 + Math.sin(i / 9) * 16,
                  0.1 + Math.sin((i / 68) * Math.PI) * 0.87,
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
      <button className="wide outline" onClick={() => ed.setTool("Lasso")}>
        <Lasso size={16} />
        Lasso select
      </button>
      <button
        className="wide outline"
        onClick={() => ed.setTool(ed.tool === "Select" ? "Draw" : "Select")}
      >
        {ed.tool === "Select" ? "Resume drawing" : "Done drawing"}
      </button>
    </>
  );
}
function Charts({ ed }: Props) {
  const [spec, S] = useState<Chart>(
    ed.active?.chart || {
      kind: "Bar",
      color: "#8062ff",
      data: "Mon, 26\nTue, 61\nWed, 48\nThu, 80\nFri, 52",
    },
  );
  useEffect(() => {
    if (ed.active?.chart) S(ed.active.chart);
  }, [ed.active]);
  return (
    <>
      <Options
        items={["Bar", "Line", "Pie", "Donut"]}
        value={spec.kind}
        set={(kind) => S({ ...spec, kind })}
      />
      <h3>Data</h3>
      <p>
        One label and value per line. You can paste two columns from a
        spreadsheet.
      </p>
      <textarea
        aria-label="Data"
        rows={7}
        value={spec.data}
        onChange={(e) => S({ ...spec, data: e.target.value })}
      />
      <Colors color={spec.color} set={(color) => S({ ...spec, color })} />
      <button
        className="wide primary"
        onClick={() => {
          try {
            ed.putChart(spec);
          } catch (e) {
            ed.toast((e as Error).message);
          }
        }}
      >
        {ed.active?.chart ? "Update chart" : "Add chart"}
      </button>
    </>
  );
}
function LayersPanel({ ed }: Props) {
  const drag = useRef<Layer | null>(null);
  return (
    <>
      <p>Drag to reorder. Shift-click to select multiple layers.</p>
      <div className="layerList">
        {ed.items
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
                key={i}
                draggable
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
                <button
                  className="grow"
                  onDoubleClick={() => {
                    const name = prompt("Layer name", o.name || o.type);
                    if (name) ed.update({ name }, o);
                  }}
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
      return <Elements ed={ed} />;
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

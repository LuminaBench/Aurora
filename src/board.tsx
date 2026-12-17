import { useState, useRef, useEffect } from "react";
import {
  MousePointer2,
  Hand,
  Link2,
  Plus,
  Minus,
  Frame,
  StickyNote,
  CheckSquare,
  Scan,
  Trash2,
  PenLine,
  Presentation,
  LayoutGrid,
  Copy,
  Network,
} from "lucide-react";
import { Editor } from "./editor";
import { NodeData, uid, Stroke, linkTo } from "./project";
import { Source, makeDeck, notePicture, summary } from "./links";
import { Icon, Swatch } from "./controls";
import { outline } from "./ink";
const colours = [
  "#ffdfa2",
  "#bfead9",
  "#d2c6ff",
  "#ffbec6",
  "#b8dafe",
  "#f3f1e9",
];
type View = { x: number; y: number; z: number };
type Move = {
  x: number;
  y: number;
  view: View;
  nodes: NodeData[];
  id?: string;
  stroke?: Stroke;
};
export function Board({ ed }: { ed: Editor }) {
  const { nodes, edges, strokes } = ed.suite;
  const bounds = useRef<HTMLDivElement>(null);
  const [tool, T] = useState("Select"),
    [selected, S] = useState<string[]>([]),
    [pen, C] = useState("#9675ff");
  const drag = useRef<Move | null>(null);
  const [temp, D] = useState<Move>();
  const visible = temp?.id ? temp.nodes : nodes;
  const current = visible.find((n) => n.id === selected[0]);
  const [first, F] = useState(""),
    [edge, E] = useState(-1);
  useEffect(() => {
    function key(ev: KeyboardEvent) {
      if (document.querySelector("dialog[open]")) return;
      if (ev.key === "Escape") {
        S([]);
        F("");
        E(-1);
        T("Select");
        (document.activeElement as HTMLElement)?.blur();
      } else if (
        !(ev.target as Element)?.closest?.("input,textarea,button") &&
        selected.length &&
        (ev.key === "Delete" || ev.key === "Backspace")
      ) {
        ev.preventDefault();
        remove();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const extents = (list = nodes) => {
    let left = 0,
      right = 260,
      top = 0,
      bottom = 185;
    for (const n of list) {
      left = Math.min(left, n.x);
      top = Math.min(top, n.y);
      right = Math.max(right, n.x + n.w);
      bottom = Math.max(bottom, n.y + n.h);
    }
    for (const s of strokes)
      for (const [x, y] of s.points) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    return { left, right, top, bottom };
  };
  function fit(list = nodes) {
    const { left, right, top, bottom } = extents(list),
      w = bounds.current?.clientWidth || innerWidth,
      h = bounds.current?.clientHeight || innerHeight - 145,
      z = Math.min(1, (w - 80) / (right - left), (h - 80) / (bottom - top));
    return {
      z,
      x: (w - (right + left) * z) / 2,
      y: (h - (bottom + top) * z) / 2,
    };
  }
  const [v, V] = useState(fit);
  const at = (e: { clientX: number; clientY: number }) => {
    const r = bounds.current!.getBoundingClientRect();
    return {
      x: (e.clientX - r.left - v.x) / v.z,
      y: (e.clientY - r.top - v.y) / v.z,
    };
  };
  function zoom(
    z: number,
    x = bounds.current!.clientWidth / 2,
    y = bounds.current!.clientHeight / 2,
  ) {
    z = Math.max(0.04, Math.min(z, 5));
    V({ x: x - ((x - v.x) * z) / v.z, y: y - ((y - v.y) * z) / v.z, z });
  }
  function add(kind: NodeData["kind"]) {
    const id = uid(),
      w = kind === "Frame" ? 470 : 250,
      h = kind === "Frame" ? 295 : 190;
    const prev = nodes.length % 5;
    const item: NodeData = {
      id,
      kind,
      color: colours[nodes.length % colours.length],
      x: (bounds.current!.clientWidth / 2 - v.x) / v.z - w / 2 + prev * 30,
      y: (bounds.current!.clientHeight / 2 - v.y) / v.z - h / 2 + prev * 32,
      w,
      h,
      title:
        kind === "Task"
          ? "New task"
          : kind === "Frame"
            ? "Frame " + (1 + nodes.filter((n) => n.kind === "Frame").length)
            : "New idea",
      text: "",
    };
    ed.patch({ nodes: [...nodes, item] });
    S([id]);
    E(-1);
    T("Select");
  }
  function update(patch: Partial<NodeData>, id = current?.id) {
    ed.patch(
      { nodes: nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)) },
      "node" + id + Object.keys(patch).join(),
    );
  }
  function remove() {
    ed.patch({
      nodes: nodes.filter((n) => !selected.includes(n.id)),
      edges: edges.filter(
        (e) => !selected.includes(e.a) && !selected.includes(e.b),
      ),
    });
    S([]);
    E(-1);
  }
  function connect(id: string) {
    if (!first) {
      F(id);
      return;
    }
    if (first !== id)
      ed.patch({ edges: [...edges, { a: first, b: id, label: "" }] });
    F("");
    T("Select");
  }
  function deck() {
    const chosen = nodes.filter((n) => selected.includes(n.id)),
      frames = nodes.filter((o) => o.kind === "Frame");
    const list = chosen.length
      ? chosen
      : frames.length
        ? frames
        : nodes.filter((o) => o.kind !== "Topic");
    ed.run(() =>
      makeDeck(
        ed,
        list.map((n) => {
          const inside = nodes.filter(
            (o) =>
              o !== n &&
              o.x >= n.x &&
              o.x < n.x + n.w &&
              o.y >= n.y &&
              o.y < n.y + n.h,
          );
          return {
            title: n.title,
            text:
              n.kind === "Frame"
                ? [n.text, ...inside.map((o) => o.title + " " + o.text)].join(
                    " ",
                  )
                : n.text,
            link: n.link,
            photo: n.photo,
          };
        }),
      ),
    );
  }
  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest("textarea,input,button")) return;
    const id = target.closest<HTMLElement>("[data-node]")?.dataset.node;
    E(-1);
    if (tool === "Connect" && id) {
      connect(id);
      return;
    }
    const p = at(e);
    if (tool === "Select")
      S(
        id
          ? e.shiftKey
            ? selected.includes(id)
              ? selected.filter((i) => i !== id)
              : [...selected, id]
            : selected.includes(id)
              ? selected
              : [id]
          : [],
      );
    drag.current = {
      x: e.clientX,
      y: e.clientY,
      view: v,
      nodes,
      id: tool === "Select" ? id : undefined,
      stroke:
        tool === "Draw"
          ? {
              id: uid(),
              color: pen,
              width: 5 / v.z,
              points: [[p.x, p.y, e.pressure || 0.5]],
            }
          : undefined,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const finish = () => {
    if (temp?.id) ed.patch({ nodes: temp.nodes });
    if (temp?.stroke) ed.patch({ strokes: [...strokes, temp.stroke] });
    drag.current = null;
    D(undefined);
  };
  const box = extents();
  return (
    <div className="desk">
      <div className="toolRow boardActions">
        {[MousePointer2, Hand, PenLine, Network].map((I, i) => {
          const name = ["Select", "Pan", "Draw", "Connect"][i];
          return (
            <Icon
              key={name}
              title={name}
              icon={I}
              active={tool === name}
              onClick={() => {
                T(name);
                F("");
                S([]);
              }}
            />
          );
        })}
        {tool === "Draw" && <Swatch color={pen} set={C} />}
        <i />
        <button title="Sticky" onClick={() => add("Note")}>
          <StickyNote size={17} />
          Sticky
        </button>
        <button title="Task" onClick={() => add("Task")}>
          <CheckSquare size={17} />
          Task
        </button>
        <button title="Frame" onClick={() => add("Frame")}>
          <Frame size={17} />
          Frame
        </button>
        <Icon
          icon={LayoutGrid}
          title="Tidy board"
          disabled={!nodes.length}
          onClick={() => {
            const w = Math.max(...nodes.map((n) => n.w + 32)),
              h = Math.max(...nodes.map((n) => n.h + 32)),
              list = nodes.map((n, i) => ({
                ...n,
                x: (i % 3) * w,
                y: Math.floor(i / 3) * h,
              }));
            ed.patch({ nodes: list });
            V(fit(list));
          }}
        />
        <span className="grow" />
        <button
          className="primary"
          title="Build slides"
          disabled={!nodes.length}
          onClick={deck}
        >
          <Presentation size={16} />
          {selected.length
            ? "Build from selection (" + selected.length + ")"
            : "Build slides"}
        </button>
      </div>
      <div
        className={"boardSurface tool" + tool}
        ref={bounds}
        style={{
          backgroundPosition: v.x + "px " + v.y + "px",
          backgroundSize:
            Math.max(8, v.z * 22) + "px " + Math.max(8, v.z * 22) + "px",
        }}
        onWheel={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          if (
            e.target instanceof HTMLTextAreaElement &&
            e.target.scrollHeight > e.target.clientHeight
          )
            return;
          if (e.ctrlKey || e.metaKey)
            zoom(
              v.z * Math.exp(-e.deltaY * 0.01),
              e.clientX - r.left,
              e.clientY - r.top,
            );
          else V({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY });
        }}
        onPointerDown={down}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const dx = e.clientX - d.x,
            dy = e.clientY - d.y;
          if (d.stroke) {
            const p = at(e);
            d.stroke.points.push([p.x, p.y, e.pressure || 0.5]);
            D({ ...d });
            return;
          }
          if (d.id)
            D({
              ...d,
              nodes: d.nodes.map((o) =>
                selected.includes(o.id)
                  ? { ...o, x: o.x + dx / v.z, y: o.y + dy / v.z }
                  : o,
              ),
            });
          else V({ ...v, x: d.view.x + dx, y: d.view.y + dy });
        }}
        onLostPointerCapture={finish}
      >
        {!nodes.length && !strokes.length && !temp && (
          <div className="boardEmpty">
            <Network size={34} />
            <h2>Plan your next idea</h2>
            <button className="outline" onClick={() => add("Note")}>
              <Plus size={16} />
              First sticky
            </button>
          </div>
        )}
        <div
          className="boardWorld"
          style={{
            transform:
              "translate(" + v.x + "px," + v.y + "px) scale(" + v.z + ")",
          }}
        >
          <svg
            width={1}
            height={1}
            style={{ position: "absolute", overflow: "visible" }}
          >
            {edges.map((e, i) => {
              const a = visible.find((o) => o.id === e.a),
                b = visible.find((o) => o.id === e.b);
              if (!a || !b) return null;
              return (
                <path
                  key={i}
                  d={
                    "M" +
                    (a.x + a.w / 2) +
                    " " +
                    (a.y + a.h / 2) +
                    " L" +
                    (b.x + b.w / 2) +
                    " " +
                    (b.y + b.h / 2)
                  }
                  stroke="var(--muted)"
                  strokeWidth={2}
                />
              );
            })}
            {(temp?.stroke ? [...strokes, temp.stroke] : strokes).map((o) => (
              <path key={o.id} d={outline(o.points, o.width)} fill={o.color} />
            ))}
          </svg>
          {edges.map((e, i) => {
            const a = visible.find((o) => o.id === e.a),
              b = visible.find((o) => o.id === e.b);
            return (
              a &&
              b && (
                <button
                  key={i}
                  className="edgeLabel"
                  title="Edit connection"
                  onClick={() => {
                    E(i);
                    S([]);
                  }}
                  style={{
                    left: (a.x + a.w / 2 + b.x + b.w / 2) / 2,
                    top: (a.y + a.h / 2 + b.y + b.h / 2) / 2,
                  }}
                >
                  {e.label || <Link2 size={13} />}
                </button>
              )
            );
          })}
          {visible.map((n) => (
            <div
              data-node={n.id}
              className={
                "sticky " +
                n.kind +
                (selected.includes(n.id) || first === n.id ? " picked" : "")
              }
              key={n.id}
              style={{
                left: n.x,
                top: n.y,
                width: n.w,
                height: n.h,
                backgroundColor: n.kind === "Frame" ? n.color + "15" : n.color,
                borderColor: n.color,
              }}
            >
              <div className="row grip">
                <span>{n.kind}</span>
                <span className="grow" />⠿
              </div>
              <div className="row">
                {n.kind === "Task" && (
                  <input
                    aria-label="Completed"
                    type="checkbox"
                    checked={!!n.done}
                    onChange={(e) => update({ done: e.target.checked }, n.id)}
                  />
                )}
                <input
                  aria-label="Title"
                  style={{ textDecoration: n.done ? "line-through" : "" }}
                  value={n.title}
                  onFocus={(e) => {
                    S([n.id]);
                    e.target.select();
                  }}
                  onChange={(e) => update({ title: e.target.value }, n.id)}
                />
              </div>
              {n.kind !== "Topic" && (
                <textarea
                  aria-label="Details"
                  placeholder="Write something…"
                  value={n.text}
                  onFocus={() => S([n.id])}
                  onChange={(e) => update({ text: e.target.value }, n.id)}
                />
              )}
              {n.photo && <img src={n.photo} alt="Linked diagram" />}
              {n.kind === "Task" && (
                <div className="row">
                  <input
                    aria-label="Owner"
                    placeholder="Owner"
                    value={n.owner || ""}
                    onChange={(e) => update({ owner: e.target.value }, n.id)}
                  />
                  <input
                    type="date"
                    value={n.due || ""}
                    onChange={(e) => update({ due: e.target.value }, n.id)}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="toolRow boardFoot">
        {edge >= 0 && edges[edge] ? (
          <>
            <input
              placeholder="Connection label"
              value={edges[edge].label}
              onChange={(e) =>
                ed.patch(
                  {
                    edges: edges.map((v, i) =>
                      i === edge ? { ...v, label: e.target.value } : v,
                    ),
                  },
                  "edge",
                )
              }
            />
            <Icon
              title="Delete connection"
              icon={Trash2}
              onClick={() => {
                ed.patch({ edges: edges.filter((_, i) => i !== edge) });
                E(-1);
              }}
            />
          </>
        ) : current ? (
          <>
            <Swatch color={current.color} set={(color) => update({ color })} />
            <input
              type="range"
              aria-label="Size"
              min={158}
              max={680}
              value={current.w}
              onChange={(e) =>
                update({ w: +e.target.value, h: +e.target.value * 0.74 })
              }
            />
            <Icon title="Delete items" icon={Trash2} onClick={remove} />
            <Icon
              icon={Copy}
              title="Duplicate sticky"
              onClick={() =>
                ed.patch({
                  nodes: [
                    ...nodes,
                    {
                      ...current,
                      id: uid(),
                      x: current.x + 42,
                      y: current.y + 54,
                    },
                  ],
                })
              }
            />
            <Source
              ed={ed}
              link={current.link}
              local={current.title + " · " + current.text}
              change={(p, keep) =>
                update({
                  link: p ? linkTo(p) : undefined,
                  ...(p && !keep
                    ? {
                        title: p.title,
                        text: summary(p),
                        photo: notePicture(p),
                      }
                    : {}),
                })
              }
            />
          </>
        ) : (
          <span className="muted">
            {tool === "Connect"
              ? first
                ? "Select the target"
                : "Choose a starting item"
              : nodes.length + " items · Drag the background to pan"}
          </span>
        )}
        <span className="grow" />
        <svg
          className="minimap"
          viewBox={[
            box.left - 40,
            box.top - 40,
            box.right - box.left + 80,
            box.bottom - box.top + 80,
          ].join(" ")}
          width="66"
          height="33"
        >
          {nodes.map((n) => (
            <rect
              key={n.id}
              width={n.w}
              height={n.h}
              x={n.x}
              y={n.y}
              fill={n.color}
            />
          ))}
        </svg>
        <Icon icon={Minus} title="Zoom out" onClick={() => zoom(v.z / 1.2)} />
        {Math.round(v.z * 100)}%
        <Icon icon={Plus} title="Zoom in" onClick={() => zoom(v.z * 1.2)} />
        <Icon icon={Scan} title="Fit board" onClick={() => V(fit())} />
      </div>
    </div>
  );
}

import { useState, useRef, useEffect } from "react";
import {
  Clapperboard,
  Library,
  Moon,
  Sun,
  FolderOpen,
  Search,
  Plus,
  ArrowRight,
  X,
  HardDrive,
  ChevronRight,
  ArrowUpDown,
} from "lucide-react";
import { templates, Template, templateSize, preview } from "./library";
import { Editor } from "./editor";
import { Icon } from "./controls";
import { presets } from "./sizes";

const previews = new Map<string, Promise<string>>();
function Thumb({ t, ed, home }: { t: Template; ed: Editor; home: boolean }) {
  const [src, S] = useState("");
  const [w, h] = templateSize(t),
    [name, category] = t;
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    let live = true;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0].isIntersecting) return;
        observer.disconnect();
        if (!previews.has(name)) previews.set(name, preview(t));
        previews
          .get(name)!
          .then((url) => {
            if (live) S(url);
          })
          .catch(() => previews.delete(name));
      },
      { root: ref.current?.closest(".home, .panel"), rootMargin: "260px" },
    );
    observer.observe(ref.current!);
    return () => {
      observer.disconnect();
      live = false;
    };
  }, [t]);
  return (
    <button
      ref={ref}
      className="thumb"
      aria-label={home ? "Create " + name : "Apply " + name + " to this page"}
      data-tip={t[2] + " · " + w + " × " + h}
      onClick={() => ed.run(() => ed.applyTemplate(t, home))}
    >
      <span
        className={"artTile" + (w / h < 1.5 || w / h > 1.9 ? " insetTile" : "")}
      >
        {src && <img src={src} alt={name} />}
      </span>
      <span className="artCaption">
        <strong>{name}</strong>
        {home && <small>{category}</small>}
      </span>
    </button>
  );
}
export function Gallery({
  ed,
  q,
  kind,
  K,
  home = false,
}: {
  ed: Editor;
  q: string;
  kind: string;
  K: (v: string) => void;
  home?: boolean;
}) {
  const categories = ["All", ...new Set(templates.map((t) => t[1]))];
  const list = templates.filter(
    (t) =>
      (kind === "All" || t[1] === kind) &&
      [
        ...t.slice(0, 3),
        ...templateSize(t),
        t[0] === "Studio CV" ? "resume" : "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase().trim()),
  );
  return (
    <>
      <div className="filters">
        {categories.map((s) => (
          <button
            key={s}
            aria-pressed={kind === s}
            className={kind === s ? "chosen" : ""}
            onClick={() => K(s)}
          >
            {s}
          </button>
        ))}
      </div>
      <div className="gallery">
        {list.map((t) => (
          <Thumb key={t[0]} {...{ ed, t, home }} />
        ))}
      </div>
      {!list.length && (
        <p>No matching templates. Try a different category or search.</p>
      )}
    </>
  );
}
function Sky() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!,
      c = canvas.getContext("2d")!;
    const paint = () => {
      const w = (canvas.width = canvas.clientWidth * 1.5),
        h = (canvas.height = canvas.clientHeight * 1.5);
      if (!w || !h) return;
      c.globalCompositeOperation = "lighter";
      for (let i = 0; i < 180; i++) {
        const f = i / 180;
        const g = c.createLinearGradient(0, 0, w, 0);
        g.addColorStop(0, "#00ffe8");
        g.addColorStop(0.18, "#307aff");
        g.addColorStop(0.38, "#2c49af00");
        g.addColorStop(0.61, "#733ee100");
        g.addColorStop(0.85, "#8754ff");
        g.addColorStop(1, "#ff62ce");
        c.strokeStyle = g;
        c.globalAlpha =
          (0.02 + 0.16 * Math.pow(1 - f, 7)) * (0.8 + 0.2 * Math.cos(i * 2));
        c.lineWidth = 2.3;
        c.beginPath();
        c.moveTo(-0.05 * w, h * (0.1 + f * 0.64));
        c.bezierCurveTo(
          w * 0.13,
          h * (1.2 - 0.58 * f),
          w * 0.18,
          h * (0.17 + 0.77 * f),
          w * 0.36,
          h * (0.8 + 0.46 * f),
        );
        c.moveTo(w * 0.6, h * (0.71 + 0.42 * f));
        c.bezierCurveTo(
          w * 0.8,
          h * (1.35 - f * 0.74),
          w * 0.91,
          h * (-0.23 + 1.57 * f),
          w * 1.07,
          h * (0.63 - 0.57 * f),
        );
        c.stroke();
      }
    };
    const resize = new ResizeObserver(paint);
    resize.observe(canvas);
    return () => resize.disconnect();
  }, []);
  return <canvas ref={ref} aria-hidden="true" />;
}
function FormatArt({ id }: { id: string }) {
  return (
    <span className={"formatArt f" + id}>
      {id === "custom" ? (
        <Plus size={28} />
      ) : id === "x" ? (
        "𝕏"
      ) : /^A[345]$/.test(id) ? (
        id
      ) : (
        <>
          <i />
          <i />
          <i />
        </>
      )}
    </span>
  );
}
export function Home({
  ed,
  open,
  custom,
  recovery,
  video,
  projects,
  light,
  theme,
}: {
  ed: Editor;
  open: () => void;
  custom: () => void;
  recovery: () => void;
  video: () => void;
  projects: () => void;
  light: boolean;
  theme: () => void;
}) {
  const [q, Q] = useState(""),
    [kind, K] = useState("All"),
    [more, M] = useState(false),
    [swap, W] = useState(false);
  const list = presets.filter(
    ([n, w, h, id], i) =>
      (more || i < 10 || !!q) &&
      [
        n,
        w,
        h,
        id,
        n === "CV" ? "resume" : "",
        n === "A4" ? "document print" : "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  function create(w: number, h: number) {
    ed.run(() => ed.changePage("new", 0, swap ? h : w, swap ? w : h));
  }
  return (
    <div className="home">
      <div className="homeNav">
        <div className="brand">
          <img src="./aurora.svg" alt="" />
          Aurora
        </div>
        <span className="grow" />
        <Icon
          icon={light ? Moon : Sun}
          title={light ? "Dark mode" : "Light mode"}
          onClick={theme}
        />
        <button
          className="homeProjects"
          aria-label="My projects"
          onClick={projects}
        >
          <Library size={17} />
          <span>My projects</span>
        </button>
        <button className="outline" onClick={open}>
          <FolderOpen size={17} />
          Open project
        </button>
        <button className="primary" onClick={custom}>
          <Plus size={18} />
          Custom size
        </button>
      </div>
      <div className="start">
        <div className="splash">
          <Sky />
          <h1>
            What will you <em>design?</em>
          </h1>
          <label className="homeSearch">
            <Search size={22} />
            <input
              type="search"
              placeholder="Search templates, sizes and formats"
              value={q}
              onChange={(e) => {
                Q(e.target.value);
                K("All");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && list.length)
                  create(list[0][1], list[0][2]);
              }}
            />
            {q && <Icon icon={X} title="Clear search" onClick={() => Q("")} />}
          </label>
        </div>
        {ed.started && (
          <button className="resume" onClick={() => ed.enter()}>
            Resume {ed.title}
            <ArrowRight size={16} />
          </button>
        )}
        <section className="formats">
          <div className="homeRow">
            <h2>Start a design</h2>
            <button
              className="startVideo"
              aria-label="Create video"
              onClick={video}
            >
              <Clapperboard size={16} />
              Video
            </button>
            <span className="grow" />
            <button
              title="Swap width and height"
              className={swap ? "chosen" : ""}
              onClick={() => W(!swap)}
            >
              <ArrowUpDown size={15} />
              {swap ? "Swapped" : "Rotate"}
            </button>
            <button onClick={() => M(!more)}>
              {more ? "Show fewer" : "All sizes"}
              <ChevronRight size={16} />
            </button>
          </div>
          <div className="formatList">
            {list.map(([n, w, h, id]) => (
              <button key={n} onClick={() => create(w, h)} aria-label={n}>
                <FormatArt id={id} />
                <span>{n}</span>
                <small>
                  {swap ? h : w}×{swap ? w : h}
                </small>
              </button>
            ))}
            <button onClick={custom}>
              <FormatArt id="custom" />
              <span>Custom</span>
              <small>Set size</small>
            </button>
          </div>
        </section>
        <section className="featured">
          <div className="homeRow">
            <h2>{q ? "Matching templates" : "Explore templates"}</h2>
          </div>
          <Gallery {...{ ed, q, kind, K, home: true }} />
        </section>
        <div className="homeRow homeBottom">
          <button onClick={recovery}>
            <HardDrive size={16} />
            Local recovery
          </button>
          <span className="grow" />
          <a
            href="https://github.com/LuminaBench/Aurora"
            rel="noreferrer"
            target="_blank"
          >
            Aurora on GitHub ↗
          </a>
        </div>
      </div>
    </div>
  );
}

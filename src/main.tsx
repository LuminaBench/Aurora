import { Switcher, Commands } from "./shell";
import { Slides, Present } from "./slides";
import { Skills, Recovery, Inspector } from "./actions";
import { Board } from "./board";
import { Website } from "./website";
import { Motion } from "./motion";
import { Connection } from "./connection";
import {
  Command,
  SlidersHorizontal,
  Sparkles,
  Presentation,
  Search,
  Contrast,
  Save,
} from "lucide-react";
import {
  lazy,
  Suspense,
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
} from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutTemplate,
  Shapes,
  Type,
  PenLine,
  Image as ImageIcon,
  ChartColumn,
  Layers,
  Sun,
  Moon,
  Undo2,
  Redo2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  CopyPlus,
  Download,
  Plus,
  Minus,
  Maximize,
  Minimize,
  Trash2,
  CircleHelp,
  FolderOpen,
  FilePlus,
  FileDown,
  Pencil,
  PanelLeftClose,
  Keyboard,
  Plug,
  Expand,
  Scan,
  Files,
} from "lucide-react";
import { ActiveSelection, Group, IText } from "fabric";
import { Editor } from "./editor";
import { Panel } from "./panels";
import { Toolbar, Pop } from "./toolbar";
import { Icon } from "./controls";
import { Modals } from "./dialogs";
import "./style.css";

import "./suite.css";
const Notebook = lazy(() =>
  import("./notebook").then((m) => ({ default: m.Notebook })),
);
const tabs = {
  Templates: LayoutTemplate,
  Elements: Shapes,
  Text: Type,
  Images: ImageIcon,
  Draw: PenLine,
  Charts: ChartColumn,
  Layers,
  Skills: Sparkles,
};
function Studio() {
  const canvas = useRef<HTMLCanvasElement>(null),
    workspace = useRef<HTMLDivElement>(null),
    picker = useRef<HTMLInputElement>(null),
    file = useRef<HTMLInputElement>(null);
  const [ed, setEd] = useState<Editor>(),
    [, refresh] = useState(0),
    [panel, setPanel] = useState(innerWidth <= 950 ? "" : "Templates"),
    [light, L] = useState(false),
    [modal, M] = useState(""),
    [toast, T] = useState(""),
    [pages, P] = useState(false),
    [full, U] = useState(false);
  const [inspector, B] = useState(false),
    [present, V] = useState(false),
    [contrast, H] = useState(false);
  const cursorZoom = useRef<number[] | null>(null);
  const timeout = useRef(0),
    drag = useRef<number[] | null>(null);
  function go(s: string) {
    if (s === "Properties") {
      B(!inspector);
      return;
    }
    setPanel(s);
    if (s === "Draw") ed?.setTool("Draw");
    else if (ed?.tool !== "Select") ed?.setTool("Select");
  }
  function openFiles(files: FileList | null) {
    if (!files?.length || !ed) return;
    const list = Array.from(files);
    ed.run(async () => {
      for (const f of list)
        if (/\.(aurora|json)$/i.test(f.name)) await ed.open(f);
        else await ed.importImage(f);
    });
  }
  useLayoutEffect(() => {
    const editor = new Editor(canvas.current!);
    editor.onInsert = () => {
      if (innerWidth <= 950) setPanel("");
    };
    editor.tick = () => refresh((v) => v + 1);
    editor.toast = (msg) => {
      clearTimeout(timeout.current);
      T(msg);
      timeout.current = window.setTimeout(() => T(""), 3300);
    };
    setEd(editor);
    editor.run(() => editor.init());
    return () => {
      void editor.c.dispose();
    };
  }, []);
  useLayoutEffect(() => {
    if (!ed) return;
    const area = workspace.current!;
    const fit = () => {
      if (!ed.drawing || !area.clientWidth) return;
      const narrow = area.clientWidth < 680;
      ed.setFit(
        Math.max(90, area.clientWidth - (narrow ? 32 : 100)),
        Math.max(80, area.clientHeight - (narrow ? 98 : 136)),
      );
    };
    const obs = new ResizeObserver(fit);
    obs.observe(area);
    fit();
    return () => obs.disconnect();
  }, [ed, ed?.w, ed?.h, ed?.manual, ed?.index, ed?.mode]);
  useEffect(() => {
    if (!ed) return;
    if (ed.mode === "Slides") setPanel(innerWidth <= 950 ? "" : "Deck");
    else if (ed.mode === "Design" && panel === "Deck")
      setPanel(innerWidth <= 950 ? "" : "Templates");
    if (!ed.drawing) {
      ed.c.discardActiveObject();
      B(false);
    }
  }, [ed?.mode]);
  useEffect(() => {
    if (!ed) return;
    const unload = (e: BeforeUnloadEvent) => {
      if (ed.dirty) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    const isInput = (e: Event) =>
      (e.target instanceof HTMLInputElement && e.target.type !== "range") ||
      e.target instanceof HTMLTextAreaElement ||
      e.target instanceof HTMLSelectElement ||
      (ed.active instanceof IText && ed.active.isEditing);
    const copy = (e: ClipboardEvent) => {
      if (!ed.drawing || modal || isInput(e) || !ed.active) return;
      e.preventDefault();
      ed.copy();
      e.clipboardData?.setData("application/x-aurora", "layers");
      e.clipboardData?.setData(
        "text/plain",
        ed.active instanceof IText ? ed.active.text : "Aurora layers",
      );
      if (e.type === "cut") ed.remove();
    };
    const paste = (e: ClipboardEvent) => {
      if (!ed.drawing || isInput(e) || modal) return;
      const data = e.clipboardData;
      if (!data) return;
      if (data.files.length) {
        e.preventDefault();
        openFiles(data.files);
        return;
      }
      if (data.types.includes("application/x-aurora") && ed.clipboard) {
        e.preventDefault();
        ed.run(() => ed.paste());
        return;
      }
      const txt = data.getData("text/plain");
      if (txt) {
        e.preventDefault();
        ed.addText(txt, Math.round(ed.h * 0.06));
      }
    };
    const key = (e: KeyboardEvent) => {
      if (
        modal ||
        present ||
        document.querySelector("dialog[open]") ||
        ed.busy ||
        (e.key === "Escape" && document.querySelector(".popup"))
      )
        return;
      const cmd = e.metaKey || e.ctrlKey,
        k = e.key.toLowerCase();
      if (cmd && k === "s") {
        e.preventDefault();
        ed.save();
        return;
      }
      if (cmd && k === "k") {
        e.preventDefault();
        M("Commands");
        return;
      }
      if (!ed.drawing) {
        if (
          cmd &&
          !isInput(e) &&
          !(e.target as HTMLElement)?.isContentEditable &&
          k === "z"
        ) {
          e.preventDefault();
          ed.run(() => ed.undo(e.shiftKey));
        }
        return;
      }
      if (isInput(e)) return;
      if (k === " " && !e.repeat && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        ed.setTool("Pan");
        return;
      }
      const a = ed.active;
      if (cmd) {
        switch (k) {
          case "z":
            ed.run(() => ed.undo(e.shiftKey));
            break;
          case "y":
            ed.run(() => ed.undo(true));
            break;
          case "d":
            if (a) ed.run(() => ed.duplicate());
            break;
          case "o":
            file.current?.click();
            break;
          case "c":
            if (!e.shiftKey) return;
            ed.copyImage();
            break;
          case "g":
            if (
              a instanceof ActiveSelection ||
              (a instanceof Group && !ed.active?.chart)
            )
              ed.group();
            break;
          case "a":
            ed.select(ed.items.filter((o) => o.selectable && o.visible));
            break;
          case "0":
            ed.view(ed.fit, false);
            break;
          default:
            return;
        }
      } else if (!e.altKey) {
        switch (k) {
          case "delete":
          case "backspace":
            ed.remove();
            break;
          case "escape":
            ed.select([]);
            break;
          case "t":
            ed.addText("Your text", Math.round(Math.min(ed.w, ed.h) * 0.08));
            break;
          case "v":
            ed.setTool("Select");
            break;
          case "h":
            ed.setTool("Pan");
            break;
          case "p":
            go("Draw");
            break;
          case "l":
          case "r":
          case "o":
            ed.addShape(
              k === "l" ? "Line" : k === "o" ? "Circle" : "Rectangle",
              "#9274ff",
            );
            break;
          case "arrowright":
          case "arrowleft":
          case "arrowdown":
          case "arrowup":
            if (!a) return;
            const n = e.shiftKey ? 10 : 1;
            ed.update({
              left:
                a.left + (k === "arrowleft" ? -n : k === "arrowright" ? n : 0),
              top: a.top + (k === "arrowup" ? -n : k === "arrowdown" ? n : 0),
            });
            break;
          default:
            return;
        }
      } else return;
      e.preventDefault();
    };
    const onFull = () => U(!!document.fullscreenElement);
    const wheel = (e: WheelEvent) => {
      if (e.metaKey || e.ctrlKey) {
        e.preventDefault();
        const box = ed.c.upperCanvasEl.getBoundingClientRect(),
          parent = area.getBoundingClientRect();
        cursorZoom.current = [
          (e.clientX - box.left) / ed.zoom,
          (e.clientY - box.top) / ed.zoom,
          e.clientX - parent.left,
          e.clientY - parent.top,
        ];
        ed.view(
          Math.max(
            ed.fit * 0.2,
            Math.min(
              Math.max(4, ed.fit * 2),
              ed.zoom * Math.exp(-e.deltaY * 0.009),
            ),
          ),
        );
      }
    };
    const area = workspace.current!;
    area.addEventListener("wheel", wheel, { passive: false });
    function release(e: KeyboardEvent) {
      if (e.key === " " && ed?.tool === "Pan") ed.setTool("Select");
    }
    window.addEventListener("keyup", release);
    window.addEventListener("beforeunload", unload);
    window.addEventListener("keydown", key);
    window.addEventListener("paste", paste);
    window.addEventListener("copy", copy);
    window.addEventListener("cut", copy);
    document.addEventListener("fullscreenchange", onFull);
    return () => {
      area.removeEventListener("wheel", wheel);
      window.removeEventListener("keyup", release);
      window.removeEventListener("beforeunload", unload);
      window.removeEventListener("keydown", key);
      window.removeEventListener("paste", paste);
      window.removeEventListener("copy", copy);
      window.removeEventListener("cut", copy);
      document.removeEventListener("fullscreenchange", onFull);
    };
  }, [ed, modal, present]);
  useLayoutEffect(() => {
    const area = workspace.current;
    if (!ed || !area) return;
    if (cursorZoom.current) {
      const [x, y, dx, dy] = cursorZoom.current;
      cursorZoom.current = null;
      const box = ed.c.upperCanvasEl.getBoundingClientRect(),
        parent = area.getBoundingClientRect();
      area.scrollBy(
        box.left - parent.left + x * ed.zoom - dx,
        box.top - parent.top + y * ed.zoom - dy,
      );
      return;
    }
    if (ed.manual) {
      area.scrollLeft = (area.scrollWidth - area.clientWidth) / 2;
      area.scrollTop = (area.scrollHeight - area.clientHeight) / 2;
    }
  }, [ed?.zoom]);
  const upload = () => picker.current?.click(),
    newDesign = () => M("Blank design");
  const zoom = (n: number) =>
    ed?.view(Math.max(ed.fit * 0.2, Math.min(Math.max(4, ed.fit * 2), n)));
  return (
    <div
      id="app"
      className={(light ? "light " : "") + (contrast ? "contrast" : "")}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (ed?.drawing || e.dataTransfer.files[0]?.name.endsWith(".aurora"))
          openFiles(e.dataTransfer.files);
      }}
    >
      <input
        hidden
        ref={picker}
        type="file"
        multiple
        accept="image/*"
        onChange={(e) => {
          openFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        hidden
        ref={file}
        type="file"
        accept=".aurora,.json"
        onChange={(e) => {
          openFiles(e.target.files);
          e.target.value = "";
        }}
      />
      {ed && (
        <header>
          <div className="brand">
            <img src="./aurora.svg" alt="Aurora" />
            <span>Aurora</span>
          </div>
          <i />
          <Switcher ed={ed} go={go} />
          <Pop
            title="File"
            trigger={
              <>
                File
                <ChevronDown size={14} />
              </>
            }
          >
            {(close) => (
              <div className="fileMenu" onClick={close}>
                <button onClick={newDesign}>
                  <FilePlus />
                  New design
                </button>
                <button onClick={() => file.current?.click()}>
                  <FolderOpen />
                  Open project<kbd aria-hidden="true">⌘O</kbd>
                </button>
                <button onClick={() => ed.save()}>
                  <FileDown />
                  Save project<kbd aria-hidden="true">⌘S</kbd>
                </button>
                {ed.drawing && (
                  <button onClick={() => M("Download")}>
                    <Download />
                    Download
                  </button>
                )}
                <button onClick={() => M("Commands")}>
                  <Command />
                  Commands<kbd>⌘K</kbd>
                </button>
                <button onClick={() => M("Local recovery")}>
                  <Save />
                  Local recovery
                </button>
                <button onClick={() => H(!contrast)}>
                  <Contrast />
                  {contrast ? "Normal contrast" : "High contrast"}
                </button>
                <hr />
                <button onClick={() => M("AI connection")}>
                  <Plug />
                  AI connection
                </button>
                <button onClick={() => M("Keyboard shortcuts")}>
                  <Keyboard />
                  Keyboard shortcuts
                </button>
              </div>
            )}
          </Pop>
          {ed.drawing && (
            <button className="resizeBtn" onClick={() => M("Resize")}>
              <Expand size={16} />
              Resize
            </button>
          )}
          <i />
          <Icon
            title="Undo (⌘Z)"
            icon={Undo2}
            disabled={!ed.undoStack.length}
            onClick={() => ed.run(() => ed.undo())}
          />
          <Icon
            title="Redo (⇧⌘Z)"
            icon={Redo2}
            disabled={!ed.redoStack.length}
            onClick={() => ed.run(() => ed.undo(true))}
          />
          <label className="title">
            <input
              aria-label="Design name"
              style={{
                width: Math.max(6, Math.min(ed.title.length + 1, 25)) + "ch",
              }}
              value={ed.title}
              onChange={(e) => {
                ed.title = e.target.value;
                ed.mark();
              }}
              onBlur={() => {
                ed.title = ed.title.trim() || "Untitled design";
                ed.tick();
              }}
              maxLength={80}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
            />
            <Pencil size={13} />
          </label>
          <span className="grow" />
          <Connection ed={ed} />
          <button
            className="cmdBtn"
            title="Commands"
            onClick={() => M("Commands")}
          >
            <Search size={15} />
            <kbd>⌘K</kbd>
          </button>
          <Icon
            title={light ? "Dark mode" : "Light mode"}
            icon={light ? Moon : Sun}
            onClick={() => L(!light)}
          />
          <i />
          {ed.drawing ? (
            <>
              <button
                className="outline copy"
                title="Copy image"
                onClick={() => ed.copyImage()}
              >
                <Copy size={16} />
                <span>Copy image</span>
              </button>
              <button
                className="primary download"
                title="Download"
                onClick={() => M("Download")}
              >
                <Download size={17} />
                <span>Download</span>
              </button>
            </>
          ) : (
            <button
              className="primary download"
              title="Save project"
              onClick={() => ed.save()}
            >
              <FileDown size={17} />
              <span>Save project</span>
            </button>
          )}
        </header>
      )}

      {ed && !ed.drawing && (
        <Suspense fallback={<div className="welcome">Loading workspace…</div>}>
          {ed.mode === "Notebook" ? (
            <Notebook ed={ed} />
          ) : ed.mode === "Board" ? (
            <Board ed={ed} />
          ) : ed.mode === "Website" ? (
            <Website ed={ed} />
          ) : (
            <Motion ed={ed} key={ed.page.id} />
          )}
        </Suspense>
      )}
      <main hidden={!!ed && !ed.drawing}>
        {ed && (
          <>
            <nav>
              {ed.mode === "Slides" && (
                <button
                  className={panel === "Deck" ? "chosen" : ""}
                  onClick={() => go("Deck")}
                >
                  <Presentation size={22} />
                  Deck
                </button>
              )}
              {Object.entries(tabs).map(([name, I]) => (
                <button
                  key={name}
                  className={name === panel ? "chosen" : ""}
                  onClick={() => (panel === name ? setPanel("") : go(name))}
                >
                  <I size={22} />
                  {name}
                </button>
              ))}
              <div className="grow" />
              <button onClick={() => M("Keyboard shortcuts")}>
                <CircleHelp size={21} />
                Help
              </button>
            </nav>
            {panel && (
              <aside>
                <div className="row panelTitle">
                  <h2>{panel}</h2>
                  <div className="grow" />
                  <Icon
                    title="Collapse panel"
                    icon={PanelLeftClose}
                    onClick={() => setPanel("")}
                  />
                </div>
                <div className="stack panel" key={panel}>
                  {panel === "Skills" ? (
                    <Skills ed={ed} />
                  ) : panel === "Deck" ? (
                    <Slides ed={ed} present={() => V(true)} />
                  ) : (
                    <Panel {...{ ed, panel, newDesign, upload }} />
                  )}
                </div>
              </aside>
            )}
          </>
        )}
        <article
          onPointerDownCapture={() => {
            if (panel && innerWidth <= 950) setPanel("");
          }}
        >
          {ed && (
            <div className="barArea">
              <Toolbar {...{ ed, go, upload }} />
            </div>
          )}
          <div
            onContextMenu={(e) => {
              e.preventDefault();
              M("Commands");
            }}
            ref={workspace}
            className={"workspace " + (ed?.tool === "Pan" ? "pan" : "")}
            onPointerDown={(e) => {
              if (ed?.tool === "Pan") {
                const d = e.currentTarget;
                drag.current = [
                  e.clientX + d.scrollLeft,
                  e.clientY + d.scrollTop,
                ];
                d.setPointerCapture(e.pointerId);
              } else if (
                e.target === e.currentTarget ||
                ["centre", "sheet"].includes(
                  (e.target as HTMLElement).className,
                )
              ) {
                ed?.c.discardActiveObject();
                ed?.c.requestRenderAll();
              }
            }}
            onPointerMove={(e) => {
              if (drag.current)
                e.currentTarget.scrollTo(
                  drag.current[0] - e.clientX,
                  drag.current[1] - e.clientY,
                );
            }}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
          >
            <div className="centre">
              <div
                className="sheet"
                style={{
                  minWidth: Math.min(254, Math.max(220, innerWidth - 105)),
                }}
              >
                {ed && (
                  <div className="row pageMeta">
                    <button
                      className="pageName"
                      title="Rename artboard"
                      onClick={() => {
                        const name = prompt(
                          "Artboard name",
                          ed.page.name || "Page " + (ed.index + 1),
                        );
                        if (name) ed.metadata({ name });
                      }}
                    >
                      {ed.page.name || "Page " + (ed.index + 1)}
                    </button>
                    <span>·</span>
                    <button onClick={() => M("Resize")}>
                      {ed.w} × {ed.h} px
                    </button>
                    <span className="grow" />
                    {ed.mode === "Slides" && (
                      <Icon
                        icon={Presentation}
                        title="Present slides"
                        onClick={() => V(true)}
                      />
                    )}
                    <Icon
                      icon={SlidersHorizontal}
                      title="Properties"
                      active={inspector}
                      onClick={() => B(!inspector)}
                    />
                    <Icon
                      icon={CopyPlus}
                      title="Duplicate page"
                      onClick={() => ed.run(() => ed.changePage("copy"))}
                    />
                    <Icon
                      icon={Trash2}
                      title="Delete page"
                      disabled={ed.currentSet.length === 1}
                      onClick={() => ed.run(() => ed.changePage("delete"))}
                    />
                    <Icon
                      icon={Plus}
                      title="Insert blank page"
                      onClick={() => ed.run(() => ed.changePage("add"))}
                    />
                  </div>
                )}
                <div
                  className="paper"
                  style={{ width: "fit-content", margin: "auto" }}
                >
                  <canvas ref={canvas} />
                  {ed?.guidesOn && (
                    <div className="rulers">
                      <div />
                      <div />
                      <b />
                      <b />
                    </div>
                  )}
                  {ed?.guides.x != null && (
                    <div
                      className="guide v"
                      style={{ left: ed.guides.x * ed.zoom }}
                    />
                  )}
                  {ed?.guides.y != null && (
                    <div
                      className="guide h"
                      style={{ top: ed.guides.y * ed.zoom }}
                    />
                  )}
                </div>
                {ed && (
                  <button
                    className="add"
                    onClick={() => ed.run(() => ed.changePage("add"))}
                  >
                    <Plus size={16} />
                    Add page
                  </button>
                )}
              </div>
            </div>
          </div>
          {ed && pages && (
            <div className="film">
              {ed.pages.map((p, i) => (
                <button
                  className={i === ed.index ? "chosen" : ""}
                  key={i}
                  onClick={() => ed.run(() => ed.changePage("goto", i))}
                >
                  {p.thumb && <img src={p.thumb} />}
                  {p.name || "Page " + (i + 1)}
                </button>
              ))}
              <Icon
                icon={Plus}
                title="New page"
                onClick={() => ed.run(() => ed.changePage("add"))}
              />
            </div>
          )}
          {ed && (
            <footer>
              <button
                onClick={() => P(!pages)}
                className={pages ? "chosen" : ""}
              >
                <Files size={17} />
                Pages
                <span>
                  {ed.position + 1} / {ed.currentSet.length}
                </span>
              </button>
              <Icon
                title="Previous page"
                icon={ChevronLeft}
                disabled={!ed.position}
                onClick={() =>
                  ed.run(() =>
                    ed.changePage(
                      "goto",
                      ed.pages.indexOf(ed.currentSet[ed.position - 1]),
                    ),
                  )
                }
              />
              <Icon
                title="Next page"
                icon={ChevronRight}
                disabled={ed.position === ed.currentSet.length - 1}
                onClick={() =>
                  ed.run(() =>
                    ed.changePage(
                      "goto",
                      ed.pages.indexOf(ed.currentSet[ed.position + 1]),
                    ),
                  )
                }
              />
              <span className="grow" />
              <Icon
                icon={Minus}
                title="Zoom out"
                onClick={() => zoom(ed.zoom / 1.2)}
              />
              <input
                type="range"
                aria-label="Zoom"
                min={ed.fit * 0.2}
                max={Math.max(ed.fit * 2, 2)}
                value={ed.zoom}
                step={0.005}
                onChange={(e) => zoom(+e.target.value)}
              />
              <Icon
                icon={Plus}
                title="Zoom in"
                onClick={() => zoom(ed.zoom * 1.2)}
              />
              <button
                className="zoom"
                title="Actual size"
                onClick={() => ed.view(1)}
              >
                {Math.round(ed.zoom * 100)}%
              </button>
              <i />
              <Icon
                title="Fit page"
                icon={Scan}
                onClick={() => ed.view(ed.fit, false)}
              />
              <Icon
                icon={full ? Minimize : Maximize}
                title="Fullscreen"
                onClick={() =>
                  full
                    ? document.exitFullscreen()
                    : document.documentElement.requestFullscreen()
                }
              />
            </footer>
          )}
        </article>
        {ed && inspector && (
          <div className="libraryPane inspector scrollable">
            <div className="row">
              <h2>Properties</h2>
              <span className="grow" />
              <Icon
                icon={PanelLeftClose}
                title="Hide properties"
                onClick={() => B(false)}
              />
            </div>
            <Inspector ed={ed} />
          </div>
        )}
      </main>
      {ed && present && <Present ed={ed} close={() => V(false)} />}
      {modal &&
        ed &&
        (modal === "Commands" ? (
          <Commands
            ed={ed}
            go={go}
            close={() => M("")}
            modal={M}
            open={() => file.current?.click()}
          />
        ) : modal === "Local recovery" ? (
          <Recovery ed={ed} close={() => M("")} />
        ) : (
          <Modals {...{ ed, modal }} close={() => M("")} />
        ))}
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
      {ed?.busy && <div className="busy" />}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<Studio />);
if (
  import.meta.env.PROD &&
  location.hostname !== "127.0.0.1" &&
  "serviceWorker" in navigator
)
  navigator.serviceWorker.register("./sw.js");

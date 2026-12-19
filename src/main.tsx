import { toggleType } from "./typography";
import { ContextMenu, contextualSelection, type MenuLocation } from "./context";
import { BrandPanel } from "./brand";
import { FramesPanel, placePhotos } from "./frames";
import { BulkPanel } from "./bulk";
import { GalleryHorizontal, Palette } from "lucide-react";
import { GuideSettings, Rulers } from "./layout-tools";
import { PagePreview, PageTitle, Film } from "./pages";
import { lazy, Suspense } from "react";
import { Clapperboard, Library, Scaling, Printer } from "lucide-react";
const PrintSetup = lazy(() =>
  import("./print").then((m) => ({ default: m.PrintSetup })),
);
const VideoEditor = lazy(() => import("./movie"));
const Projects = lazy(() =>
  import("./projects").then((m) => ({ default: m.Projects })),
);
const Variants = lazy(() =>
  import("./variants").then((m) => ({ default: m.Variants })),
);
import { Home } from "./home";
import { Commands } from "./shell";
import { Recovery, Inspector } from "./actions";
import { Watermark } from "./watermark";
import { Connection } from "./connection";
import { Command, Stamp, Search, Contrast, Save } from "lucide-react";
import { useState, useRef, useEffect, useLayoutEffect } from "react";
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
  Download,
  Plus,
  Minus,
  Magnet,
  Ruler,
  Maximize,
  Minimize,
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
import { Editor, isComponent, type Layer } from "./editor";
import { Panel } from "./panels";
import { Toolbar, Pop } from "./toolbar";
import { Icon, Range } from "./controls";
import { Tooltips } from "./tips";
import { Modals } from "./dialogs";
import "./style.css";

import "./suite.css";
import "./studio.css";
import "./workspace.css";
const tabs = {
  Templates: LayoutTemplate,
  Elements: Shapes,
  Text: Type,
  Images: ImageIcon,
  Frames: GalleryHorizontal,
  Draw: PenLine,
  Charts: ChartColumn,
  Brand: Palette,
  Layers,
  Watermark: Stamp,
};
function Studio() {
  const canvas = useRef<HTMLCanvasElement>(null),
    workspace = useRef<HTMLDivElement>(null),
    picker = useRef<HTMLInputElement>(null),
    file = useRef<HTMLInputElement>(null);
  const [ed, setEd] = useState<Editor>(),
    [, refresh] = useState(0),
    [menu, showMenu] = useState<MenuLocation>(),
    [panel, setPanel] = useState(""),
    [light, L] = useState(false),
    [batchRange, setRange] = useState(""),
    [modal, M] = useState(""),
    [toast, T] = useState(""),
    [pages, P] = useState(false),
    [full, U] = useState(false);
  const [inspector, B] = useState(false),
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
  const [footage, setFootage] = useState<File[]>([]);
  function video(files: File[] = []) {
    if (!ed || ed.busy) return;
    ed.run(async () => {
      if (ed.home) {
        await ed.changePage("new", 0, 1920, 1080);
        ed.title = "Untitled video";
      }
      setFootage(files);
      ed.setTool("Select");
      ed.c.discardActiveObject();
      ed.capture();
      M("Video");
    });
  }
  function openFiles(files: FileList | null) {
    if (!files?.length || !ed) return;
    const list = Array.from(files);
    if (list.some((f) => /^(video|audio)\//.test(f.type))) {
      video(list);
      return;
    }
    ed.run(async () => {
      if (ed.home && !/\.(aurora|json)$/i.test(list[0].name))
        await ed.changePage("new");
      for (const f of list)
        if (/\.(aurora|json)$/i.test(f.name)) {
          await ed.open(f);
          if (ed.suite.movie) {
            setFootage([]);
            M("Video");
          }
        } else if (!ed.page.locked) await ed.importImage(f);
    });
  }
  useLayoutEffect(() => {
    const editor = new Editor(canvas.current!);
    editor.showInspector = () => B((v) => !v);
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
  }, [
    ed,
    ed?.w,
    ed?.h,
    ed?.manual,
    ed?.index,
    ed?.home,
    !!panel,
    inspector,
    pages,
  ]);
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
      if (!ed.drawing || modal || ed.page.locked || isInput(e) || !ed.active)
        return;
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
      if (!ed.drawing || ed.page.locked || isInput(e) || modal) return;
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
        menu ||
        document.querySelector("dialog[open]") ||
        ed.busy ||
        (e.key === "Escape" && document.querySelector(".popup"))
      )
        return;
      const cmd = e.metaKey || e.ctrlKey,
        k = e.key.toLowerCase();
      if (ed.home) {
        if (cmd && k === "o") {
          e.preventDefault();
          file.current?.click();
        }
        return;
      }
      if (
        cmd &&
        ["b", "i", "u"].includes(k) &&
        ed.active instanceof IText &&
        ed.active.isEditing
      ) {
        e.preventDefault();
        toggleType(ed, ed.active, k);
        return;
      }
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
      if (k === "shift" || k === "alt") ed.modifiers(e);
      if (isInput(e)) return;
      if (!cmd && e.shiftKey && k === "r") {
        e.preventDefault();
        ed.guidesOn = !ed.guidesOn;
        ed.tick();
        return;
      }
      if (ed.page.locked) {
        if (cmd && (k === "z" || k === "y")) {
          e.preventDefault();
          ed.run(() => ed.undo(e.shiftKey || k === "y"));
        }
        return;
      }
      if (k === " " && !e.repeat && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        ed.setTool("Pan");
        return;
      }
      const a = ed.active;
      if (cmd) {
        if (e.altKey && (k === "c" || k === "v")) {
          e.preventDefault();
          if (k === "c") ed.copyStyle();
          else ed.run(() => ed.pasteStyle());
          return;
        }
        switch (k) {
          case "]":
          case "[":
            if (a) ed.reorder(k === "]" ? 2 : -2);
            break;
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
              (a && !isComponent(a) && a instanceof Group)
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
      if (e.key === "Shift" || e.key === "Alt") ed?.modifiers(e);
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
  }, [ed, modal, menu, ed?.home]);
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
      const sheet = area.querySelector<HTMLElement>(".sheet.active");
      if (sheet)
        area.scrollTop +=
          sheet.getBoundingClientRect().top -
          area.getBoundingClientRect().top +
          (sheet.offsetHeight - area.clientHeight) / 2;
    }
  }, [ed?.zoom]);
  useLayoutEffect(() => {
    if (!ed || ed.home) return;
    const area = workspace.current!;
    const stay = ed.stay;
    ed.stay = false;
    const timer = requestAnimationFrame(() => {
      const sheet = area.querySelector<HTMLElement>(".sheet.active");
      if (sheet && !stay) {
        const a = area.getBoundingClientRect(),
          b = sheet.getBoundingClientRect();
        if (b.top < a.top + 24 || b.bottom > a.bottom + 1)
          area.scrollTop += b.top - a.top - 42;
      }
      ed.c.calcOffset();
    });
    return () => cancelAnimationFrame(timer);
  }, [ed?.page.id, ed?.index, ed?.home]);
  useEffect(() => {
    if (!ed || ed.home) return;
    const area = workspace.current!;
    let timer = 0;
    function track() {
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (
          !ed ||
          ed.busy ||
          (ed.active instanceof IText && ed.active.isEditing) ||
          ed.tool !== "Select" ||
          ed.pages.length < 2 ||
          document.querySelector("dialog[open]")
        )
          return;
        const a = area.getBoundingClientRect();
        const current = area
          .querySelector<HTMLElement>(".sheet.active")
          ?.getBoundingClientRect();
        if (current && current.top >= a.top && current.bottom <= a.bottom)
          return;
        const focus = a.top + a.height * 0.44;
        const candidate = [
          ...area.querySelectorAll<HTMLElement>(".sheet"),
        ].find((e) => {
          const b = e.getBoundingClientRect();
          return b.top <= focus && b.bottom >= focus;
        });
        const i = ed.pages.findIndex((p) => candidate?.dataset.page === p.id);
        if (i >= 0 && i !== ed.index) {
          ed.stay = true;
          ed.run(() => ed.changePage("goto", i));
        }
      }, 165);
    }
    area.addEventListener("scroll", track);
    return () => {
      clearTimeout(timer);
      area.removeEventListener("scroll", track);
    };
  }, [ed, ed?.home]);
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
        if (
          ed &&
          !ed.page.locked &&
          e.target === ed.c.upperCanvasEl &&
          e.dataTransfer.files[0]?.type.startsWith("image/")
        ) {
          const hit = ed.c.searchPossibleTargets(
            ed.items.filter((o) => o.selectable && o.visible),
            ed.c.getScenePoint(e.nativeEvent),
          ).target;
          if (hit && (hit as Layer).role === "photo-frame") {
            placePhotos(ed, hit, e.dataTransfer.files);
            return;
          }
        }
        if (ed) openFiles(e.dataTransfer.files);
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
      {ed?.home && (
        <Home
          ed={ed}
          open={() => file.current?.click()}
          video={() => video()}
          projects={() => M("Projects")}
          custom={newDesign}
          recovery={() => M("Local recovery")}
          light={light}
          theme={() => L(!light)}
        />
      )}
      {ed && !ed.home && modal !== "Video" && (
        <header>
          <button
            className="brand"
            title="Home"
            aria-label="Home"
            onClick={() => {
              ed.setTool("Select");
              ed.c.discardActiveObject();
              setPanel("");
              B(false);
              P(false);
              ed.home = true;
              ed.tick();
            }}
          >
            <img src="./aurora.svg" alt="Aurora" />
            <span>Aurora</span>
          </button>
          <i />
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
                <button onClick={() => M("Projects")}>
                  <Library />
                  My projects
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
                <button onClick={() => M("Print setup")}>
                  <Printer />
                  Print setup
                </button>
                <button onClick={() => video()}>
                  <Clapperboard />
                  Video editor
                </button>
                <button
                  disabled={ed.page.locked}
                  onClick={() => M("Resize copies")}
                >
                  <Scaling />
                  Resize copies
                </button>
                <button
                  disabled={ed.page.locked}
                  onClick={() => go("Bulk create")}
                >
                  <Files />
                  Bulk create
                </button>
                <button
                  disabled={ed.page.locked}
                  onClick={() => M("Layout guides")}
                >
                  <Ruler />
                  Layout guides
                </button>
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
            <button
              disabled={ed.page.locked}
              className="resizeBtn"
              onClick={() => M("Resize")}
            >
              <Expand size={16} />
              Resize
            </button>
          )}
          <button
            className="openVideo"
            onClick={() => video()}
            aria-label="Video"
          >
            <Clapperboard size={16} />
            Video
          </button>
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
            aria-label="Commands"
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
          <button
            className="outline copy"
            aria-label="Copy image"
            onClick={() => ed.copyImage()}
          >
            <Copy size={16} />
            <span>Copy image</span>
          </button>
          <button
            className="primary download"
            aria-label="Download"
            onClick={() => M("Download")}
          >
            <Download size={17} />
            <span>Download</span>
          </button>
        </header>
      )}

      <main
        hidden={!ed || ed.home || modal === "Video"}
        className={ed?.page.locked ? "lockedPage" : ""}
      >
        {ed && (
          <>
            <nav inert={ed.page.locked}>
              {Object.entries(tabs).map(([name, I]) => (
                <button
                  key={name}
                  className={
                    name === panel ||
                    (name === "Elements" && panel === "Tables")
                      ? "chosen"
                      : ""
                  }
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
              <aside inert={ed.page.locked}>
                <div className="row panelTitle">
                  <h2>{panel === "Tables" ? "Elements" : panel}</h2>
                  <div className="grow" />
                  <Icon
                    title="Collapse panel"
                    icon={PanelLeftClose}
                    onClick={() => setPanel("")}
                  />
                </div>
                <div className="stack panel" key={panel}>
                  {panel === "Brand" ? (
                    <BrandPanel ed={ed} />
                  ) : panel === "Frames" ? (
                    <FramesPanel ed={ed} />
                  ) : panel === "Bulk create" ? (
                    <BulkPanel
                      ed={ed}
                      download={(range) => {
                        setRange(range);
                        M("Download");
                      }}
                    />
                  ) : panel === "Watermark" ? (
                    <Watermark ed={ed} />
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
          {ed && !ed.page.locked && (
            <div className="barArea">
              <Toolbar {...{ ed, go, upload }} />
            </div>
          )}
          <div
            onContextMenuCapture={(e) => {
              if (
                !ed ||
                ed.busy ||
                e.target instanceof HTMLInputElement ||
                (ed.active instanceof IText && ed.active.isEditing)
              )
                return;
              const sheet = (e.target as HTMLElement).closest(".sheet");
              if (sheet && !sheet.classList.contains("active")) return;
              e.preventDefault();
              showMenu(contextualSelection(ed, e.nativeEvent));
            }}
            onPointerDownCapture={(e) => {
              if (
                ed?.tool !== "Style" ||
                e.button !== 0 ||
                e.target !== ed.c.upperCanvasEl
              )
                return;
              e.stopPropagation();
              e.preventDefault();
              const { target } = ed.c.searchPossibleTargets(
                ed.items.filter((o) => o.selectable && o.visible),
                ed.c.getScenePoint(e.nativeEvent),
              );
              ed.select(target ? [target] : []);
              if (target) ed.run(() => ed.pasteStyle());
            }}
            ref={workspace}
            className={
              "workspace " +
              (ed?.tool === "Pan"
                ? "pan"
                : ed?.tool === "Style"
                  ? "paintingStyle"
                  : "")
            }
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
              {ed?.pages.map((p, index) =>
                p === ed.page ? null : (
                  <PagePreview key={p.id} {...{ p, index, ed }} />
                ),
              )}
              <div
                className={"sheet active" + (ed?.page.hidden ? " omitted" : "")}
                data-page={ed?.page.id}
                style={{ order: ed?.index, width: ed ? ed.w * ed.zoom : 0 }}
              >
                {ed && (
                  <PageTitle
                    ed={ed}
                    p={ed.page}
                    index={ed.index}
                    toggle={() => M("Resize")}
                  />
                )}
                <div
                  className="paper"
                  style={{ width: "fit-content", margin: "auto" }}
                >
                  <canvas ref={canvas} />
                  {ed?.guidesOn && (
                    <Rulers
                      key={ed.page.id}
                      ed={ed}
                      configure={() => M("Layout guides")}
                    />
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
                {ed && ed.index === ed.pages.length - 1 && (
                  <button
                    className="add"
                    onClick={() => ed.run(() => ed.changePage("add"))}
                  >
                    <Plus size={16} />
                    Add page
                  </button>
                )}
              </div>
              {ed && ed.index !== ed.pages.length - 1 && (
                <button
                  className="add endAdd"
                  style={{
                    order: ed.pages.length,
                    width: ed.pages.at(-1)!.w * ed.pageZoom(ed.pages.at(-1)!),
                  }}
                  onClick={() =>
                    ed.run(async () => {
                      await ed.changePage("goto", ed.pages.length - 1);
                      await ed.changePage("add");
                    })
                  }
                >
                  <Plus size={16} />
                  Add page
                </button>
              )}
            </div>
          </div>
          {ed && pages && <Film ed={ed} />}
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
                className="layoutToggle"
                icon={Ruler}
                title="Toggle rulers and guides"
                active={ed.guidesOn}
                aria-pressed={ed.guidesOn}
                onClick={() => {
                  ed.guidesOn = !ed.guidesOn;
                  ed.tick();
                }}
              />
              <Icon
                icon={Magnet}
                title="Snap to guides"
                active={ed.snapping}
                aria-pressed={ed.snapping}
                onClick={() => {
                  ed.snapping = !ed.snapping;
                  ed.tick();
                }}
              />
              <i />
              <Icon
                icon={Minus}
                title="Zoom out"
                onClick={() => zoom(ed.zoom / 1.2)}
              />
              <Range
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
        {ed && inspector && !ed.page.locked && (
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
      {modal &&
        ed &&
        (["Video", "Projects", "Resize copies", "Print setup"].includes(
          modal,
        ) ? (
          <Suspense fallback={<div className="busy" />}>
            {modal === "Print setup" ? (
              <PrintSetup ed={ed} close={() => M("")} />
            ) : modal === "Video" ? (
              <VideoEditor
                key={ed.projectKey}
                ed={ed}
                files={footage}
                close={() => {
                  setFootage([]);
                  M("");
                }}
              />
            ) : modal === "Projects" ? (
              <Projects ed={ed} close={() => M("")} />
            ) : (
              <Variants ed={ed} close={() => M("")} />
            )}
          </Suspense>
        ) : modal === "Commands" ? (
          <Commands
            ed={ed}
            go={go}
            close={() => M("")}
            modal={M}
            open={() => file.current?.click()}
          />
        ) : modal === "Layout guides" ? (
          <GuideSettings ed={ed} close={() => M("")} />
        ) : modal === "Local recovery" ? (
          <Recovery ed={ed} close={() => M("")} />
        ) : (
          <Modals
            {...{ ed, modal, batchRange }}
            close={() => {
              setRange("");
              M("");
            }}
          />
        ))}
      {ed && menu && (
        <ContextMenu
          ed={ed}
          location={menu}
          close={() => showMenu(undefined)}
          go={go}
          modal={M}
        />
      )}
      <Tooltips />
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

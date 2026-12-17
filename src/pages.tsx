import { useEffect, useRef, useState } from "react";
import {
  ChevronUp,
  ChevronDown,
  Lock,
  LockOpen,
  CopyPlus,
  Plus,
  Eye,
  EyeOff,
  Trash2,
  SlidersHorizontal,
} from "lucide-react";
import { Editor, Page } from "./editor";
import { Icon } from "./controls";
import { renderPage } from "./render";

export function PageTitle({
  ed,
  p,
  index,
  toggle,
}: {
  ed: Editor;
  p: Page;
  index: number;
  toggle?: () => void;
}) {
  const active = p === ed.page;
  const run = (act: Parameters<Editor["changePage"]>[0]) => () =>
    ed.run(async () => {
      if ((act === "copy" || act === "add" || act === "delete") && !active)
        await ed.changePage("goto", index);
      await ed.changePage(act, index);
    });
  function rename(name: string) {
    if (name === p.name || (!p.name && !name)) return;
    const prev = ed.state;
    ed.pages = ed.pages.map((page) => (page === p ? { ...page, name } : page));
    ed.history(prev, "page-title" + p.id);
  }
  return (
    <div
      className={
        "row pageMeta" + (p.w * ed.pageZoom(p) < 465 ? " compactMeta" : "")
      }
    >
      <button className="pageNo" onClick={run("goto")}>
        Page {index + 1}
      </button>
      <input
        aria-label={"Page " + (index + 1) + " title"}
        maxLength={96}
        value={p.name || ""}
        onChange={(e) => rename(e.target.value)}
        placeholder={p.w * ed.pageZoom(p) < 450 ? "Title" : "Add page title"}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
      {active && (
        <button disabled={p.locked} className="dimensions" onClick={toggle}>
          {ed.w} × {ed.h} px
        </button>
      )}
      <div className="grow" />
      {active && (
        <Icon
          icon={SlidersHorizontal}
          title="Properties"
          onClick={() => ed.showInspector()}
        />
      )}
      {ed.pages.length > 1 && (
        <>
          <Icon
            title="Move page up"
            icon={ChevronUp}
            disabled={!index}
            onClick={run("up")}
          />
          <Icon
            title="Move page down"
            icon={ChevronDown}
            disabled={index === ed.pages.length - 1}
            onClick={run("down")}
          />
          <Icon
            title={p.hidden ? "Show page" : "Hide page from export"}
            icon={p.hidden ? EyeOff : Eye}
            active={p.hidden}
            onClick={run("hide")}
          />
        </>
      )}
      <Icon
        icon={p.locked ? Lock : LockOpen}
        title={p.locked ? "Unlock page" : "Lock page"}
        active={p.locked}
        onClick={run("lock")}
      />
      <Icon title="Duplicate page" icon={CopyPlus} onClick={run("copy")} />
      <Icon
        title="Delete page"
        icon={Trash2}
        disabled={ed.pages.length === 1 || p.locked}
        onClick={run("delete")}
      />
      <Icon title="Insert blank page" icon={Plus} onClick={run("add")} />
    </div>
  );
}
export function PagePreview({
  ed,
  p,
  index,
}: {
  ed: Editor;
  p: Page;
  index: number;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const [src, S] = useState("");
  useEffect(() => {
    let active = true;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0].isIntersecting) return;
        observer.disconnect();
        renderPage(p, Math.min(2000, Math.max(p.w, p.h)))
          .then((v) => {
            if (active) S(v);
          })
          .catch(() => {
            if (active) ed.toast("Preview unavailable");
          });
      },
      { rootMargin: "600px 0px" },
    );
    observer.observe(ref.current!);
    return () => {
      observer.disconnect();
      active = false;
    };
  }, [p.json]);
  return (
    <div
      className={"sheet inactive" + (p.hidden ? " omitted" : "")}
      style={{ order: index, width: p.w * ed.pageZoom(p) }}
      data-page={p.id}
    >
      <PageTitle {...{ ed, p, index }} />
      <button
        className="pagePreview"
        aria-label={"Edit page " + (index + 1)}
        ref={ref}
        style={{ height: p.h * ed.pageZoom(p), width: p.w * ed.pageZoom(p) }}
        onClick={(e) => {
          const pos = e.currentTarget.getBoundingClientRect(),
            x = (e.clientX - pos.left) / pos.width,
            y = (e.clientY - pos.top) / pos.height;
          ed.run(async () => {
            ed.stay = true;
            await ed.changePage("goto", index);
            if (p.locked || !e.detail) return;
            requestAnimationFrame(() => {
              ed.c.calcOffset();
              const r = ed.c.upperCanvasEl.getBoundingClientRect();
              const found = ed.c.findTarget(
                new MouseEvent("mousedown", {
                  clientX: r.left + r.width * x,
                  clientY: r.top + r.height * y,
                }),
              );
              const obj = found?.target;
              if (obj?.selectable) ed.select([obj]);
            });
          });
        }}
      >
        {(src || p.thumb) && <img src={src || p.thumb} alt="" />}
      </button>
    </div>
  );
}

function FilmTile({ ed, p, index }: { ed: Editor; p: Page; index: number }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [src, S] = useState("");
  useEffect(() => {
    S("");
    if (p.thumb) return;
    let live = true;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        renderPage(p, 180)
          .then((v) => {
            if (live) S(v);
          })
          .catch(() => {});
      },
      { rootMargin: "160px" },
    );
    observer.observe(ref.current!);
    return () => {
      live = false;
      observer.disconnect();
    };
  }, [p.json, p.thumb]);
  useEffect(() => {
    if (p === ed.page && ref.current) {
      const parent = ref.current.parentElement!;
      const box = ref.current.getBoundingClientRect(),
        container = parent.getBoundingClientRect();
      if (box.left < container.left || box.right > container.right)
        parent.scrollLeft +=
          box.left - container.left + (box.width - container.width) / 2;
    }
  }, [ed.index, ed.pages.length]);
  return (
    <button
      ref={ref}
      className={(p === ed.page ? "chosen " : "") + (p.hidden ? "omitted" : "")}
      title={p.name || "Page " + (index + 1)}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("application/x-aurora-page", p.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("application/x-aurora-page")) {
          e.preventDefault();
          e.currentTarget.classList.add("moveHere");
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node))
          e.currentTarget.classList.remove("moveHere");
      }}
      onDrop={(e) => {
        const from = ed.pages.findIndex(
          (v) => v.id === e.dataTransfer.getData("application/x-aurora-page"),
        );
        e.currentTarget.classList.remove("moveHere");
        if (from < 0) return;
        e.stopPropagation();
        e.preventDefault();
        ed.movePage(from, index);
      }}
      onClick={() => ed.run(() => ed.changePage("goto", index))}
    >
      {(p.thumb || src) && (
        <img draggable={false} alt="" src={p.thumb || src} />
      )}
      <span>
        {index + 1}
        {p.name ? " · " + p.name : ""}
      </span>
      {p.locked && <Lock size={13} />}
      {p.hidden && <EyeOff size={13} />}
    </button>
  );
}
export function Film({ ed }: { ed: Editor }) {
  return (
    <div className="film">
      {ed.pages.map((p, i) => (
        <FilmTile key={p.id} ed={ed} index={i} p={p} />
      ))}
      <Icon
        icon={Plus}
        title="New page"
        onClick={() => ed.run(() => ed.changePage("add"))}
      />
    </div>
  );
}

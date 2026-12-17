import { useState, useEffect, useRef } from "react";
import {
  CopyPlus,
  Play,
  ChevronLeft,
  ChevronRight,
  Download,
  Plus,
  X,
  ArrowUp,
  ArrowDown,
  Trash2,
  Maximize,
  Clock,
  FileText,
} from "lucide-react";
import { Editor, Page, saveBlob } from "./editor";
import {
  stage,
  renderPage,
  Source,
  summary,
  updatePage,
  slidePage,
  themes,
} from "./links";
import { esc, linkTo } from "./project";
import { Icon, Options } from "./controls";
import { IText, Rect } from "fabric";

const deckPages = (ed: Editor) =>
  ed.pages.filter((p) => p.deck === ed.page.deck);
async function exportDeck(ed: Editor, format: string) {
  const pages = deckPages(ed);
  if (format === "PowerPoint") {
    const { default: Pptx } = await import("pptxgenjs"),
      doc = new Pptx();
    const ratio = pages[0].w / pages[0].h;
    doc.defineLayout({ name: "Aurora", width: 12, height: 12 / ratio });
    doc.layout = "Aurora";
    for (const p of pages) {
      const slide = doc.addSlide(),
        sc = await stage(p),
        k = Math.min(12 / p.w, 12 / ratio / p.h);
      if (typeof sc.backgroundColor === "string")
        slide.background = { color: sc.backgroundColor.slice(1) };
      else {
        slide.addImage({
          data: await renderPage(p),
          x: 0,
          y: 0,
          w: p.w * k,
          h: p.h * k,
        });
        await sc.dispose();
        continue;
      }
      for (const o of sc.getObjects()) {
        if (!o.visible) continue;
        const b = o.getBoundingRect(),
          pos = {
            x: b.left * k,
            y: b.top * k,
            w: b.width * k,
            h: b.height * k,
          };
        if (
          o instanceof IText &&
          typeof o.fill === "string" &&
          !o.angle &&
          !o.path &&
          !o.flipX &&
          !o.flipY &&
          !o.shadow &&
          !o.stroke
        ) {
          slide.addText(o.text, {
            ...pos,
            fontFace: o.fontFamily,
            fontSize: o.fontSize * o.scaleY * k * 72,
            bold: +o.fontWeight > 549,
            italic: o.fontStyle === "italic",
            color: o.fill.slice(1),
            align:
              o.textAlign === "center"
                ? "center"
                : o.textAlign === "right"
                  ? "right"
                  : "left",
            margin: 0,
            transparency: (1 - o.opacity) * 100,
            fit: "shrink",
          });
        } else if (
          o instanceof Rect &&
          typeof o.fill === "string" &&
          !o.angle &&
          !o.stroke &&
          !o.shadow
        )
          slide.addShape(o.rx ? "roundRect" : "rect", {
            ...pos,
            line: { transparency: 100 },
            fill: {
              color: o.fill.slice(1),
              transparency: (1 - o.opacity) * 100,
            },
          });
        else
          slide.addImage({
            ...pos,
            data: o.toDataURL({
              format: "png",
              multiplier: Math.min(2, 2000 / b.width),
            }),
          });
      }
      await sc.dispose();
    }
    await doc.writeFile({ fileName: ed.title + ".pptx" });
    return;
  }
  if (format === "PDF") {
    const { jsPDF } = await import("jspdf");
    let doc: InstanceType<typeof jsPDF> | undefined;
    for (const p of pages) {
      const orientation = p.w > p.h ? "landscape" : "portrait";
      if (!doc)
        doc = new jsPDF({
          unit: "px",
          format: [p.w, p.h],
          orientation,
          hotfixes: ["px_scaling"],
        });
      else doc.addPage([p.w, p.h], orientation);
      doc.addImage(await renderPage(p, 2200), "PNG", 0, 0, p.w, p.h);
    }
    doc?.save(ed.title + ".pdf");
    return;
  }
  const images = [];
  for (const p of pages)
    images.push(
      '<img alt="Slide ' +
        (images.length + 1) +
        '" src="' +
        (await renderPage(p, 1920)) +
        '">',
    );
  const html =
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    esc(ed.title) +
    "</title><style>body{margin:0;background:#111}img{display:none;width:100%;height:100dvh;object-fit:contain}img:first-child{display:block}</style><body>" +
    images.join("") +
    '<script>const slides=[...document.images];let i=0;function move(d){slides[i].style.display="none";i=(slides.length+i+d)%slides.length;slides[i].style.display="block"}onclick=()=>move(1);onkeydown=e=>{if(["ArrowRight"," "].includes(e.key))move(1);if(e.key==="ArrowLeft")move(-1)}</script></body></html>';
  saveBlob(new Blob([html], { type: "text/html" }), ed.title + " slides.html");
}
export function Present({ ed, close }: { ed: Editor; close: () => void }) {
  const pages = deckPages(ed),
    [i, I] = useState(Math.max(0, pages.indexOf(ed.page))),
    [src, S] = useState(""),
    [notes, N] = useState(false),
    [time, T] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  function move(delta: number) {
    I((v) => Math.min(pages.length - 1, Math.max(0, v + delta)));
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight" || e.key === " ") {
        e.preventDefault();
        move(1);
      }
      if (e.key === "ArrowLeft") move(-1);
    };
    window.addEventListener("keydown", key);
    const id = setInterval(() => T((n) => n + 1), 1000);
    return () => {
      window.removeEventListener("keydown", key);
      clearInterval(id);
    };
  }, []);
  useEffect(() => {
    let alive = true;
    renderPage(pages[i], 1920).then((v) => alive && S(v));
    return () => {
      alive = false;
    };
  }, [i]);
  return (
    <div className={"presenter " + ed.suite.transition} ref={ref}>
      <div className="stageArea" onClick={() => move(1)}>
        {src && (
          <img alt={"Slide " + (i + 1)} key={src.slice(-64) + i} src={src} />
        )}
      </div>
      {notes && (
        <div className="speaker">{pages[i].speaker || "No speaker notes"}</div>
      )}
      <div className="row">
        <Clock size={15} />
        {Math.floor(time / 60)}:{String(time % 60).padStart(2, "0")}
        <span className="grow" />
        <Icon
          title="Previous slide"
          icon={ChevronLeft}
          disabled={!i}
          onClick={() => move(-1)}
        />
        {i + 1} / {pages.length}
        <Icon
          title="Next slide"
          icon={ChevronRight}
          disabled={i === pages.length - 1}
          onClick={() => move(1)}
        />
        <span className="grow" />
        <Icon
          title="Speaker notes"
          icon={FileText}
          active={notes}
          onClick={() => N(!notes)}
        />
        <Icon
          title="Full screen"
          icon={Maximize}
          onClick={() =>
            document.fullscreenElement
              ? document.exitFullscreen()
              : ref.current?.requestFullscreen()
          }
        />
        <Icon title="End presentation" icon={X} onClick={close} />
      </div>
    </div>
  );
}
function Mini({ p }: { p: Page }) {
  const [src, S] = useState("");
  useEffect(() => {
    let active = true;
    if (!p.thumb) renderPage(p, 236).then((v) => active && S(v));
    return () => {
      active = false;
    };
  }, [p]);
  return p.thumb || src ? <img alt="" src={p.thumb || src} /> : null;
}
export function Slides({ ed, present }: { ed: Editor; present: () => void }) {
  const pages = deckPages(ed),
    p = ed.page,
    index = pages.indexOf(p),
    [fmt, F] = useState("PDF");
  function move(d: number) {
    const order = ed.pages.slice(),
      to = order.indexOf(pages[index + d]),
      prev = ed.state;
    order.splice(ed.index, 1);
    order.splice(to, 0, p);
    ed.pages = order;
    ed.index = to;
    ed.history(prev);
  }
  async function theme(t: string) {
    const prior = ed.state,
      colors = themes[t];
    const all = ed.pages.map((p) => {
      if (!pages.includes(p)) return p;
      const objects = p.json.objects.map((o: any) =>
        o.sourceRole === "decoration"
          ? { ...o, stroke: colors[2] }
          : o.type === "IText" || o.type === "Textbox"
            ? {
                ...o,
                fill: ["section", "number"].includes(o.sourceRole)
                  ? colors[2]
                  : colors[1],
              }
            : o.backdrop
              ? { ...o, visible: false }
              : o,
      );
      return {
        ...p,
        thumb: undefined,
        json: { ...p.json, objects, background: colors[0] },
      };
    });
    await ed.restore({
      ...prior,
      pages: all,
      suite: { ...prior.suite, theme: t },
    });
    ed.commit(prior);
  }
  return (
    <>
      <button className="wide primary" onClick={present}>
        <Play size={15} />
        Present
      </button>
      <div className="slideList">
        {pages.map((page, i) => (
          <button
            className={page === p ? "chosen" : ""}
            key={page.id}
            onClick={() =>
              ed.run(() => ed.changePage("goto", ed.pages.indexOf(page)))
            }
          >
            <span>{i + 1}</span>
            <Mini p={page} />
            <span>{page.name || "Slide " + (i + 1)}</span>
          </button>
        ))}
      </div>
      <div className="row">
        <Icon
          title="Add title slide"
          icon={Plus}
          onClick={() =>
            ed.run(async () => {
              const page = await slidePage(
                ed,
                { title: "New slide", text: "Add your message" },
                index + 1,
              );
              const before = ed.state,
                all = ed.pages.slice();
              all.splice(ed.index + 1, 0, { ...page, deck: p.deck });
              await ed.restore(
                { ...before, pages: all, index: ed.index + 1 },
                true,
              );
              ed.commit(before);
            })
          }
        />
        <Icon
          title="Duplicate slide"
          icon={CopyPlus}
          onClick={() => ed.run(() => ed.changePage("copy"))}
        />
        <Icon
          title="Move earlier"
          icon={ArrowUp}
          disabled={index === 0}
          onClick={() => move(-1)}
        />
        <Icon
          title="Move later"
          icon={ArrowDown}
          disabled={index === pages.length - 1}
          onClick={() => move(1)}
        />
        <Icon
          title="Delete slide"
          disabled={pages.length === 1}
          icon={Trash2}
          onClick={() => ed.run(() => ed.changePage("delete"))}
        />
      </div>
      <Source
        ed={ed}
        link={p.link}
        local={p.json.objects
          .filter((o: any) => ["heading", "body"].includes(o.sourceRole))
          .map((o: any) => o.text)
          .join(" · ")}
        change={(n, keep) =>
          ed.run(async () => {
            if (!n || keep) {
              ed.metadata({ link: n ? linkTo(n) : undefined });
              return;
            }
            const next = await slidePage(
              ed,
              { title: n.title, text: summary(n), note: n },
              index,
            );
            const objs = p.json.objects
              .filter(
                (o: any) =>
                  o.sourceRole !== "image" ||
                  next.json.objects.some((v: any) => v.sourceRole === "image"),
              )
              .map((o: any) => {
                const val = next.json.objects.find(
                  (f: any) => f.sourceRole === o.sourceRole,
                );
                if (!o.sourceRole || !val) return o;
                if (o.sourceRole === "image")
                  return {
                    ...val,
                    uid: o.uid,
                    left: o.left,
                    top: o.top,
                    angle: o.angle,
                  };
                return o.text !== undefined ? { ...o, text: val.text } : o;
              });
            if (!objs.some((o: any) => o.sourceRole === "image")) {
              const img = next.json.objects.find(
                (o: any) => o.sourceRole === "image",
              );
              if (img) objs.push(img);
            }
            await updatePage(ed, {
              ...p,
              thumb: undefined,
              name: n.title,
              link: linkTo(n),
              json: { ...p.json, objects: objs },
            });
          })
        }
      />
      <textarea
        rows={3}
        placeholder="Private speaker notes"
        value={p.speaker || ""}
        onChange={(e) =>
          ed.metadata({ speaker: e.target.value }, "speaker" + p.id)
        }
      />
      <h3>Deck theme</h3>
      <div className="themeGrid">
        {Object.entries(themes).map(([t, c]) => (
          <button
            key={t}
            style={{ background: c[0], color: c[1] }}
            onClick={() => ed.run(() => theme(t))}
          >
            {t}
          </button>
        ))}
      </div>
      <Options
        value={ed.suite.transition}
        items={["Fade", "Rise", "None"]}
        set={(transition) => ed.patch({ transition })}
      />
      <h3>Share slides</h3>
      <Options items={["PDF", "HTML", "PowerPoint"]} value={fmt} set={F} />
      {fmt === "PowerPoint" && (
        <p>
          Basic text and rectangles stay editable. Complex layers become
          pictures. Install matching fonts for best results.
        </p>
      )}
      <button
        className="wide outline"
        onClick={() => ed.run(() => exportDeck(ed, fmt))}
      >
        <Download size={15} />
        Export {fmt}
      </button>
    </>
  );
}

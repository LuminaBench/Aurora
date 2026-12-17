import { waveGraph } from "./wave";
import { useState } from "react";
import { ArrowUpRight, Link2, Unlink, RefreshCw } from "lucide-react";
import { FabricImage, Path, Textbox, StaticCanvas } from "fabric";
import {
  uid,
  plain,
  linkTo,
  Note,
  Link,
  NodeData,
  makeNote,
  stamp,
} from "./project";
import { Editor, Page, preload } from "./editor";
import { loadFont } from "./library";
import { outline } from "./ink";
import { Dialog } from "./controls";

export function exampleNotes() {
  return [
    [
      "Frequency and pitch",
      "Frequency counts how many cycles pass in a second. A faster vibration gives a pure tone a higher pitch.",
      "A 200 Hz wave completes two cycles in 10 ms.",
    ],
    [
      "Amplitude and loudness",
      "Amplitude measures the peak change from the resting pressure. A larger amplitude at the same frequency generally sounds louder.",
      "Taller peaks change the amplitude. Keep the spacing between peaks constant.",
    ],
    [
      "Time for one cycle",
      "The period is the time between successive peaks. It is the reciprocal of the frequency.",
      "A period of 5 ms corresponds to 200 Hz.",
    ],
  ].map(([title, text, detail], i) => ({
    ...makeNote(
      title,
      "<p>" + text + "</p><h2>Example</h2><p>" + detail + "</p>",
      "Physics",
      "Waves & sound",
    ),
    wave: { frequency: 200, amplitude: i === 1 ? 0.95 : 0.68 },
  }));
}
export function currentNote(ed: Editor) {
  return ed.suite.notes.find((p) => p.id === ed.noteId) || ed.suite.notes[0];
}
export const noteGroup = (ed: Editor, p = currentNote(ed)) =>
  ed.suite.notes.filter(
    (t) => t.subject === p?.subject && t.section === p?.section,
  );
export const summary = (p: Note) =>
  plain(p.body).split("\n").filter(Boolean).join(" ");
export function studyCards(ed: Editor, notes: Note[]) {
  const cards = notes
    .filter((p) => summary(p))
    .map((p) => ({
      id: uid(),
      q: "Explain " + p.title.toLowerCase() + ".",
      a: summary(p),
      link: linkTo(p),
      interval: 0,
      due: 0,
    }));
  if (!cards.length) {
    ed.toast("Write a note first");
    return;
  }
  ed.patch({ cards: [...cards, ...ed.suite.cards] });
  ed.noteId = cards[0].link.from;
  ed.switch("Notebook");
}
export function useNotes(
  ed: Editor,
  notes: Note[],
  where: "Board" | "Slides" | "Website",
) {
  if (!notes.length) return;
  if (where === "Slides") {
    ed.run(() =>
      makeDeck(
        ed,
        notes.map((p) => ({
          title: p.title,
          text: summary(p),
          link: linkTo(p),
          note: p,
        })),
      ),
    );
    return;
  }
  if (where === "Board") {
    const base = ed.suite.nodes.reduce(
      (v, o) => Math.max(v, o.y + o.h + 160),
      0,
    );
    const nodes: NodeData[] = notes.map((p, i) => ({
      id: uid(),
      title: p.title,
      text: summary(p),
      x: (i % 3) * 318,
      y: base + Math.floor(i / 3) * 280,
      w: 268,
      h: 216,
      kind: "Note",
      color: ["#cfbaff", "#ade4d3", "#ffdc99"][i % 3],
      link: linkTo(p),
      photo: notePicture(p),
    }));
    const topic: NodeData = {
      id: uid(),
      title: notes[0].section,
      text: "",
      x: Math.min(nodes.length - 1, 2) * 159,
      y: base - 148,
      w: 268,
      h: 82,
      kind: "Topic",
      color: "#a8c6ff",
    };
    ed.patch({
      nodes: [...ed.suite.nodes, topic, ...nodes],
      edges: [
        ...ed.suite.edges,
        ...nodes.map((n) => ({ a: topic.id, b: n.id, label: "" })),
      ],
    });
  } else {
    const sections = notes.map((p) => ({
      id: uid(),
      title: p.title,
      body: summary(p),
      link: linkTo(p),
      image: notePicture(p),
    }));
    ed.patch({
      site: {
        ...ed.suite.site,
        brand: notes[0].section,
        description: notes[0].title,
        sections,
      },
    });
  }
  ed.switch(where);
}
export function notePicture(n: Note) {
  if (n.composite) return n.composite;
  if (!n.drawing.length)
    return n.photo || (n.wave ? waveGraph(n.wave).toDataURL() : undefined);
  const c = document.createElement("canvas");
  c.width = 1200;
  c.height = 420;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, c.width, c.height);
  for (const s of n.drawing) {
    ctx.fillStyle = s.color;
    ctx.fill(new Path2D(outline(s.points, s.width)));
  }
  return c.toDataURL();
}
export function Source({
  ed,
  link,
  change,
  onVisit,
  local,
}: {
  local?: string;
  onVisit?: () => void;
  ed: Editor;
  link?: Link;
  change: (p?: Note, keep?: boolean) => void;
}) {
  const [open, O] = useState(false);
  if (!link) return null;
  const p = ed.suite.notes.find((n) => n.id === link.from),
    changed = p && stamp(p) !== link.stamp;
  return (
    <div className="sourceLink row">
      <button
        disabled={!p}
        onClick={() => {
          if (p) {
            onVisit?.();
            ed.noteId = p.id;
            ed.switch("Notebook");
          }
        }}
      >
        <Link2 size={14} />
        {p ? "Source note" : "Source missing"}
        <ArrowUpRight size={13} />
      </button>
      {changed && (
        <button className="chosen" onClick={() => O(true)}>
          Review
        </button>
      )}
      <button title="Detach" onClick={() => change()}>
        <Unlink size={14} />
      </button>
      {open && p && (
        <Dialog title="Review source changes" close={() => O(false)}>
          {local && (
            <>
              <p>Current version</p>
              <div className="reviewText">{local}</div>
            </>
          )}
          <p>Latest note</p>
          <h2>{p.title}</h2>
          <p className="reviewText">{summary(p)}</p>
          {notePicture(p) && (
            <img className="linkedImage" src={notePicture(p)} />
          )}
          <button
            className="wide primary"
            onClick={() => {
              O(false);
              change(p);
            }}
          >
            <RefreshCw size={16} />
            Update from note
          </button>
          <button
            onClick={() => {
              O(false);
              change(p, true);
            }}
          >
            Keep current version
          </button>
        </Dialog>
      )}
    </div>
  );
}
export const themes: Record<string, string[]> = {
  Midnight: ["#17132f", "#f8f4ff", "#b19aff"],
  Paper: ["#f9f6ee", "#22221c", "#c34923"],
  Marine: ["#0d302f", "#f5f8e0", "#a4ecbe"],
  Ink: ["#ffffff", "#171921", "#3757e7"],
};
export async function stage(p: Page) {
  const sc = new StaticCanvas(undefined, {
    width: p.w,
    height: p.h,
    enableRetinaScaling: false,
    renderOnAddRemove: false,
  });
  await preload(p.json);
  await sc.loadFromJSON(p.json);
  sc.renderAll();
  return sc;
}
export async function renderPage(p: Page, width = 1600) {
  const sc = await stage(p);
  try {
    return sc.toDataURL({
      multiplier: Math.min(width / p.w, width / p.h),
      format: "png",
    });
  } finally {
    await sc.dispose();
  }
}
export type SlideInput = {
  title: string;
  text: string;
  note?: Note;
  link?: Link;
  photo?: string;
};
export async function slidePage(
  ed: Editor,
  item: SlideInput,
  i: number,
): Promise<Page> {
  const [bg, fg, accent] = themes[ed.suite.theme] || themes.Midnight;
  const sc = new StaticCanvas(undefined, {
    width: 1600,
    height: 900,
    backgroundColor: bg,
    enableRetinaScaling: false,
    renderOnAddRemove: false,
  });
  await loadFont("Instrument Serif");
  const photo = item.note ? notePicture(item.note) : item.photo;
  function line(
    role: string,
    text: string,
    x: number,
    y: number,
    size: number,
    width: number,
    fill: string,
    h: number,
  ) {
    const t = new Textbox(text, {
      originX: "left",
      originY: "top",
      fontFamily: role === "heading" ? "Instrument Serif" : "Inter",
      left: x,
      top: y,
      fontSize: size,
      width,
      fill,
      lineHeight: 1.22,
      strokeWidth: 0,
      charSpacing: role === "section" ? 120 : 0,
    });
    while (t.height > h && t.fontSize > 18) t.set("fontSize", t.fontSize - 2);
    t.set({ sourceRole: role, uid: uid() });
    sc.add(t);
  }
  line(
    "section",
    (
      item.note?.section ||
      ed.suite.notes.find((p) => p.id === item.link?.from)?.section ||
      ed.title
    )
      .toUpperCase()
      .slice(0, 65),
    98,
    72,
    23,
    1240,
    accent,
    90,
  );
  line("number", String(i + 1).padStart(2, "0"), 1420, 72, 24, 108, accent, 70);
  line("heading", item.title, 94, 185, 119, photo ? 775 : 1400, fg, 248);
  line(
    "body",
    item.text.length > 460 ? item.text.slice(0, 457) + "…" : item.text,
    102,
    460,
    39,
    photo ? 745 : 1190,
    fg,
    266,
  );
  if (photo) {
    const img = await FabricImage.fromURL(photo);
    img.scale(Math.min(610 / img.width, 560 / img.height));
    img.set({ left: 1190, top: 450, uid: uid(), sourceRole: "image" });
    sc.add(img);
  }
  for (let j = 0; j < 11; j++) {
    const p = new Path(
      Array.from(
        { length: 161 },
        (_, x) =>
          (x ? "L" : "M") +
          x * 10 +
          " " +
          (Math.sin(x * 0.106 + j * 0.09 + i * 0.55) * 43 + j * 6),
      ).join(" "),
      {
        stroke: accent,
        strokeWidth: 2,
        fill: null,
        opacity: 1 - j * 0.07,
        left: 800,
        top: 800 + j * 6,
      },
    );
    p.set({
      uid: uid(),
      sourceRole: "decoration",
      evented: false,
      selectable: false,
    });
    sc.add(p);
  }
  const page: Page = {
    id: uid(),
    name: item.title,
    w: 1600,
    h: 900,
    speaker: item.text,
    link: item.link,
    json: sc.toObject(),
    thumb: sc.toDataURL({ multiplier: 0.12, format: "png" }),
  };
  await sc.dispose();
  return page;
}
export async function makeDeck(ed: Editor, items: SlideInput[]) {
  if (!items.length) {
    ed.toast("Add material first");
    return;
  }
  const prior = ed.state,
    pages: Page[] = [],
    deck = uid();
  for (const item of items)
    pages.push({ ...(await slidePage(ed, item, pages.length)), deck });
  await ed.restore(
    { ...prior, index: prior.pages.length, pages: [...prior.pages, ...pages] },
    true,
  );
  ed.commit(prior);
  ed.switch("Slides");
}
export async function updatePage(ed: Editor, p: Page) {
  const before = ed.state;
  await ed.restore(
    { ...before, pages: before.pages.map((v) => (v === ed.page ? p : v)) },
    true,
  );
  ed.commit(before);
}

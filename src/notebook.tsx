import { WaveLab } from "./wave";
import { useState, useRef, useEffect } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TableKit } from "@tiptap/extension-table";
import Details, {
  DetailsContent,
  DetailsSummary,
} from "@tiptap/extension-details";
import Image from "@tiptap/extension-image";
import Highlight from "@tiptap/extension-highlight";
import Mathematics from "@tiptap/extension-mathematics";
import "katex/dist/katex.min.css";
import {
  BookOpen,
  Plus,
  FileText,
  ChevronDown,
  Network,
  Presentation,
  Globe,
  Layers,
  PenLine,
  Trash2,
  Undo2,
  Download,
  Bold,
  Italic,
  Highlighter,
  Heading2,
  List,
  Code,
  Table,
  Sigma,
  ImagePlus,
  Paperclip,
  Mic,
  Square,
  Link2,
  FileUp,
  Menu,
  ChevronRight,
  PanelLeft,
  ArrowRight,
} from "lucide-react";
import { Editor, dataURL, saveBlob } from "./editor";
import {
  Stroke,
  uid,
  Note,
  makeNote,
  esc,
  clean,
  plain,
  linkTo,
  imageSrc,
} from "./project";
import {
  currentNote,
  exampleNotes,
  noteGroup,
  studyCards,
  Source,
  useNotes,
  summary,
} from "./links";
import { Icon, Dialog, SearchBox, Swatch } from "./controls";
import { Pop } from "./toolbar";
import { outline } from "./ink";

export async function readPdf(file: File, subject: string) {
  const pdf = await import("pdfjs-dist");
  pdf.GlobalWorkerOptions.workerSrc = (
    await import("pdfjs-dist/build/pdf.worker.min.mjs?url")
  ).default;
  const doc = await pdf.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    isEvalSupported: false,
  }).promise;
  try {
    const result: Note[] = [];
    if (doc.numPages > 100)
      throw Error("Split the PDF into sections of up to 100 pages");
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i),
        v = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({
        scale: 1600 / Math.max(v.width, v.height),
      });
      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvas, viewport }).promise;
      const text = (await page.getTextContent()).items
        .map((o) => ("str" in o ? o.str : ""))
        .join(" ")
        .trim();
      const name = file.name.replace(/\.pdf$/i, "");
      const n = makeNote(
        text.slice(0, 48) || "Page " + i,
        "<p>" + esc(text) + "</p>",
        subject,
        name,
      );
      n.source = file.name + " · p. " + i;
      n.photo = canvas.toDataURL("image/jpeg", 0.9);
      result.push(n);
      page.cleanup();
    }
    return result;
  } finally {
    await doc.destroy();
  }
}
function Writing({
  n,
  change,
  ed,
}: {
  n: Note;
  change: (v: Partial<Note>) => void;
  ed: Editor;
}) {
  const last = useRef(n.body),
    cb = useRef(change),
    image = useRef<HTMLInputElement>(null);
  cb.current = change;
  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({ link: { openOnClick: false } }),
        TableKit,
        Image.configure({ allowBase64: true }),
        Details,
        DetailsSummary,
        DetailsContent,
        Highlight,
        Mathematics.configure({
          katexOptions: { throwOnError: false, trust: false },
        }),
      ],
      content: clean(n.body),
      editorProps: {
        attributes: { "aria-label": "Page contents", spellcheck: "true" },
        transformPastedHTML: clean,
      },
      onUpdate: ({ editor: e }) => {
        last.current = e.getHTML();
        cb.current({ body: last.current });
      },
      shouldRerenderOnTransaction: true,
    },
    [n.id],
  );
  useEffect(() => {
    if (editor && n.body !== last.current) {
      last.current = n.body;
      editor.commands.setContent(clean(n.body), { emitUpdate: false });
    }
  }, [n.body, editor]);
  const [math, M] = useState(false),
    [latex, Q] = useState("E = mc^2");
  if (!editor) return null;
  const run = () => editor.chain().focus();
  return (
    <>
      <div className="writingBar">
        <Icon
          icon={Heading2}
          title="Heading"
          active={editor.isActive("heading")}
          onClick={() => run().toggleHeading({ level: 2 }).run()}
        />
        <Icon
          icon={Bold}
          title="Bold"
          active={editor.isActive("bold")}
          onClick={() => run().toggleBold().run()}
        />
        <Icon
          icon={Italic}
          title="Italic"
          active={editor.isActive("italic")}
          onClick={() => run().toggleItalic().run()}
        />
        <Icon
          icon={Highlighter}
          title="Highlight"
          active={editor.isActive("highlight")}
          onClick={() => run().toggleHighlight().run()}
        />
        <i />
        <Icon
          icon={List}
          title="Bullet list"
          onClick={() => run().toggleBulletList().run()}
        />
        <Icon
          icon={Code}
          title="Code block"
          onClick={() => run().toggleCodeBlock().run()}
        />
        <Icon
          icon={ChevronRight}
          title="Collapsible section"
          onClick={() =>
            editor.isActive("details")
              ? run().unsetDetails().run()
              : run().setDetails().run()
          }
        />
        <Icon
          icon={Table}
          title="Insert table"
          onClick={() => run().insertTable({ rows: 3, cols: 3 }).run()}
        />
        <Icon icon={Sigma} title="Equation" onClick={() => M(true)} />
        <Icon
          icon={ImagePlus}
          title="Insert picture"
          onClick={() => image.current?.click()}
        />
        <input
          type="file"
          hidden
          ref={image}
          accept="image/png,image/jpeg,image/webp"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (file) {
              const src = await dataURL(file);
              if (imageSrc.safeParse(src).success)
                run().setImage({ src }).run();
            }
            e.target.value = "";
          }}
        />
        <Pop title="Link a page" trigger={<Link2 size={16} />}>
          {(close) => (
            <div className="fileMenu">
              <b>Link to page</b>
              {ed.suite.notes.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    run()
                      .insertContent(
                        '<a href="#note-' +
                          esc(p.id) +
                          '">' +
                          esc(p.title) +
                          "</a> ",
                      )
                      .run();
                    close();
                  }}
                >
                  {p.title}
                </button>
              ))}
            </div>
          )}
        </Pop>
      </div>
      {math && (
        <Dialog title="Insert equation" close={() => M(false)}>
          <input
            value={latex}
            aria-label="LaTeX"
            onChange={(e) => Q(e.target.value)}
          />
          <button
            className="primary"
            onClick={() => {
              M(false);
              run().insertInlineMath({ latex }).run();
            }}
          >
            Insert LaTeX
          </button>
        </Dialog>
      )}
      <div
        onClick={(e) => {
          const a = (e.target as HTMLElement).closest("a");
          if (a) {
            e.preventDefault();
            if (a.hash.startsWith("#note-")) {
              ed.noteId = a.hash.slice(6);
              ed.tick();
            }
          }
        }}
      >
        <EditorContent editor={editor} />
      </div>
    </>
  );
}
export function Pad({
  n,
  change,
}: {
  n: Note;
  change: (v: Partial<Note>) => void;
}) {
  const [ink, C] = useState("#3d44a2"),
    [width, W] = useState(6),
    [working, S] = useState<Stroke>(),
    [height, H] = useState(420);
  const current = useRef<Stroke | null>(null),
    image = useRef<HTMLImageElement>(null);
  function update(drawing: Stroke[]) {
    const img = image.current;
    if (!img?.naturalWidth || !drawing.length) {
      change({ drawing, composite: undefined });
      return;
    }
    const c = document.createElement("canvas");
    c.width = 1200;
    c.height = Math.min(6400, height);
    const ctx = c.getContext("2d")!;
    ctx.scale(1, c.height / height);
    ctx.drawImage(img, 0, 0, c.width, height);
    for (const s of drawing) {
      ctx.fillStyle = s.color;
      ctx.fill(new Path2D(outline(s.points, s.width)));
    }
    change({ drawing, composite: c.toDataURL("image/jpeg", 0.94) });
  }
  return (
    <div className="pad">
      <div className="row">
        <PenLine size={16} />
        <Swatch color={ink} set={C} />
        <input
          aria-label="Pen width"
          type="range"
          min={2}
          max={50}
          value={width}
          onChange={(e) => W(+e.target.value)}
        />
        <button
          aria-label="Highlight with pen"
          className={ink.length === 9 ? "chosen" : ""}
          onClick={() => {
            C(ink.length === 9 ? "#3d44a2" : "#ffcc3355");
            W(ink.length === 9 ? 6 : 34);
          }}
        >
          <Highlighter size={16} />
        </button>
        <span className="grow" />
        <Icon
          icon={Undo2}
          disabled={!n.drawing.length}
          title="Remove last stroke"
          onClick={() => update(n.drawing.slice(0, -1))}
        />
      </div>
      <div className="inkSheet">
        {n.photo && (
          <img
            ref={image}
            alt={n.source || "Note image"}
            src={n.photo}
            onLoad={(e) =>
              H(
                (1200 * e.currentTarget.naturalHeight) /
                  e.currentTarget.naturalWidth,
              )
            }
          />
        )}
        <svg
          style={
            n.photo
              ? { position: "absolute", inset: 0, height: "100%" }
              : undefined
          }
          viewBox={"0 0 1200 " + height}
          preserveAspectRatio="none"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            const r = e.currentTarget.getBoundingClientRect();
            current.current = {
              id: uid(),
              color: ink,
              width,
              points: [
                [
                  ((e.clientX - r.left) * 1200) / r.width,
                  ((e.clientY - r.top) * height) / r.height,
                  e.pressure || 0.5,
                ],
              ],
            };
            S(current.current);
          }}
          onPointerMove={(e) => {
            if (!current.current) return;
            const r = e.currentTarget.getBoundingClientRect();
            current.current.points.push([
              ((e.clientX - r.left) * 1200) / r.width,
              ((e.clientY - r.top) * height) / r.height,
              e.pressure || 0.5,
            ]);
            S({ ...current.current });
          }}
          onLostPointerCapture={() => {
            if (current.current) update([...n.drawing, current.current]);
            current.current = null;
            S(undefined);
          }}
        >
          {(working ? [...n.drawing, working] : n.drawing).map((o) => (
            <path key={o.id} fill={o.color} d={outline(o.points, o.width)} />
          ))}
        </svg>
      </div>
    </div>
  );
}
function Study({ ed, close }: { ed: Editor; close: () => void }) {
  const [index, I] = useState(0),
    [show, S] = useState(false),
    [edit, E] = useState(false);
  const cards = ed.suite.cards,
    c = cards[index] || cards[0];
  const next = () => {
    I((index + 1) % cards.length);
    S(false);
    E(false);
  };
  function update(change: Partial<typeof c>) {
    ed.patch(
      { cards: cards.map((v) => (v === c ? { ...v, ...change } : v)) },
      "card" + c.id,
    );
  }
  function grade(interval: number) {
    update({ interval, due: Date.now() + interval * 86400000 });
    next();
  }
  return (
    <Dialog title="Study cards" close={close}>
      <div className="row">
        <span>
          {cards.filter((v) => v.due <= Date.now()).length} due · {cards.length}{" "}
          total
        </span>
        <span className="grow" />
        <Icon
          icon={Plus}
          title="New card"
          onClick={() => {
            ed.patch({
              cards: [
                { id: uid(), q: "Question", a: "Answer", interval: 0, due: 0 },
                ...cards,
              ],
            });
            I(0);
            E(true);
          }}
        />
        <Icon
          icon={Download}
          title="Export cards as TSV"
          onClick={() =>
            saveBlob(
              new Blob([
                cards
                  .map((v) =>
                    [v.q, v.a].map((s) => s.replace(/[\n\t]/g, " ")).join("\t"),
                  )
                  .join("\n"),
              ]),
              "Study cards.tsv",
            )
          }
        />
      </div>
      {c ? (
        <>
          <div className="studyCard">
            {edit ? (
              <>
                <textarea
                  aria-label="Question"
                  value={c.q}
                  onChange={(e) => update({ q: e.target.value })}
                />
                <textarea
                  aria-label="Answer"
                  value={c.a}
                  onChange={(e) => update({ a: e.target.value })}
                />
              </>
            ) : (
              <>
                <h2>{c.q}</h2>
                {show ? (
                  <div>{c.a}</div>
                ) : (
                  <button className="primary" onClick={() => S(true)}>
                    Show answer
                  </button>
                )}
              </>
            )}
          </div>
          {show && !edit && (
            <div className="row">
              <button className="outline grow" onClick={() => grade(0)}>
                Again
              </button>
              <button className="outline grow" onClick={() => grade(1)}>
                1 day
              </button>
              <button
                className="primary grow"
                onClick={() => grade(Math.max(3, c.interval * 2))}
              >
                {Math.max(3, c.interval * 2)} days
              </button>
            </div>
          )}
          <Source
            onVisit={close}
            ed={ed}
            link={c.link}
            local={c.q + " · " + c.a}
            change={(p, keep) =>
              update({
                link: p ? linkTo(p) : undefined,
                ...(p && !keep
                  ? {
                      q: "Explain " + p.title.toLowerCase() + ".",
                      a: summary(p),
                    }
                  : {}),
              })
            }
          />
          <div className="row">
            <button onClick={() => E(!edit)}>{edit ? "Done" : "Edit"}</button>
            <Icon
              icon={Trash2}
              title="Delete card"
              onClick={() => {
                ed.patch({ cards: cards.filter((v) => v !== c) });
                I(0);
                S(false);
              }}
            />
            <span className="grow" />
            <button onClick={next}>
              Next card <ArrowRight size={16} />
            </button>
          </div>
        </>
      ) : (
        <p>Create a card or use a notebook section to make a study set.</p>
      )}
    </Dialog>
  );
}
function Recorder({
  n,
  change,
  ed,
}: {
  n: Note;
  change: (v: Partial<Note>) => void;
  ed: Editor;
}) {
  const recorder = useRef<MediaRecorder | null>(null),
    [active, A] = useState(false);
  useEffect(
    () => () => {
      if (recorder.current?.state === "recording") recorder.current.stop();
    },
    [],
  );
  return (
    <div className="row">
      {n.audio && <audio controls src={n.audio} />}
      <button
        onClick={async () => {
          if (active) {
            recorder.current?.stop();
            return;
          }
          try {
            const stream = await navigator.mediaDevices.getUserMedia({
              audio: true,
            });
            const r = new MediaRecorder(stream),
              chunks: Blob[] = [];
            recorder.current = r;
            r.ondataavailable = (e) => chunks.push(e.data);
            r.onstop = async () => {
              stream.getTracks().forEach((t) => t.stop());
              A(false);
              const audio = await dataURL(
                new Blob(chunks, { type: r.mimeType.split(";")[0] }),
              );
              if (ed.suite.notes.some((p) => p.id === n.id)) change({ audio });
            };
            r.start();
            A(true);
          } catch {
            ed.toast("Microphone unavailable");
          }
        }}
      >
        {active ? (
          <>
            <Square size={14} />
            Stop
          </>
        ) : (
          <>
            <Mic size={16} />
            {n.audio ? "Replace recording" : "Record audio"}
          </>
        )}
      </button>
    </div>
  );
}
export function Notebook({ ed }: { ed: Editor }) {
  const [q, set] = useState(""),
    [study, S] = useState(false),
    [draw, D] = useState(false),
    [side, L] = useState(innerWidth > 840);
  const file = useRef<HTMLInputElement>(null),
    attach = useRef<HTMLInputElement>(null);
  const notes = ed.suite.notes,
    n = currentNote(ed),
    group = noteGroup(ed);
  function choose(p: Note) {
    ed.noteId = p.id;
    D(false);
    if (innerWidth < 841) L(false);
    ed.tick();
  }
  function add(items: Note[]) {
    ed.patch({ notes: [...notes, ...items] });
    choose(items[0]);
  }
  function change(v: Partial<Note>) {
    ed.patch(
      {
        notes: ed.suite.notes.map((p) => (p.id === n.id ? { ...p, ...v } : p)),
      },
      "note" + n.id + Object.keys(v).join(),
    );
  }
  const filtered = notes.filter(
    (p) =>
      !q ||
      [p.title, p.subject, p.section, p.tags, plain(p.body)]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  const groups = [
    ...new Set(filtered.map((p) => p.subject + " / " + p.section)),
  ];
  return (
    <div className="modeBody">
      {side && (
        <div className="libraryPane">
          <div className="row">
            <h2>Notebook</h2>
            <span className="grow" />
            <Icon
              icon={Plus}
              title="New page"
              onClick={() =>
                add([makeNote("Untitled page", "", n?.subject, n?.section)])
              }
            />
            <Icon
              icon={PanelLeft}
              title="Hide pages"
              onClick={() => L(false)}
            />
          </div>
          <SearchBox q={q} set={set} placeholder="Search notes and tags" />
          <div className="noteTree">
            {groups.map((g) => (
              <details key={g} open>
                <summary>{g}</summary>
                {filtered
                  .filter((p) => p.subject + " / " + p.section === g)
                  .map((p) => (
                    <button
                      key={p.id}
                      className={p === n ? "chosen" : ""}
                      onClick={() => choose(p)}
                    >
                      <FileText size={15} />
                      <span>{p.title || "Untitled page"}</span>
                    </button>
                  ))}
              </details>
            ))}
            {!groups.length && (
              <p>
                {notes.length
                  ? "No matching pages"
                  : "Add a page or bring in a lecture PDF."}
              </p>
            )}
          </div>
          <button
            className="wide outline"
            onClick={() => file.current?.click()}
          >
            <FileUp size={16} />
            Import PDF
          </button>
          <button className="wide" onClick={() => S(true)}>
            <Layers size={16} />
            Study cards · {ed.suite.cards.length}
          </button>
        </div>
      )}
      <input
        ref={file}
        type="file"
        hidden
        accept="application/pdf"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f)
            ed.run(async () =>
              add(await readPdf(f, n?.subject || "My notebook")),
            );
          e.target.value = "";
        }}
      />
      <div className="desk">
        <div className="toolRow noteActions">
          {!side && (
            <Icon icon={PanelLeft} title="Show pages" onClick={() => L(true)} />
          )}
          <button
            title="New note"
            onClick={() =>
              add([makeNote("Untitled page", "", n?.subject, n?.section)])
            }
          >
            <Plus size={16} />
            Page
          </button>
          {n && (
            <>
              <button
                title="Sketch"
                className={draw ? "chosen" : ""}
                onClick={() => D(!draw)}
              >
                <PenLine size={16} />
                Sketch
              </button>
              <Pop
                title="Paper"
                trigger={
                  <>
                    Paper
                    <ChevronDown size={13} />
                  </>
                }
              >
                {(close) => (
                  <div className="fileMenu">
                    {(["Plain", "Lined", "Dots", "Grid"] as const).map((p) => (
                      <button
                        key={p}
                        onClick={() => {
                          change({ paper: p });
                          close();
                        }}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                )}
              </Pop>
              <Pop
                title="Page actions"
                trigger={
                  <>
                    <Menu size={16} />
                    <span>Page actions</span>
                    <ChevronDown size={13} />
                  </>
                }
              >
                {(close) => (
                  <div className="fileMenu" onClick={close}>
                    <button
                      onClick={() =>
                        change({
                          wave: n.wave
                            ? undefined
                            : { frequency: 200, amplitude: 0.68 },
                        })
                      }
                    >
                      <Sigma />
                      {n.wave ? "Remove wave diagram" : "Add wave diagram"}
                    </button>
                    <button onClick={() => attach.current?.click()}>
                      <Paperclip />
                      Attach a file
                    </button>
                    <button
                      onClick={() =>
                        ed.run(async () => {
                          const { default: TD } = await import("turndown");
                          saveBlob(
                            new Blob([
                              new TD().turndown(
                                "<h1>" + esc(n.title) + "</h1>" + clean(n.body),
                              ),
                            ]),
                            n.title + ".md",
                          );
                        })
                      }
                    >
                      <Download />
                      Markdown
                    </button>
                    <button onClick={() => window.print()}>
                      <FileText />
                      Print / PDF
                    </button>
                    <button
                      onClick={() =>
                        ed.patch({ notes: notes.filter((p) => p !== n) })
                      }
                    >
                      <Trash2 />
                      Delete page
                    </button>
                  </div>
                )}
              </Pop>
              <span className="grow" />
              <Pop
                title="Create from section"
                className="primary"
                trigger={
                  <>
                    <Layers size={16} />
                    <span>From section</span>
                    <ChevronDown size={14} />
                  </>
                }
              >
                {(close) => (
                  <div className="fileMenu" onClick={close}>
                    <p>
                      {group.length} pages in {n.section}
                    </p>
                    <button onClick={() => useNotes(ed, group, "Board")}>
                      <Network />
                      Map concepts
                    </button>
                    <button onClick={() => useNotes(ed, group, "Slides")}>
                      <Presentation />
                      Build slides
                    </button>
                    <button
                      onClick={() => {
                        studyCards(ed, group);
                        S(true);
                      }}
                    >
                      <Layers />
                      Make cards
                    </button>
                    <button
                      onClick={() => {
                        if (
                          confirm(
                            "Replace website sections with this notebook section?",
                          )
                        )
                          useNotes(ed, group, "Website");
                      }}
                    >
                      <Globe />
                      Create website
                    </button>
                  </div>
                )}
              </Pop>
            </>
          )}
        </div>
        {!n ? (
          <div className="welcome">
            <BookOpen size={38} />
            <h1>Your notebook</h1>
            <p>Write a page, mark up a PDF or try a short physics lesson.</p>
            <button className="primary" onClick={() => add([makeNote()])}>
              <Plus size={16} />
              Start writing
            </button>
            <button onClick={() => add(exampleNotes())}>
              Explore Waves &amp; sound <ArrowRight size={16} />
            </button>
          </div>
        ) : (
          <div className="noteScroll" key={n.id}>
            <div className={"noteFlex " + (n.photo ? "splitNote" : "")}>
              {n.photo && (
                <div className="sourcePage">
                  <p>{n.source}</p>
                  <Pad {...{ n, change }} />
                </div>
              )}
              <div className={"notePaper " + n.paper}>
                <div className="crumbs">
                  <input
                    aria-label="Subject"
                    placeholder="Subject"
                    value={n.subject}
                    onChange={(e) => change({ subject: e.target.value })}
                  />
                  <ChevronRight size={14} />
                  <input
                    aria-label="Section"
                    placeholder="Section"
                    value={n.section}
                    onChange={(e) => change({ section: e.target.value })}
                  />
                </div>
                <input
                  className="noteHeading"
                  aria-label="Page title"
                  placeholder="Untitled page"
                  value={n.title}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => change({ title: e.target.value })}
                />
                <Writing {...{ ed, n, change }} />
                {n.wave && <WaveLab wave={n.wave} change={change} />}
                {!n.photo && (draw || n.drawing.length > 0) && (
                  <Pad {...{ n, change }} />
                )}
                <div className="noteEnd">
                  <input
                    aria-label="Tags"
                    value={n.tags}
                    placeholder="+ Add tags"
                    onChange={(e) => change({ tags: e.target.value })}
                  />
                  <Recorder {...{ ed, n, change }} />
                  <input
                    type="file"
                    hidden
                    ref={attach}
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f)
                        change({
                          files: [
                            ...n.files,
                            { name: f.name, data: await dataURL(f) },
                          ],
                        });
                    }}
                  />
                  {n.files.map((f, i) => (
                    <a key={i} href={f.data} download={f.name}>
                      <Paperclip size={13} /> {f.name}
                    </a>
                  ))}
                  {notes
                    .filter((p) => p.body.includes("#note-" + n.id))
                    .map((p) => (
                      <button key={p.id} onClick={() => choose(p)}>
                        Linked from {p.title}
                      </button>
                    ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
      {study && <Study ed={ed} close={() => S(false)} />}
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Path, Ellipse, Rect, Textbox, IText, Point } from "fabric";
import { Plug } from "lucide-react";
import { Editor, Layer } from "./editor";
import { Dialog } from "./controls";
import { currentNote, stage, slidePage } from "./links";
import { linkTo, steps, uid, plain, esc, Suite } from "./project";
import { fonts, loadFont } from "./library";
import { defaultMark, doStep } from "./actions";

function readCapability() {
  const token =
    location.hostname === "127.0.0.1" &&
    /^#pair=[0-9a-f]{64}$/.test(location.hash)
      ? location.hash.slice(6)
      : "";
  if (token) history.replaceState(null, "", location.pathname);
  return token;
}
const initialToken = readCapability();
const scope = (ed: Editor) =>
  JSON.stringify([
    ed.projectKey,
    ed.mode,
    ed.page.id,
    ed.mode === "Notebook" && currentNote(ed)?.id,
  ]);
type Change = {
  action: string;
  icon?: string;
  text?: string;
  title?: string;
  id?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  color?: string;
  opacity?: number;
  font?: string;
  fontSize?: number;
  skill?: string;
  preset?: string;
};
type Proposal = {
  revision: number;
  summary: string[];
  preview?: string;
  apply: () => Promise<void>;
};
const scale = (ed: Editor) => Math.min(1, 960 / ed.w, 720 / ed.h);
function inspect(ed: Editor) {
  const info = { revision: ed.revision, workspace: ed.mode };
  const { nodes, edges, site, recipes, movies } = ed.suite;
  if (ed.mode === "Notebook") {
    const p = currentNote(ed);
    return {
      ...info,
      title: p?.title,
      content: p && plain(p.body).slice(0, 50000),
    };
  }
  if (ed.mode === "Board")
    return {
      ...info,
      nodes: nodes.map(({ id, x, y, title, text, kind }) => ({
        id,
        x,
        y,
        title,
        text,
        kind,
      })),
      edges,
    };
  if (ed.mode === "Website")
    return {
      ...info,
      brand: site.brand,
      style: site.style,
      sections: site.sections.map(({ title, body }) => ({ title, body })),
    };
  const layers = ed.items
    .filter((o) => o.visible)
    .map((o) => ({
      id: o.uid,
      kind: o.type,
      name: o.name,
      text: o instanceof IText ? o.text : undefined,
      bounds: o.getBoundingRect(),
    }));
  if (ed.mode === "Motion")
    return {
      ...info,
      layers,
      tracks: movies[ed.page.id]?.tracks.map(
        ({ layer, start, end, preset, kind }) => ({
          layer,
          start,
          end,
          preset,
          kind,
        }),
      ),
    };
  return {
    ...info,
    width: ed.w,
    height: ed.h,
    layers,
    skills: [
      ...steps,
      ...recipes.filter((r) => r.steps.length).map((r) => r.name),
    ],
  };
}
async function propose(ed: Editor, list: Change[]): Promise<Proposal> {
  const revision = ed.revision,
    summary: string[] = [];
  if (
    ed.mode === "Slides" &&
    list.every((item) => item.action === "slide" && item.title)
  ) {
    const deck = uid(),
      slides: import("./editor").Page[] = [];
    for (const [i, item] of list.entries()) {
      const slide = await slidePage(
        ed,
        { title: item.title!, text: item.text || "" },
        i,
      );
      slides.push({ ...slide, deck });
      summary.push(item.title + " · " + (item.text || ""));
    }
    return {
      revision,
      summary,
      preview: slides[0].thumb,
      apply: async () => {
        const before = ed.state;
        await ed.restore(
          {
            ...before,
            pages: [...before.pages, ...slides],
            index: before.pages.length,
          },
          true,
        );
        ed.commit(before);
      },
    };
  }
  if (ed.drawing) {
    const sc = await stage(ed.page);
    try {
      for (const item of list) {
        const {
          action,
          text,
          x,
          y,
          width = ed.w * 0.45,
          height = ed.h * 0.25,
          color,
          opacity,
          font,
          fontSize,
          skill,
        } = item;
        let obj = sc.getObjects().find((o) => (o as Layer).uid === item.id) as
          Layer | undefined;
        if (obj && !obj.visible) throw Error("Choose a visible layer");
        if (action === "skill") {
          const commands = steps.filter((s) => s === skill);
          const actions = commands.length
            ? commands
            : ed.suite.recipes.find((r) => r.name === skill)?.steps;
          if (!actions?.length) throw Error("Unknown skill");
          for (const a of actions)
            await doStep(ed, a, sc, obj, {
              ...defaultMark,
              text: text || defaultMark.text,
              color: color || defaultMark.color,
              opacity: opacity === undefined ? 70 : opacity * 100,
            });
          summary.push(skill + " · " + actions.join(", "));
          continue;
        }
        if (font) {
          if (!Object.hasOwn(fonts, font)) throw Error("Font unavailable");
          await loadFont(font);
        }
        if (action !== "edit") {
          const shape = {
            width,
            height,
            left: x ?? ed.w / 2,
            top: y ?? ed.h / 2,
            fill: color || "#282331",
            strokeWidth: 0,
          };
          if (action === "text")
            obj = new Textbox(text || "Title", {
              width,
              left: shape.left,
              top: shape.top,
              fill: shape.fill,
              fontFamily: font || "Inter",
              fontSize: fontSize || 48,
              textAlign: "center",
            });
          else if (action === "icon" && item.icon) {
            const icons = await (await fetch("./icons.json")).json();
            if (!Object.hasOwn(icons, item.icon))
              throw Error("Choose an icon from search_icons");
            obj = new Path(icons[item.icon], {
              left: shape.left,
              top: shape.top,
              fill: null,
              stroke: shape.fill,
              strokeWidth: 1.8,
              strokeLineCap: "round",
              strokeLineJoin: "round",
            });
            obj.set({ symbol: true, name: item.icon });
            obj.scaleToWidth(item.width || Math.min(ed.w, ed.h) * 0.15);
          } else if (action === "rectangle") obj = new Rect(shape);
          else if (action === "ellipse")
            obj = new Ellipse({ ...shape, rx: width / 2, ry: height / 2 });
          else throw Error("Unsupported action for this workspace");
          obj.set({ uid: uid() });
          sc.add(obj);
        }
        if (!obj) throw Error("Layer missing");
        if (color) obj.set(obj.symbol ? "stroke" : "fill", color);
        if (opacity !== undefined) obj.set("opacity", opacity);
        if (obj instanceof IText) {
          if (text !== undefined) obj.set("text", text);
          if (font) obj.set("fontFamily", font);
          if (fontSize) obj.set("fontSize", fontSize);
        }
        if (action === "edit" && item.width) obj.scaleToWidth(item.width);
        const center = obj.getCenterPoint();
        obj.setPositionByOrigin(
          new Point(x ?? center.x, y ?? center.y),
          "center",
          "center",
        );
        obj.setCoords();
        summary.push(
          action +
            " · " +
            (text || (obj as Layer).name || obj.type).slice(0, 100),
        );
      }
      const preview = sc.toDataURL({ format: "png", multiplier: scale(ed) }),
        json = sc.toObject();
      return {
        summary,
        revision,
        preview,
        apply: async () => {
          const prev = ed.state,
            pages = prev.pages.slice();
          pages[ed.index] = { ...ed.page, json, thumb: undefined };
          await ed.restore({ ...prev, pages }, true);
          ed.commit(prev);
        },
      };
    } finally {
      sc.dispose();
    }
  }
  const patch: Partial<Suite> = {};
  for (const { action, title, text, id, x, y, color, preset } of list) {
    if (ed.mode === "Notebook" && action === "append_note" && text) {
      const note = currentNote(ed);
      if (!note) throw Error("Select a notebook page first");
      patch.notes = (patch.notes || ed.suite.notes).map((n) =>
        n.id === note.id
          ? {
              ...n,
              body:
                n.body + "<p>" + esc(text).replaceAll("\n", "<br>") + "</p>",
            }
          : n,
      );
    } else if (
      ed.mode === "Notebook" &&
      action === "flashcard" &&
      title &&
      text
    ) {
      const note = currentNote(ed);
      if (!note) throw Error("Select a notebook page first");
      patch.cards = [
        ...(patch.cards || ed.suite.cards),
        {
          id: uid(),
          q: title,
          a: text,
          due: 0,
          interval: 0,
          link: linkTo(note),
        },
      ];
    } else if (ed.mode === "Website" && action === "web_section" && title) {
      const site = patch.site || ed.suite.site;
      patch.site = {
        ...site,
        sections: [...site.sections, { id: uid(), title, body: text || "" }],
      };
    } else if (ed.mode === "Board" && action === "board_note" && title) {
      const nodes = patch.nodes || ed.suite.nodes;
      patch.nodes = [
        ...nodes,
        {
          id: uid(),
          title,
          text: text || "",
          kind: "Note",
          color: color || "#ffdc99",
          w: 268,
          h: 216,
          x: x ?? 300 * (nodes.length % 3),
          y: y ?? 252 * Math.floor(nodes.length / 3),
        },
      ];
    } else if (ed.mode === "Motion" && action === "animate" && id && preset) {
      const movies = patch.movies || ed.suite.movies;
      const movie =
        movies[ed.page.id] || (await import("./motion")).initialMovie(ed);
      if (!movie.tracks.some((t) => t.layer === id))
        throw Error("Choose an existing layer");
      patch.movies = {
        ...movies,
        [ed.page.id]: {
          ...movie,
          tracks: movie.tracks.map((t) =>
            t.layer === id ? { ...t, preset } : t,
          ),
        },
      };
    } else throw Error("Unsupported action for this workspace");
    summary.push([action, title, text, preset, id].filter(Boolean).join(" · "));
  }
  return { revision, summary, apply: async () => ed.patch(patch) };
}
export function Connection({ ed }: { ed: Editor }) {
  const token = useRef(initialToken);
  const [status, S] = useState(initialToken ? "Pair with Codex" : ""),
    [ask, A] = useState(false),
    [draft, D] = useState<Proposal>();
  const socket = useRef<WebSocket | null>(null),
    bound = useRef(""),
    review = useRef(false);
  const current = scope(ed);
  useEffect(() => {
    if (socket.current && bound.current !== current) socket.current.close();
  }, [current]);
  useEffect(() => {
    function refresh() {
      const next = readCapability();
      if (!next) return;
      socket.current?.close();
      socket.current = null;
      review.current = false;
      D(undefined);
      A(false);
      token.current = next;
      S("Pair with Codex");
    }
    window.addEventListener("hashchange", refresh);
    return () => {
      window.removeEventListener("hashchange", refresh);
      socket.current?.close();
    };
  }, []);
  if (!status) return null;
  function pair() {
    A(false);
    S("Connecting…");
    bound.current = scope(ed);
    const ws = new WebSocket("ws://" + location.host + "/pair");
    socket.current = ws;
    ws.onopen = () => {
      if (socket.current === ws) {
        ws.send(token.current);
        token.current = "";
      }
    };
    ws.onclose = () => {
      if (socket.current !== ws) return;
      socket.current = null;
      review.current = false;
      S("");
      D(undefined);
      ed.toast("Disconnected. Request a fresh link to pair again.");
    };
    ws.onmessage = async (event) => {
      if (socket.current !== ws) return;
      const msg = JSON.parse(event.data);
      if (msg.ready) {
        S("Disconnect Codex");
        return;
      }
      const { id, revision } = msg;
      try {
        if (
          bound.current !== scope(ed) ||
          ed.busy ||
          ed.loading ||
          (ed.active instanceof IText && ed.active.isEditing)
        )
          throw Error("Finish editing and inspect again.");
        if (msg.method === "read") {
          ws.send(
            JSON.stringify({
              id,
              data: { ...inspect(ed), pendingReview: review.current },
              preview: ed.drawing
                ? ed.bitmap(scale(ed)).toDataURL()
                : undefined,
            }),
          );
          return;
        }
        if (revision !== ed.revision || review.current)
          throw Error("Stale revision or pending review. Inspect again.");
        const proposal = await propose(ed, msg.steps);
        if (
          bound.current !== scope(ed) ||
          ed.revision !== revision ||
          ws.readyState !== WebSocket.OPEN
        )
          throw Error("Workspace changed");
        review.current = true;
        D(proposal);
        ws.send(
          JSON.stringify({
            id,
            data: {
              status: "Awaiting user review. No changes applied.",
              summary: proposal.summary,
            },
            preview: proposal.preview,
          }),
        );
      } catch (err) {
        if (ws.readyState === WebSocket.OPEN)
          ws.send(JSON.stringify({ id, error: true, data: String(err) }));
      }
    };
  }
  const clear = () => {
    review.current = false;
    D(undefined);
  };
  return (
    <>
      <button
        className="chosen pairButton"
        title={status}
        onClick={() => (socket.current ? socket.current.close() : A(true))}
      >
        <Plug size={16} />
        <span>{status}</span>
      </button>
      {createPortal(
        <>
          {ask && (
            <Dialog title="Pair this workspace?" close={() => A(false)}>
              <p>
                Your connected AI client can read{" "}
                {ed.drawing
                  ? "text and positions for visible layers, skill names, and an image of this page"
                  : ed.mode === "Notebook"
                    ? "the text of this notebook page"
                    : ed.mode === "Board"
                      ? "the titles, text and connections on this board"
                      : ed.mode === "Website"
                        ? "this site’s section titles and text"
                        : "visible layer text, positions and track timing"}
                . Your client may send this to its model provider.
              </p>
              <p>
                Edits need your review. Switching pages or workspaces ends
                access. The session expires in 30 minutes.
              </p>
              <button className="primary wide" onClick={pair}>
                Pair {ed.mode}
              </button>
            </Dialog>
          )}
          {draft && (
            <Dialog title="Review proposed edits" close={clear}>
              {draft.preview && (
                <div className="pairCompare">
                  <figure>
                    <img src={ed.bitmap(scale(ed)).toDataURL()} />
                    <figcaption>Current</figcaption>
                  </figure>
                  <figure>
                    <img src={draft.preview} />
                    <figcaption>Proposed</figcaption>
                  </figure>
                </div>
              )}
              {draft.summary.map((s, i) => (
                <p className="reviewText" key={i}>
                  {s}
                </p>
              ))}
              <div className="row">
                <button className="outline" onClick={clear}>
                  Discard
                </button>
                <button
                  className="primary grow"
                  disabled={ed.revision !== draft.revision}
                  onClick={() => {
                    if (
                      bound.current === scope(ed) &&
                      socket.current?.readyState === WebSocket.OPEN &&
                      draft.revision === ed.revision
                    ) {
                      clear();
                      ed.run(draft.apply);
                    }
                  }}
                >
                  Apply as one change
                </button>
              </div>
            </Dialog>
          )}
        </>,
        document.getElementById("app")!,
      )}
    </>
  );
}

import { useState, useEffect, useRef } from "react";
import {
  Presentation,
  PenTool,
  BookOpen,
  Network,
  Clapperboard,
  ChevronDown,
  Check,
  Star,
  Globe,
  Sparkles,
} from "lucide-react";
import { Editor } from "./editor";
import { modes } from "./project";
import { Pop } from "./toolbar";
import { Dialog, Icon } from "./controls";
export const symbols = {
  Design: PenTool,
  Notebook: BookOpen,
  Board: Network,
  Slides: Presentation,
  Website: Globe,
  Motion: Clapperboard,
};
const details = [
  "Graphics and illustrations",
  "Notes, PDFs and study cards",
  "Ideas, connections and tasks",
  "Build and present a deck",
  "Responsive page builder",
  "Animation, video and audio",
];
export function Switcher({ ed, go }: { ed: Editor; go: (s: string) => void }) {
  const Current = symbols[ed.mode];
  return (
    <Pop
      title="Switch workspace"
      className="switcher"
      trigger={
        <>
          <Current size={16} />
          <span>{ed.mode}</span>
          <ChevronDown size={14} />
        </>
      }
    >
      {(close) => (
        <div className="skillItems switchList" onClick={close}>
          {modes.map((m, i) => {
            const I = symbols[m];
            return (
              <button
                className={ed.mode === m ? "chosen" : ""}
                key={m}
                onClick={() => ed.switch(m)}
              >
                <I size={18} />
                <span>
                  {m}
                  <small>{details[i]}</small>
                </span>
                {ed.mode === m && <Check size={14} />}
              </button>
            );
          })}
          <hr />
          <button
            onClick={() => {
              ed.switch("Design");
              go("Skills");
            }}
          >
            <Sparkles size={18} />
            <span>
              Skills<small>Tools and custom workflows</small>
            </span>
          </button>
        </div>
      )}
    </Pop>
  );
}
export function Commands({
  ed,
  go,
  modal,
  close,
  open,
}: {
  ed: Editor;
  go: (s: string) => void;
  modal: (s: string) => void;
  close: () => void;
  open: () => void;
}) {
  const [q, Q] = useState(""),
    [index, I] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const commands: Record<string, () => unknown> = {
    "Open project": open,
    "Save project": () => ed.save(),
    "New design": () => {
      ed.switch("Design");
      modal("Blank design");
    },
    "Connect Codex": () => modal("AI connection"),
    "Local recovery": () => modal("Local recovery"),
    ...Object.fromEntries(modes.map((m) => ["Open " + m, () => ed.switch(m)])),
    ...Object.fromEntries(
      [
        "Templates",
        "Images",
        "Text",
        "Elements",
        "Draw",
        "Layers",
        "Charts",
        "Properties",
        "Skills",
      ].map((s) => [
        s,
        () => {
          if (!ed.drawing) ed.switch("Design");
          go(s);
        },
      ]),
    ),
  };
  if (ed.drawing)
    Object.assign(commands, {
      "Copy image": () => ed.copyImage(),
      "Copy transparent PNG": () => ed.copyImage(false, true),
      "Show rulers and guides": () => {
        ed.guidesOn = !ed.guidesOn;
        ed.tick();
      },
      Download: () => modal("Download"),
      Resize: () => modal("Resize"),
      "Add page": () => ed.run(() => ed.changePage("add")),
      "Duplicate page": () => ed.run(() => ed.changePage("copy")),
      "Select all": () =>
        ed.select(ed.items.filter((o) => o.selectable && o.visible)),
      ...(ed.lastExport
        ? {
            "Repeat last export": () =>
              ed.run(() => ed.download(...ed.lastExport!)),
          }
        : {}),
      ...(ed.clipboard
        ? { "Paste in place": () => ed.run(() => ed.paste(true)) }
        : {}),
      ...(ed.active
        ? {
            "Copy selection as PNG": () => ed.copyImage(true),
            "Duplicate selection": () => ed.run(() => ed.duplicate()),
            "Delete selection": () => ed.remove(),
            "Bring to front": () => {
              ed.c.bringObjectToFront(ed.active!);
              ed.commit();
            },
          }
        : {}),
    });
  const keys = [
    ...new Set([...ed.pinned, ...ed.recent, ...Object.keys(commands)]),
  ].filter((k) => commands[k] && k.toLowerCase().includes(q.toLowerCase()));
  function run(s: string) {
    if (!commands[s]) return;
    close();
    ed.recent = [s, ...ed.recent.filter((t) => t !== s)].slice(0, 5);
    commands[s]();
  }
  useEffect(() => {
    input.current?.focus();
  }, []);
  return (
    <Dialog title="Commands" close={close}>
      <input
        placeholder="Find a tool, workspace or action"
        ref={input}
        value={q}
        onChange={(e) => {
          Q(e.target.value);
          I(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") run(keys[index]);
          if (e.key.startsWith("Arrow")) {
            e.preventDefault();
            const next =
              (index + (e.key === "ArrowDown" ? 1 : -1) + keys.length) %
              Math.max(1, keys.length);
            I(next);
            document
              .getElementById("cmd-" + next)
              ?.scrollIntoView({ block: "nearest" });
          }
        }}
      />
      <div className="commandList">
        {keys.map((s, i) => (
          <div
            className={"row " + (i === index ? "chosen" : "")}
            key={s}
            id={"cmd-" + i}
          >
            <button className="grow" onClick={() => run(s)}>
              {s}
              {ed.recent.includes(s) && <kbd>Recent</kbd>}
            </button>
            <Icon
              title={"Pin " + s}
              icon={Star}
              active={ed.pinned.includes(s)}
              onClick={() => {
                ed.pinned = ed.pinned.includes(s)
                  ? ed.pinned.filter((t) => t !== s)
                  : [s, ...ed.pinned];
                ed.tick();
              }}
            />
          </div>
        ))}
        {!keys.length && <p>No matching commands</p>}
      </div>
    </Dialog>
  );
}

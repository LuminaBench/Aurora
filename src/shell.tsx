import { useState, useEffect, useRef } from "react";
import { Star } from "lucide-react";
import { Editor } from "./editor";
import { Dialog, Icon } from "./controls";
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
      modal("Blank design");
    },
    "Connect Codex": () => modal("AI connection"),
    "Local recovery": () => modal("Local recovery"),
    ...Object.fromEntries(
      [
        "Templates",
        "Images",
        "Brand",
        "Frames",
        "Bulk create",
        "Tables",
        "Text",
        "Elements",
        "Draw",
        "Layers",
        "Charts",
        "Properties",
        "Watermark",
      ].map((s) => [
        s,
        () => {
          go(s);
        },
      ]),
    ),
  };
  Object.assign(commands, {
    "Copy image": () => ed.copyImage(),
    "Copy transparent PNG": () => ed.copyImage(false, true),
    "Show rulers and guides": () => {
      ed.guidesOn = !ed.guidesOn;
      ed.tick();
    },
    "Layout guides": () => modal("Layout guides"),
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
          "Bring to front": () => ed.reorder(2),
          "Send to back": () => ed.reorder(-2),
          "Copy style": () => ed.copyStyle(),
          ...(ed.styleClipboard
            ? { "Paste style": () => ed.run(() => ed.pasteStyle()) }
            : {}),
        }
      : {}),
  });
  if (ed.page.locked)
    for (const action of [
      "Templates",
      "Text",
      "Images",
      "Brand",
      "Frames",
      "Bulk create",
      "Tables",
      "Elements",
      "Draw",
      "Layers",
      "Charts",
      "Properties",
      "Watermark",
      "Layout guides",
      "Resize",
      "Select all",
      "Paste in place",
    ])
      delete commands[action];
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
        placeholder="Find a tool or action"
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

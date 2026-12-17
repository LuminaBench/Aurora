import { useState } from "react";
import { ArrowRightLeft, Download } from "lucide-react";
import { Editor } from "./editor";
import { Dialog, Options } from "./controls";
import { presets } from "./sizes";
export function Modals({
  ed,
  modal,
  close,
}: {
  ed: Editor;
  modal: string;
  close: () => void;
}) {
  const [w, W] = useState(ed.w),
    [h, H] = useState(ed.h),
    [preset, choose] = useState(""),
    [mode, M] = useState("Fit"),
    [fmt, F] = useState("PNG"),
    [scale, S] = useState("1×"),
    [clear, C] = useState(false),
    [all, A] = useState(true);
  const create = modal === "Blank design",
    scaled = fmt === "PNG" || fmt === "JPG",
    mult = scaled ? parseInt(scale) : 1;
  return (
    <Dialog title={modal} close={close}>
      {modal === "Download" ? (
        <>
          <h3>File type</h3>
          <Options items={["PNG", "JPG", "SVG", "PDF"]} value={fmt} set={F} />
          {scaled && (
            <>
              <h3>Resolution</h3>
              <Options items={["1×", "2×", "3×", "4×"]} value={scale} set={S} />
            </>
          )}
          <p>
            {fmt === "PDF"
              ? "Rasterised pages. Paper presets print at their original size."
              : w * mult + " × " + h * mult + " px • Current page"}
          </p>
          {["PNG", "SVG"].includes(fmt) && (
            <label className="row">
              <input
                type="checkbox"
                checked={clear}
                onChange={(e) => C(e.target.checked)}
              />
              Transparent background
            </label>
          )}
          {fmt === "PDF" && (
            <label className="row">
              <input
                type="checkbox"
                checked={all}
                onChange={(e) => A(e.target.checked)}
              />
              All visible pages ({ed.pages.filter((p) => !p.hidden).length})
            </label>
          )}
          <button
            className="wide primary"
            disabled={fmt === "PDF" && all && ed.pages.every((p) => p.hidden)}
            onClick={() => {
              close();
              ed.run(() =>
                ed.download(
                  fmt,
                  mult,
                  clear && ["PNG", "SVG"].includes(fmt),
                  all,
                ),
              );
            }}
          >
            <Download size={17} />
            Download {fmt}
          </button>
        </>
      ) : modal === "Keyboard shortcuts" ? (
        <>
          {[
            ["Select / pan", "V / H"],
            ["Add text / draw", "T / P"],
            ["Draw a straight line", "Hold Shift"],
            ["Rectangle / circle / line", "R / O / L"],
            ["Undo / redo", "⌘ Z / ⇧ ⌘ Z"],
            ["Duplicate", "⌘ D"],
            ["Group / ungroup", "⌘ G / ⇧ ⌘ G"],
            ["Copy / paste layers", "⌘ C / ⌘ V"],
            ["Copy page as image", "⇧ ⌘ C"],
            ["Save project / open", "⌘ S / ⌘ O"],
            ["Move by 10 px", "⇧ + arrows"],
            ["Ignore snapping", "Hold Alt"],
            ["Zoom", "⌘ + scroll"],
            ["Fit page", "⌘ 0"],
          ].map(([t, k]) => (
            <div className="row" key={t}>
              {t}
              <span className="grow" />
              <kbd>{k}</kbd>
            </div>
          ))}
          <p>
            Use Ctrl instead of ⌘ on Windows and Linux. Designs stay in memory
            until you save a project file.
          </p>
        </>
      ) : modal === "AI connection" ? (
        <>
          <p>
            Set up Aurora’s local MCP server once. Ask Codex to create an
            editable project in Downloads/Aurora, or to open a private workspace
            for live edits.
          </p>
          <p>
            To work live, open the one-use link, select a page, then choose Pair
            with Codex. Review changes before applying. This public editor stays
            separate.
          </p>
          <p>
            In a downloaded copy, run <code>npm ci</code> and{" "}
            <code>npm run build</code>. Register the server command with your
            client.
          </p>
          <code>node /absolute/path/to/Aurora/mcp/server.mjs</code>
          <a
            href="https://github.com/LuminaBench/Aurora#ai-access"
            target="_blank"
            rel="noreferrer"
          >
            Setup instructions ↗
          </a>
        </>
      ) : (
        <>
          <div className="row dims">
            <label>
              Width (px)
              <input
                type="number"
                value={w || ""}
                onChange={(e) => W(+e.target.value)}
              />
            </label>
            <button
              title="Swap dimensions"
              onClick={() => {
                W(h);
                H(w);
              }}
            >
              <ArrowRightLeft size={18} />
            </button>
            <label>
              Height (px)
              <input
                type="number"
                value={h || ""}
                onChange={(e) => H(+e.target.value)}
              />
            </label>
          </div>
          <div className="presets">
            {presets.map(([label, x, y]) => (
              <button
                key={label}
                className={
                  preset === label && x === w && h === y ? "chosen" : ""
                }
                onClick={() => {
                  choose(label);
                  W(x);
                  H(y);
                }}
              >
                {label}
                <small>
                  {x} × {y}
                </small>
              </button>
            ))}
          </div>
          {!create ? (
            <>
              <Options
                items={["Fit", "Fill", "Canvas only"]}
                value={mode}
                set={M}
              />
              <p>
                {mode === "Fit"
                  ? "Scale everything to fit. Template artwork fills the page."
                  : mode === "Fill"
                    ? "Scale to fill the new dimensions. Edges may be cropped."
                    : "Keep layers at their current size, centred on the new page."}
              </p>
            </>
          ) : (
            <p>
              {ed.started
                ? "Save your current design from File to keep a copy."
                : "Choose a preset or enter a custom size in pixels."}
            </p>
          )}
          <button
            className="wide primary"
            onClick={() => {
              if (create) {
                if (
                  !Number.isInteger(w) ||
                  !Number.isInteger(h) ||
                  Math.min(w, h) < 16 ||
                  Math.max(w, h) > 8192
                ) {
                  ed.toast("Choose 16–8192 pixels per side");
                  return;
                }
                ed.run(() => ed.changePage("new", 0, w, h));
                close();
              } else if (ed.resize(w, h, mode)) close();
            }}
          >
            {create ? "Create design" : "Resize page"}
          </button>
        </>
      )}
    </Dialog>
  );
}

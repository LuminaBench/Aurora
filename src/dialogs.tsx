import { exportPages } from "./export";
import { useState, useMemo } from "react";
import {
  ArrowRight,
  ArrowRightLeft,
  Check,
  Download,
  Lock,
  LockOpen,
} from "lucide-react";
import { Editor, canExportBitmap } from "./editor";
import { Dialog, Options, SearchBox, Icon } from "./controls";
import { presets } from "./sizes";
export function Modals({
  ed,
  modal,
  batchRange,
  close,
}: {
  ed: Editor;
  modal: string;
  batchRange: string;
  close: () => void;
}) {
  const [fmt, F] = useState("PNG"),
    [scale, S] = useState("1×"),
    [clear, C] = useState(false),
    [choice, A] = useState(batchRange ? "range" : ""),
    [range, R] = useState(batchRange);
  const mode = choice || (fmt === "PDF" ? "visible" : "current"),
    scope = mode === "range" ? (/^[0-9,\s-]+$/.test(range) ? range : "") : mode;
  const pages = exportPages(ed, scope),
    zip = fmt !== "PDF" && pages.length > 1;
  const create = modal === "Blank design",
    scaled = fmt === "PNG" || fmt === "JPG",
    mult = scaled ? parseInt(scale) : 1,
    transparent = fmt === "PNG" || fmt === "SVG",
    tooLarge = scaled && pages.some(({ w, h }) => !canExportBitmap(w, h, mult)),
    visible = ed.pages.filter((p) => !p.hidden).length;
  return (
    <Dialog title={modal} close={close}>
      {modal === "Download" ? (
        <>
          <h3>File type</h3>
          <Options items={["PNG", "JPG", "SVG", "PDF"]} value={fmt} set={F} />
          <h3>Resolution</h3>
          <Options
            items={["1×", "2×", "3×", "4×"]}
            value={scaled ? scale : ""}
            set={S}
            disabled={!scaled}
          />
          <p className="exportSummary" aria-live="polite">
            {!pages.length
              ? mode === "range"
                ? "Enter a valid range of visible pages."
                : "Show a page to include it in the PDF."
              : tooLarge
                ? "Choose a smaller resolution."
                : fmt === "PDF"
                  ? "Rasterised pages at original print size."
                  : zip
                    ? pages.length + " " + fmt + " files in a ZIP archive"
                    : pages[0].w * mult +
                      " × " +
                      pages[0].h * mult +
                      " px · " +
                      (fmt === "SVG" ? "Scalable artwork" : "1 page")}
          </p>
          <div className="exportOptions">
            <label
              className="row"
              data-tip={
                transparent
                  ? "Omit the page background."
                  : "Transparency is available for PNG and SVG."
              }
            >
              <input
                type="checkbox"
                disabled={!transparent}
                checked={transparent && clear}
                onChange={(e) => C(e.target.checked)}
              />
              Transparent background
            </label>
            <div className="exportRange">
              <select
                aria-label="Pages to download"
                value={mode}
                onChange={(e) => A(e.target.value)}
              >
                <option value="current">Current page</option>
                <option value="visible">All visible ({visible})</option>
                <option value="range">Page range</option>
              </select>
              <input
                aria-label="Page range"
                placeholder="1, 3-5"
                maxLength={2048}
                value={range}
                onChange={(e) => {
                  A("range");
                  R(e.target.value);
                }}
              />
            </div>
          </div>
          <button
            className="wide primary"
            disabled={tooLarge || !pages.length}
            onClick={() => {
              close();
              ed.run(() => ed.download(fmt, mult, clear && transparent, scope));
            }}
          >
            <Download size={17} />
            Download {zip ? "ZIP" : fmt}
          </button>
        </>
      ) : modal === "Keyboard shortcuts" ? (
        <>
          {[
            ["Select / pan", "V / H"],
            ["Add text / draw", "T / P"],
            ["Draw a line in Freehand", "Hold Shift"],
            ["Toggle snapping during a drag", "Hold Shift"],
            ["Unsnap in Line mode", "Hold Shift"],
            ["Rectangle / circle / line", "R / O / L"],
            ["Undo / redo", "⌘ Z / ⇧ ⌘ Z"],
            ["Toggle rulers and guides", "⇧ R"],
            ["Duplicate", "⌘ D"],
            ["Group / ungroup", "⌘ G / ⇧ ⌘ G"],
            ["Copy / paste layers", "⌘ C / ⌘ V"],
            ["Copy / paste style", "⌥ ⌘ C / V"],
            ["Send to back / front", "⌘ [ / ]"],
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
        <SizePicker {...{ ed, create, close }} />
      )}
    </Dialog>
  );
}
function SizePicker({
  ed,
  create,
  close,
}: {
  ed: Editor;
  create: boolean;
  close: () => void;
}) {
  const [w, W] = useState(ed.w),
    [h, H] = useState(ed.h);
  const [ratio, lock] = useState(0),
    [mode, M] = useState("Fit");
  const [q, search] = useState(""),
    [preset, choose] = useState("");
  const sizes = presets.filter(([name, x, y]) =>
    (name + " " + x + " " + y).toLowerCase().includes(q.trim().toLowerCase()),
  );
  const valid =
    Number.isInteger(w) &&
    Number.isInteger(h) &&
    Math.min(w, h) >= 16 &&
    Math.max(w, h) <= 8192;
  const scale =
    mode === "Canvas only"
      ? 1
      : (mode === "Fit" ? Math.min : Math.max)(w / ed.w, h / ed.h);
  const thumb = useMemo(
    () =>
      create ? "" : ed.bitmap(Math.min(340 / ed.w, 200 / ed.h)).toDataURL(),
    [ed, create],
  );
  function selectSize(x: number, y: number, name = "") {
    W(x);
    H(y);
    choose(name);
    if (ratio) lock(x / y);
  }
  function dim(width: boolean) {
    return (
      <label>
        {width ? "Width (px)" : "Height (px)"}
        <input
          type="number"
          min={16}
          max={8192}
          value={(width ? w : h) || ""}
          onChange={(e) => {
            const n = +e.target.value;
            choose("");
            if (width) {
              W(n);
              if (ratio && n) H(Math.round(n / ratio));
            } else {
              H(n);
              if (ratio && n) W(Math.round(n * ratio));
            }
          }}
        />
      </label>
    );
  }
  return (
    <div className="sizePicker">
      <div className="sizeFields">
        <div className="row dims">
          {dim(true)}
          <Icon
            title={ratio ? "Unlock aspect ratio" : "Lock aspect ratio"}
            icon={ratio ? Lock : LockOpen}
            active={!!ratio}
            aria-pressed={!!ratio}
            disabled={!valid && !ratio}
            onClick={() => lock(ratio ? 0 : w / h)}
          />
          {dim(false)}
          <Icon
            title="Swap dimensions"
            icon={ArrowRightLeft}
            disabled={!valid}
            onClick={() => selectSize(h, w)}
          />
        </div>
        <div className="sizeSummary" aria-live="polite">
          {valid ? (
            create ? (
              "Choose a preset or enter a custom size."
            ) : (
              <>
                Current page{" "}
                <strong>
                  {ed.w} × {ed.h}
                </strong>{" "}
                <ArrowRight size={14} />{" "}
                <strong>
                  {w} × {h} px
                </strong>
              </>
            )
          ) : (
            <span role="alert">Use whole numbers from 16 to 8,192 px.</span>
          )}
        </div>
      </div>
      <div className="sizeLibrary">
        <SearchBox
          q={q}
          set={search}
          placeholder="Search sizes or dimensions"
        />
        <div className="presets" key={q}>
          {sizes.map(([label, x, y]) => {
            const selected = preset
              ? preset === label
              : presets.find((p) => p[1] === w && p[2] === h)?.[0] === label;
            return (
              <button
                key={label}
                className={selected ? "chosen" : ""}
                aria-pressed={selected}
                onClick={() => selectSize(x, y, label)}
              >
                <span className="sizeIcon" aria-hidden="true">
                  <span
                    style={{
                      width: 25 * Math.min(1, x / y),
                      height: 25 * Math.min(1, y / x),
                    }}
                  />
                </span>
                <span>
                  {label}
                  <small>
                    {x} × {y}
                  </small>
                </span>
                {selected && <Check size={15} />}
              </button>
            );
          })}
          {!sizes.length && (
            <p>No sizes match. You can enter custom dimensions above.</p>
          )}
        </div>
      </div>
      {!create ? (
        <div className="resizeModes">
          <div className="resizePreview" aria-label="Resize preview">
            {valid && (
              <div
                style={{
                  width: 88 * Math.min(1, w / h),
                  height: 88 * Math.min(1, h / w),
                }}
              >
                <img
                  alt=""
                  src={thumb}
                  style={{
                    width: (100 * ed.w * scale) / w + "%",
                    height: (100 * ed.h * scale) / h + "%",
                  }}
                />
              </div>
            )}
          </div>
          <div>
            <Options
              items={["Fit", "Fill", "Canvas only"]}
              value={mode}
              set={M}
            />
            <p>
              {mode === "Fit"
                ? "Scale layers to fit the whole design on the page."
                : mode === "Fill"
                  ? "Scale to cover the page. Edges may be cropped."
                  : "Centre layers without changing their size."}
            </p>
          </div>
        </div>
      ) : (
        ed.started && <p>Save your current design from File to keep a copy.</p>
      )}
      <button
        className="wide primary"
        disabled={!valid}
        onClick={() => {
          if (create) {
            ed.run(() => ed.changePage("new", 0, w, h));
            close();
          } else if (ed.resize(w, h, mode)) close();
        }}
      >
        {create ? "Create design" : "Resize page"}
      </button>
    </div>
  );
}

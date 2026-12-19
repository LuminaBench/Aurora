import {
  toggleType,
  formatText,
  selectedStyle,
  paragraphList,
} from "./typography";
import { List, ListOrdered, Strikethrough } from "lucide-react";
import { TextEffects, PhotoLooks } from "./effects";
import { distribute } from "./actions";
import { filters as imageFilters } from "fabric";
import { shapes } from "./library";
import {
  FabricImage,
  Group,
  ActiveSelection,
  IText,
  Path,
  Shadow,
  Rect,
} from "fabric";
import { useState, useRef, useEffect, ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  MousePointer2,
  PaintRoller,
  ArrowUpToLine,
  ArrowDownToLine,
  Hand,
  Type,
  Square,
  Circle,
  PenLine,
  ImagePlus,
  Minus,
  ChevronDown,
  Trash2,
  Lock,
  Copy,
  Blend,
  Layers,
  FlipHorizontal2,
  FlipVertical2,
  ArrowUp,
  ArrowDown,
  AlignStartVertical,
  AlignCenterVertical,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignCenterHorizontal,
  AlignEndHorizontal,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Underline,
  Bold,
  Italic,
  LetterText,
  SlidersHorizontal,
  Group as GroupIcon,
  Ungroup,
} from "lucide-react";
import { Editor, filterImage, gradient } from "./editor";
import { Colors, Fonts, Slider, Icon, Swatch } from "./controls";
export function Pop({
  title,
  trigger,
  children,
  className = "",
}: {
  title: string;
  trigger: ReactNode;
  children: ReactNode | ((close: () => void) => ReactNode);
  className?: string;
}) {
  const [pos, P] = useState<DOMRect | null>(null),
    ref = useRef<HTMLButtonElement>(null),
    menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!pos) return;
    function outside(e: Event) {
      if (
        !ref.current?.contains(e.target as Node) &&
        !menu.current?.contains(e.target as Node)
      )
        P(null);
    }
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopImmediatePropagation();
        P(null);
        ref.current?.focus();
      }
      if (
        ["ArrowUp", "ArrowDown"].includes(e.key) &&
        menu.current?.querySelector(".fileMenu,.switchList")
      ) {
        const btns = Array.from(
          menu.current.querySelectorAll<HTMLButtonElement>(
            "button:not(:disabled)",
          ),
        );
        const index = btns.indexOf(document.activeElement as HTMLButtonElement);
        btns[
          index === -1 && e.key === "ArrowUp"
            ? btns.length - 1
            : (index + (e.key === "ArrowDown" ? 1 : -1) + btns.length) %
              btns.length
        ]?.focus();
        e.preventDefault();
        e.stopPropagation();
      }
    }
    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("keydown", key, true);
    };
  }, [pos]);
  const above =
    !!pos &&
    innerHeight - pos.bottom < 320 &&
    pos.top > innerHeight - pos.bottom;
  return (
    <>
      <button
        className={className + (pos ? " chosen" : "")}
        ref={ref}
        aria-expanded={!!pos}
        aria-label={title}
        onClick={() => P(pos ? null : ref.current!.getBoundingClientRect())}
      >
        {trigger}
      </button>
      {pos &&
        createPortal(
          <div
            className="popup stack"
            style={{
              ...(above
                ? { bottom: innerHeight - pos.top + 8 }
                : { top: pos.bottom + 8 }),
              left: Math.max(
                8,
                Math.min(innerWidth - 292, pos.left + pos.width / 2 - 142),
              ),
              maxHeight: (above ? pos.top : innerHeight - pos.bottom) - 17,
            }}
            ref={menu}
          >
            {typeof children === "function"
              ? children(() => P(null))
              : children}
          </div>,
          document.getElementById("app")!,
        )}
    </>
  );
}
function Adjust({ ed, o }: { ed: Editor; o: FabricImage }) {
  const original = o.getOriginalSize();
  const filters = o.filters as any[];
  const colorKey = filters.find((f) => f.type === "RemoveColor");
  const [key, K] = useState(colorKey?.color || "#ffffff");
  function cutout(distance: number, color = key) {
    o.filters = o.filters.filter((f) => f.type !== "RemoveColor");
    if (distance)
      o.filters.push(new imageFilters.RemoveColor({ color, distance }));
    o.applyFilters();
    ed.commit();
  }
  const values = [
    filters[0]?.brightness ?? 0,
    filters[1]?.contrast ?? 0,
    filters[2]?.saturation ?? 0,
    filters[3]?.blur ?? 0,
  ];
  const crops = [
    o.cropX,
    o.cropY,
    original.width - o.width - o.cropX,
    original.height - o.height - o.cropY,
  ];
  return (
    <>
      <PhotoLooks ed={ed} o={o} />
      <b>Adjust image</b>
      {["Brightness", "Contrast", "Saturation", "Blur"].map((title, i) => (
        <Slider
          key={i}
          title={title}
          value={Math.round(values[i] * 100)}
          min={i === 3 ? 0 : -100}
          set={(n) => {
            values[i] = n / 100;
            filterImage(o, values[0], values[1], values[2], values[3]);
            ed.commit();
          }}
        />
      ))}
      <label className="row">
        Mask
        <select
          className="grow"
          aria-label="Image mask"
          defaultValue={(o.clipPath as any)?.name || ""}
          onChange={(e) => {
            const name = e.target.value;
            if (!name) {
              ed.update({ clipPath: undefined });
              return;
            }
            const shape = new Path(shapes[name], { strokeWidth: 0 });
            shape.set({
              name,
              scaleX: o.width / shape.width,
              scaleY: o.height / shape.height,
            });
            ed.update({ clipPath: shape });
          }}
        >
          <option value="">None</option>
          {Object.keys(shapes).map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <div className="stack">
        <b>Remove a solid colour</b>
        <div className="row">
          Colour
          <Swatch
            color={key}
            set={(c) => {
              K(c);
              cutout(colorKey?.distance || 0.08, c);
            }}
          />
        </div>
        <Slider
          title="Tolerance"
          min={0}
          max={65}
          value={Math.round((colorKey?.distance || 0) * 100)}
          set={(v) => cutout(v / 100)}
        />
      </div>
      <b>Crop edges</b>
      {["Left", "Top", "Right", "Bottom"].map((title, i) => (
        <Slider
          key={i}
          title={title}
          value={Math.round(crops[i])}
          max={Math.max(
            0,
            (i % 2 ? original.height : original.width) - crops[(i + 2) % 4] - 1,
          )}
          set={(n) => {
            crops[i] = n;
            ed.update({
              cropX: crops[0],
              cropY: crops[1],
              width: original.width - crops[0] - crops[2],
              height: original.height - crops[1] - crops[3],
            });
          }}
        />
      ))}
      <button
        className="outline"
        onClick={() => {
          o.filters = [];
          o.applyFilters();
          ed.update({
            ...original,
            photoLook: undefined,
            cropX: 0,
            cropY: 0,
            clipPath: undefined,
          });
        }}
      >
        Reset adjustments
      </button>
    </>
  );
}
import { Options } from "./controls";
function Paint({ ed }: { ed: Editor }) {
  const a = ed.active;
  const hollow = !!a && !a.fill && !!a.stroke && !a.brushStroke && !a.symbol;
  const fill = a
    ? (a.brushStroke && !a.ink) || a.symbol || hollow
      ? a.stroke
      : a.fill
    : ed.c.backgroundColor;
  const color =
    (typeof fill === "string"
      ? fill
      : fill?.toLive && "colorStops" in fill
        ? fill.colorStops[0].color
        : "#000000") || "#000000";
  const lineStyle = !a?.strokeDashArray
    ? "Line"
    : a.strokeLineCap === "round"
      ? "Dot"
      : "Dash";
  function lineProps(width: number, style = lineStyle) {
    return {
      strokeWidth: width,
      strokeDashArray:
        style === "Line"
          ? null
          : style === "Dot"
            ? [0.01, width * 2.1]
            : [width * 3, width * 1.5],
      strokeLineCap: style === "Dot" ? "round" : "butt",
    };
  }
  const [end, E] = useState("#ff75ac");
  function apply(value: any) {
    if (a instanceof IText && typeof value === "string")
      formatText(ed, a, { fill: value });
    else if (a)
      ed.update(
        (a.brushStroke && !a.ink) || a.symbol || hollow
          ? { stroke: value }
          : { fill: value },
      );
    else {
      ed.items
        .filter((o) => o.backdrop)
        .forEach((o) => o.set("visible", false));
      ed.c.backgroundColor = value;
      ed.commit();
    }
  }
  const desc = a?.symbol
    ? "Icon colour"
    : a
      ? hollow
        ? "Outline colour"
        : "Fill colour"
      : "Background colour";
  return (
    <Pop
      title={desc}
      trigger={
        <>
          <span
            className="swatch"
            style={{
              background:
                typeof fill === "string"
                  ? color
                  : "linear-gradient(135deg," + color + "," + end + ")",
            }}
          />
          {!a && <span className="bgLabel">Background</span>}
        </>
      }
    >
      <b>{desc}</b>
      {a &&
        !a.symbol &&
        !a.brushStroke &&
        a.type !== "i-text" &&
        a.type !== "textbox" && (
          <Options
            items={["Solid", "Hollow", "Both"]}
            value={
              hollow ? "Hollow" : a.stroke && a.strokeWidth ? "Both" : "Solid"
            }
            set={(kind) => {
              const outline = kind !== "Solid";
              ed.update({
                fill: kind === "Hollow" ? null : a.fill || a.stroke || color,
                stroke: outline
                  ? a.stroke || (kind === "Both" ? "#000000" : color)
                  : null,
                ...lineProps(
                  outline ? a.strokeWidth || 4 : 0,
                  outline ? lineStyle : "Line",
                ),
                strokeLineJoin: "round",
              });
            }}
          />
        )}
      {a?.symbol && (
        <Slider
          title="Line weight"
          min={0.25}
          max={5}
          step={0.05}
          value={a.strokeWidth}
          set={(strokeWidth) => ed.update({ strokeWidth })}
        />
      )}
      <Colors color={color} set={apply} />
      {!a?.brushStroke && !a?.symbol && (
        <>
          <div className="row">
            <Swatch color={end} set={E} />
            <button
              className="outline grow"
              onClick={() =>
                apply(gradient(color, end, a?.width ?? ed.w, a?.height ?? ed.h))
              }
            >
              Apply gradient
            </button>
          </div>
          {a && (
            <>
              <div className="row">
                Outline
                <span className="grow" />
                <Swatch
                  color={typeof a.stroke === "string" ? a.stroke : "#000000"}
                  set={(stroke) =>
                    ed.update({ stroke, ...lineProps(a.strokeWidth || 2) })
                  }
                />
              </div>
              <Slider
                title="Outline width"
                min={hollow ? 1 : 0}
                value={a.stroke ? a.strokeWidth : 0}
                max={32}
                set={(v) =>
                  ed.update({
                    ...lineProps(v, v ? lineStyle : "Line"),
                    stroke: v ? a.stroke || "#000000" : null,
                  })
                }
              />
              <Options
                items={["Line", "Dash", "Dot"]}
                value={a.stroke && a.strokeWidth ? lineStyle : ""}
                set={(style) =>
                  ed.update({
                    stroke: a.stroke || "#000000",
                    ...lineProps(a.strokeWidth || 4, style),
                  })
                }
              />
              {a instanceof Rect && (
                <Slider
                  title="Corner radius"
                  value={a.rx}
                  max={Math.round(Math.min(a.width, a.height) / 2)}
                  set={(v) => ed.update({ rx: v, ry: v })}
                />
              )}
            </>
          )}
        </>
      )}
      {!a && ed.items.some((o) => o.backdrop) && (
        <button
          disabled={!ed.items.some((o) => o.backdrop && !o.visible)}
          className="outline"
          onClick={() => {
            ed.items
              .filter((o) => o.backdrop)
              .forEach((o) => o.set("visible", true));
            ed.commit();
          }}
        >
          Restore artwork
        </button>
      )}
    </Pop>
  );
}
function Typography({ ed, t }: { ed: Editor; t: IText }) {
  const style = selectedStyle(t);
  const bold = Number(style.fontWeight) > 550 || style.fontWeight === "bold";
  return (
    <>
      <Pop
        title="Font"
        className="fontPick"
        trigger={
          <>
            <span>{t.fontFamily}</span>
            <ChevronDown size={14} />
          </>
        }
      >
        {(close) => (
          <Fonts
            current={t.fontFamily}
            pick={(fontFamily) => {
              formatText(ed, t, { fontFamily });
              close();
            }}
          />
        )}
      </Pop>
      <input
        className="fontSize"
        aria-label="Font size"
        type="number"
        min="1"
        max="2000"
        key={t.fontSize}
        defaultValue={+t.fontSize.toFixed(1)}
        onBlur={(e) => {
          const n = +e.target.value;
          if (n > 0 && n <= 2000 && n !== t.fontSize)
            formatText(ed, t, { fontSize: n });
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
      {(
        [
          [Bold, "Bold", "b", bold],
          [Italic, "Italic", "i", style.fontStyle === "italic"],
          [Underline, "Underline", "u", !!style.underline],
        ] as const
      ).map(([symbol, label, key, active]) => (
        <Icon
          key={key}
          icon={symbol}
          title={label}
          active={active}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => toggleType(ed, t, key)}
        />
      ))}
      <Pop title="Text effects" trigger="Effects">
        <TextEffects ed={ed} t={t} />
      </Pop>
      <Pop title="Typography" trigger={<LetterText size={19} />}>
        <b>Typography</b>
        <div className="row">
          <Icon
            icon={List}
            title="Bulleted list"
            active={t.text.startsWith("• ")}
            onClick={() => paragraphList(ed, t, false)}
          />
          <Icon
            icon={ListOrdered}
            title="Numbered list"
            active={/^\d+\. /.test(t.text)}
            onClick={() => paragraphList(ed, t, true)}
          />
          <Icon
            icon={Strikethrough}
            title="Strikethrough"
            active={!!style.linethrough}
            onClick={() => toggleType(ed, t, "s")}
          />
          <button
            className={t.direction === "rtl" ? "chosen" : ""}
            onClick={() =>
              ed.update({ direction: t.direction === "rtl" ? "ltr" : "rtl" })
            }
            data-tip="Right-to-left text direction"
          >
            RTL
          </button>
        </div>
        <div className="row">
          {[AlignLeft, AlignCenter, AlignRight].map((I, i) => {
            const textAlign = ["left", "center", "right"][i];
            return (
              <Icon
                key={i}
                icon={I}
                title={"Align " + textAlign}
                active={textAlign === t.textAlign}
                onClick={() => ed.update({ textAlign })}
              />
            );
          })}
          <button
            onClick={() =>
              ed.update({
                text:
                  t.text === t.text.toUpperCase()
                    ? t.text.toLowerCase()
                    : t.text.toUpperCase(),
              })
            }
          >
            Aa
          </button>
        </div>
        <Slider
          title="Letter spacing"
          min={-100}
          max={650}
          value={t.charSpacing}
          set={(charSpacing) => ed.update({ charSpacing })}
        />
        <Slider
          title="Line height"
          min={0.6}
          max={3}
          step={0.05}
          value={t.lineHeight}
          set={(lineHeight) => ed.update({ lineHeight })}
        />
        <button
          className="outline"
          onClick={() => {
            const w = t.width * 1.1;
            ed.update({
              path: t.path
                ? undefined
                : new Path(
                    "M0 " +
                      w / 4 +
                      "Q " +
                      w / 2 +
                      " " +
                      -w / 4 +
                      " " +
                      w +
                      " " +
                      w / 4,
                    { fill: null, stroke: null },
                  ),
              textAlign: "center",
            });
          }}
        >
          {t.path ? "Straighten text" : "Curve text"}
        </button>
      </Pop>
    </>
  );
}
export function Toolbar({
  ed,
  go,
  upload,
}: {
  ed: Editor;
  go: (s: string) => void;
  upload: () => void;
}) {
  const a = ed.active;
  const [relative, relativeTo] = useState("Selection");
  const multi = a instanceof ActiveSelection;
  return (
    <div className="toolbar">
      {!a ? (
        <>
          <Icon
            icon={MousePointer2}
            active={ed.tool === "Select"}
            title="Select (V)"
            onClick={() => ed.setTool("Select")}
          />
          <Icon
            icon={Hand}
            active={ed.tool === "Pan"}
            title="Pan (H)"
            onClick={() => ed.setTool("Pan")}
          />
          <i />
          <Icon
            icon={Type}
            title="Add text (T)"
            onClick={() =>
              ed.addText("Your text", Math.round(Math.min(ed.w, ed.h) * 0.08))
            }
          />
          <Icon
            icon={Square}
            title="Rectangle (R)"
            onClick={() => ed.addShape("Rectangle")}
          />
          <Icon
            icon={Circle}
            title="Circle (O)"
            onClick={() => ed.addShape("Circle")}
          />
          <Icon
            icon={Minus}
            title="Line (L)"
            onClick={() => ed.addShape("Line")}
          />
          <Icon
            icon={PenLine}
            active={ed.tool === "Draw"}
            title="Draw (P)"
            onClick={() => go("Draw")}
          />
          <Icon icon={ImagePlus} title="Add image" onClick={upload} />
          <i />
          <Paint ed={ed} />
          {ed.items.some((o) => o.dataField) && (
            <button onClick={() => go("Bulk create")}>Bulk create</button>
          )}
        </>
      ) : (
        <>
          {a instanceof IText && <Typography ed={ed} t={a} />}
          {a instanceof FabricImage ? (
            <Pop
              title="Adjust image"
              trigger={
                <>
                  <SlidersHorizontal size={16} />
                  Edit image
                </>
              }
            >
              <Adjust ed={ed} o={a} />
            </Pop>
          ) : a instanceof Group ? (
            ed.active?.role === "table" ? (
              <button onClick={() => go("Tables")}>Edit table</button>
            ) : ed.active?.role === "watermark" ? (
              <button onClick={() => go("Watermark")}>Edit watermark</button>
            ) : ed.active?.role === "photo-frame" ? (
              <button onClick={() => go("Frames")}>Edit frame</button>
            ) : ed.active?.chart ? (
              <button onClick={() => go("Charts")}>Edit chart</button>
            ) : (
              <button onClick={() => ed.group()}>
                {a instanceof ActiveSelection ? (
                  <>
                    <GroupIcon size={17} />
                    Group
                  </>
                ) : (
                  <>
                    <Ungroup size={17} />
                    Ungroup
                  </>
                )}
              </button>
            )
          ) : (
            <Paint ed={ed} />
          )}
          {!multi && (
            <Icon
              title="Copy style"
              icon={PaintRoller}
              active={ed.tool === "Style"}
              onClick={() =>
                ed.tool === "Style" ? ed.setTool("Select") : ed.copyStyle(true)
              }
            />
          )}
          <Pop title="Opacity and effects" trigger={<Blend size={18} />}>
            <Slider
              title="Opacity"
              suffix="%"
              value={Math.round(a.opacity * 100)}
              set={(v) => ed.update({ opacity: v / 100 })}
            />
            <button
              className="outline"
              onClick={() =>
                ed.update({
                  shadow: a.shadow
                    ? null
                    : new Shadow({
                        color: "#00000075",
                        blur: 16,
                        offsetX: 4,
                        offsetY: 7,
                      }),
                })
              }
            >
              {a.shadow ? "Remove shadow" : "Add shadow"}
            </button>
            <Slider
              title="Shadow blur"
              disabled={!a.shadow}
              value={a.shadow?.blur ?? 16}
              set={(blur) =>
                ed.update({
                  shadow: new Shadow({ ...a.shadow?.toObject(), blur }),
                })
              }
            />
            <Slider
              title="Offset"
              min={-60}
              disabled={!a.shadow}
              value={a.shadow?.offsetY ?? 7}
              set={(offsetY) =>
                ed.update({
                  shadow: new Shadow({ ...a.shadow?.toObject(), offsetY }),
                })
              }
            />
          </Pop>
          <Pop
            title="Position"
            trigger={
              <>
                <Layers size={16} />
                <span className="bgLabel">Position</span>
              </>
            }
          >
            {multi ? (
              <>
                <b>Align to</b>
                <Options
                  items={["Selection", "Page"]}
                  value={relative}
                  set={relativeTo}
                />
              </>
            ) : (
              <b>Align to page</b>
            )}
            <div className="row">
              {[
                AlignStartVertical,
                AlignCenterVertical,
                AlignEndVertical,
                AlignStartHorizontal,
                AlignCenterHorizontal,
                AlignEndHorizontal,
              ].map((I, i) => (
                <Icon
                  icon={I}
                  key={i}
                  title={
                    ["Left", "Centre", "Right", "Top", "Middle", "Bottom"][i]
                  }
                  onClick={() => ed.align(i, multi && relative === "Selection")}
                />
              ))}
            </div>
            {multi && ed.c.getActiveObjects().length > 2 && (
              <>
                <b>Space evenly</b>
                <div className="row">
                  <button onClick={() => distribute(ed, false)}>
                    Horizontally
                  </button>
                  <button onClick={() => distribute(ed, true)}>
                    Vertically
                  </button>
                </div>
              </>
            )}
            <b>Layer order</b>
            <div className="alignControls">
              <Icon
                title="Send to back"
                icon={ArrowDownToLine}
                onClick={() => ed.reorder(-2)}
              />
              <Icon
                title="Backward"
                icon={ArrowDown}
                onClick={() => ed.reorder(-1)}
              />
              <Icon
                title="Forward"
                icon={ArrowUp}
                onClick={() => ed.reorder(1)}
              />
              <Icon
                title="Bring to front"
                icon={ArrowUpToLine}
                onClick={() => ed.reorder(2)}
              />
            </div>
            <div className="row">
              <button onClick={() => ed.update({ flipX: !a.flipX })}>
                <FlipHorizontal2 size={16} />
                Flip X
              </button>
              <button onClick={() => ed.update({ flipY: !a.flipY })}>
                <FlipVertical2 size={16} />
                Flip Y
              </button>
            </div>
            <Slider
              title="Rotation"
              value={a.angle > 180 ? a.angle - 360 : a.angle}
              min={-180}
              max={180}
              set={(angle) => {
                a.rotate(angle);
                ed.commit();
              }}
            />
          </Pop>
          <i />
          <Icon
            icon={Copy}
            title="Duplicate"
            onClick={() => ed.run(() => ed.duplicate())}
          />
          {!(a instanceof ActiveSelection) && (
            <Icon icon={Lock} title="Lock" onClick={() => ed.lock()} />
          )}
          <Icon icon={Trash2} title="Delete" onClick={() => ed.remove()} />
        </>
      )}
    </div>
  );
}

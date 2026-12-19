import { useEffect, useState, type ClipboardEvent } from "react";
import { Group, Rect, Shadow, Textbox, type FabricObject } from "fabric";
import { Lock, Minus, Plus } from "lucide-react";
import { z } from "zod";
import { Editor, type Layer } from "./editor";
import { loadFont } from "./library";
import { Swatch } from "./controls";
import "./tables.css";

const MAX_ROWS = 24,
  MAX_COLS = 12,
  MAX_CELL = 400;
const HEX_RE = /^#[0-9a-f]{6}$/i;
const FONT_SIZE = 20,
  PAD_X = 18,
  PAD_Y = 12,
  BORDER = 1.5;

const hexSchema = z.string().regex(HEX_RE);
const tableDataSchema = z.object({
  version: z.literal(1).default(1),
  rows: z
    .array(z.array(z.string().max(MAX_CELL)).min(1).max(MAX_COLS))
    .min(1)
    .max(MAX_ROWS),
  headerRow: z.boolean().default(true),
  banded: z.boolean().default(true),
  colors: z.object({
    headerBg: hexSchema,
    headerText: hexSchema,
    rowBg: hexSchema,
    altBg: hexSchema,
    text: hexSchema,
    border: hexSchema,
  }),
});

export type TableData = z.infer<typeof tableDataSchema>;
type TableColors = TableData["colors"];
type TableLayer = Layer & { tableData?: TableData };

const PRESETS: { name: string; colors: TableColors }[] = [
  {
    name: "Slate",
    colors: {
      headerBg: "#1e293b",
      headerText: "#ffffff",
      rowBg: "#ffffff",
      altBg: "#f1f5f9",
      text: "#0f172a",
      border: "#cbd5e1",
    },
  },
  {
    name: "Indigo",
    colors: {
      headerBg: "#4c35b5",
      headerText: "#ffffff",
      rowBg: "#ffffff",
      altBg: "#f3f0ff",
      text: "#1e1b33",
      border: "#d8d1f5",
    },
  },
  {
    name: "Forest",
    colors: {
      headerBg: "#165245",
      headerText: "#ffffff",
      rowBg: "#ffffff",
      altBg: "#eef7f4",
      text: "#102a24",
      border: "#bdd8d0",
    },
  },
  {
    name: "Night",
    colors: {
      headerBg: "#27272f",
      headerText: "#f8fafc",
      rowBg: "#14151b",
      altBg: "#1d1e26",
      text: "#e2e4ec",
      border: "#343642",
    },
  },
];

const COLOR_FIELDS: [keyof TableColors, string][] = [
  ["headerBg", "Header"],
  ["headerText", "Head text"],
  ["rowBg", "Row"],
  ["altBg", "Stripe"],
  ["text", "Text"],
  ["border", "Border"],
];

const defaultTable = (): TableData => ({
  version: 1,
  rows: [
    ["Metric", "Q1", "Q2", "Change"],
    ["Active readers", "48,200", "61,400", "+27%"],
    ["Avg. read time", "3m 12s", "3m 48s", "+19%"],
    ["Subscribers", "6,450", "8,910", "+38%"],
  ],
  headerRow: true,
  banded: true,
  colors: { ...PRESETS[0].colors },
});

function normalizeTable(data: TableData): TableData {
  const rows = data.rows.slice(0, MAX_ROWS);
  const cols = Math.min(MAX_COLS, Math.max(1, ...rows.map((r) => r.length)));
  const colors = Object.fromEntries(
    Object.entries(data.colors).map(([k, v]) => [
      k,
      HEX_RE.test(v)
        ? v.toLowerCase()
        : PRESETS[0].colors[k as keyof TableColors],
    ]),
  ) as TableColors;
  return {
    version: 1,
    headerRow: Boolean(data.headerRow),
    banded: Boolean(data.banded),
    colors,
    rows: rows.map((r) =>
      Array.from({ length: cols }, (_, c) =>
        String(r[c] ?? "").slice(0, MAX_CELL),
      ),
    ),
  };
}

function parseTSV(raw: string): string[][] | null {
  if (raw.length > 130000) return null;
  const lines = raw.replace(/\r\n?/g, "\n").split("\n");
  while (lines.length && !lines[lines.length - 1].length) lines.pop();
  if (!lines.length) return null;
  if (lines.length > MAX_ROWS) return null;
  const rows = lines.map((line) => line.split("\t"));
  if (
    rows.some(
      (row) => row.length > MAX_COLS || row.some((v) => v.length > MAX_CELL),
    )
  )
    return null;
  const cols = Math.max(1, ...rows.map((r) => r.length));
  return rows.map((r) => Array.from({ length: cols }, (_, c) => r[c] ?? ""));
}

function readTableData(obj: FabricObject | undefined): TableData | null {
  if (!obj || !(obj instanceof Group)) return null;
  const layer = obj as TableLayer;
  if (layer.role !== "table") return null;
  const parsed = tableDataSchema.safeParse(layer.tableData);
  return parsed.success ? normalizeTable(parsed.data) : null;
}

const isLocked = (obj: FabricObject | undefined) =>
  !!obj && (obj.selectable === false || obj.evented === false);

function cloneShadow(shadow: FabricObject["shadow"]): Shadow | null {
  if (!(shadow instanceof Shadow)) return null;
  const { type: _omit, ...opts } = shadow.toObject();
  return new Shadow(opts);
}

function rowFill(data: TableData, r: number): string {
  if (data.headerRow && r === 0) return data.colors.headerBg;
  const bodyIdx = data.headerRow ? r - 1 : r;
  return data.banded && bodyIdx % 2 === 1
    ? data.colors.altBg
    : data.colors.rowBg;
}

function buildTableGroup(raw: TableData): Group {
  const data = normalizeTable(raw);
  const colCount = data.rows[0].length;
  const colWidths = Array.from({ length: colCount }, (_, c) => {
    const longest = Math.max(
      4,
      ...data.rows.map((r) =>
        Math.max(...(r[c] || "").split("\n").map((s) => s.length)),
      ),
    );
    return Math.round(
      Math.max(
        116,
        Math.min(340, longest * (FONT_SIZE * 0.62) + PAD_X * 2 + 8),
      ),
    );
  });
  const cells = data.rows.map((row, r) => {
    const header = data.headerRow && r === 0;
    return row.map((text, c) => {
      const tb = new Textbox(text, {
        width: colWidths[c] - PAD_X * 2,
        fontFamily: "Inter",
        fontSize: FONT_SIZE,
        fontWeight: header ? 700 : 400,
        lineHeight: 1.2,
        textAlign: "left",
        splitByGrapheme: true,
        fill: header ? data.colors.headerText : data.colors.text,
        strokeWidth: 0,
        originX: "left",
        originY: "center",
      });
      tb.initDimensions();
      return tb;
    });
  });
  const rowHeights = cells.map((row) =>
    Math.max(
      46,
      Math.ceil(Math.max(...row.map((tb) => tb.height))) + PAD_Y * 2,
    ),
  );
  const rects: Rect[] = [];
  const texts: Textbox[] = [];
  let y = 0;
  for (let r = 0; r < data.rows.length; r++) {
    const rh = rowHeights[r],
      fill = rowFill(data, r);
    let x = 0;
    for (let c = 0; c < colCount; c++) {
      const cw = colWidths[c];
      rects.push(
        new Rect({
          left: x,
          top: y,
          originX: "left",
          originY: "top",
          width: cw,
          height: rh,
          fill,
          stroke: data.colors.border,
          strokeWidth: BORDER,
        }),
      );
      const tb = cells[r][c];
      tb.set({ left: x + PAD_X, top: y + rh / 2 });
      tb.setCoords();
      texts.push(tb);
      x += cw;
    }
    y += rh;
  }
  const group = new Group([...rects, ...texts], {
    subTargetCheck: false,
    interactive: false,
  });
  (group as TableLayer).set({ role: "table", name: "Table", tableData: data });
  group.setCoords();
  return group;
}

export function TablesPanel({ ed }: { ed: Editor }) {
  const active = ed.active;
  const activeData = readTableData(active);
  const activeTable =
    activeData && active instanceof Group
      ? (active as TableLayer & Group)
      : null;
  const locked = !!ed.page.locked || isLocked(activeTable ?? undefined);
  const [draft, setDraft] = useState<TableData>(
    () => activeData ?? defaultTable(),
  );
  const [tsv, setTsv] = useState("");
  const activeUid = activeTable?.uid;
  const activeSig = activeData ? JSON.stringify(activeData) : "";

  useEffect(() => {
    if (activeData) setDraft(activeData);
  }, [activeUid, activeSig]);

  const rows = draft.rows;
  const colCount = rows[0]?.length ?? 1;

  const setCell = (r: number, c: number, val: string) =>
    setDraft({
      ...draft,
      rows: rows.map((row, ri) =>
        ri === r
          ? row.map((cell, ci) => (ci === c ? val.slice(0, MAX_CELL) : cell))
          : row,
      ),
    });

  const applyTsv = (raw: string) => {
    const parsed = parseTSV(raw);
    if (!parsed) {
      ed.toast(
        "Paste up to 24 rows and 12 columns, with 400 characters per cell.",
      );
      return false;
    }
    setDraft({ ...draft, rows: parsed });
    ed.toast(`Loaded ${parsed.length} × ${parsed[0].length} table`);
    return true;
  };

  const handlePaste = (e: ClipboardEvent<HTMLDivElement>) => {
    const text = e.clipboardData.getData("text/plain");
    if (!/[\t\n\r]/.test(text)) return;
    e.preventDefault();
    applyTsv(text);
  };

  const setColor = (key: keyof TableColors, hex: string) => {
    if (HEX_RE.test(hex))
      setDraft({
        ...draft,
        colors: { ...draft.colors, [key]: hex.toLowerCase() },
      });
  };

  const commitTable = () => {
    if (ed.page.locked) return;
    if (activeTable && isLocked(activeTable)) {
      ed.toast("Unlock this table to update it");
      return;
    }
    const clean = normalizeTable(draft);
    void ed.run(async () => {
      await loadFont("Inter");
      if (ed.page.locked || (activeTable && isLocked(activeTable))) return;
      const g = buildTableGroup(clean);
      if (activeTable && ed.items.includes(activeTable)) {
        const t = activeTable as TableLayer;
        g.set({
          left: activeTable.left,
          top: activeTable.top,
          scaleX: (activeTable.scaleX * activeTable.width) / g.width,
          scaleY: (activeTable.scaleY * activeTable.width) / g.width,
          angle: activeTable.angle,
          flipX: activeTable.flipX,
          flipY: activeTable.flipY,
          skewX: activeTable.skewX,
          skewY: activeTable.skewY,
          originX: activeTable.originX,
          originY: activeTable.originY,
          opacity: activeTable.opacity,
          visible: activeTable.visible,
          shadow: cloneShadow(activeTable.shadow),
          uid: t.uid,
          name: t.name || "Table",
          ...(t.sourceRole !== undefined ? { sourceRole: t.sourceRole } : {}),
          selectable: activeTable.selectable,
          evented: activeTable.evented,
        });
        if (
          g.getScaledHeight() >
          Math.max(activeTable.getScaledHeight(), ed.h * 0.85)
        )
          g.scaleToHeight(Math.max(activeTable.getScaledHeight(), ed.h * 0.85));
        g.setCoords();
        const before = ed.state;
        const idx = ed.items.indexOf(activeTable);
        ed.c.discardActiveObject();
        ed.c.remove(activeTable);
        ed.c.insertAt(idx, g);
        ed.select([g]);
        ed.commit(before);
      } else {
        g.scaleToWidth(
          Math.min(
            ed.w * 0.72,
            Math.max(ed.w * 0.35, clean.rows[0].length * 165),
          ),
        );
        if (g.getScaledHeight() > ed.h * 0.78) g.scaleToHeight(ed.h * 0.78);
        ed.insert(g);
      }
    });
  };

  return (
    <div className="tablesPanel">
      <div className="tb-head">
        <span className="tb-badge">
          {activeTable ? "Editing table" : "New table"}
        </span>
        <span className="grow" />
        {activeTable && (
          <button
            type="button"
            className="outline"
            onClick={() => {
              ed.select([]);
              setDraft(defaultTable());
            }}
          >
            New
          </button>
        )}
      </div>

      {locked && (
        <div className="tb-lock" role="status">
          <Lock size={14} />
          <span>
            {ed.page.locked ? "Page is locked." : "Selected table is locked."}
          </span>
        </div>
      )}

      <div className="tb-previewWrap" aria-label="Table preview">
        <table className="tb-preview">
          <tbody>
            {rows.map((row, r) => {
              const header = draft.headerRow && r === 0;
              return (
                <tr key={r}>
                  {row.map((cell, c) => (
                    <td
                      key={c}
                      style={{
                        background: rowFill(draft, r),
                        color: header
                          ? draft.colors.headerText
                          : draft.colors.text,
                        borderColor: draft.colors.border,
                        fontWeight: header ? 700 : 400,
                      }}
                    >
                      {cell || "\u00a0"}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="tb-gridWrap" onPaste={handlePaste}>
        <table className="tb-grid" style={{ minWidth: colCount * 66 }}>
          <tbody>
            {rows.map((row, r) => (
              <tr
                key={r}
                className={draft.headerRow && r === 0 ? "is-header" : ""}
              >
                {row.map((cell, c) => (
                  <td key={c}>
                    <input
                      aria-label={`Row ${r + 1} column ${c + 1}`}
                      value={cell}
                      maxLength={MAX_CELL}
                      disabled={locked}
                      onChange={(e) => setCell(r, c, e.target.value)}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="tb-controls">
        <button
          type="button"
          aria-label="Add row"
          disabled={locked || rows.length >= MAX_ROWS}
          onClick={() =>
            setDraft({ ...draft, rows: [...rows, Array(colCount).fill("")] })
          }
        >
          <Plus size={12} />
          Row
        </button>
        <button
          type="button"
          aria-label="Remove last row"
          disabled={locked || rows.length <= 1}
          onClick={() => setDraft({ ...draft, rows: rows.slice(0, -1) })}
        >
          <Minus size={12} />
          Row
        </button>
        <button
          type="button"
          aria-label="Add column"
          disabled={locked || colCount >= MAX_COLS}
          onClick={() =>
            setDraft({ ...draft, rows: rows.map((r) => [...r, ""]) })
          }
        >
          <Plus size={12} />
          Col
        </button>
        <button
          type="button"
          aria-label="Remove last column"
          disabled={locked || colCount <= 1}
          onClick={() =>
            setDraft({ ...draft, rows: rows.map((r) => r.slice(0, -1)) })
          }
        >
          <Minus size={12} />
          Col
        </button>
      </div>

      <details className="tb-tsv">
        <summary>Paste TSV data</summary>
        <textarea
          aria-label="Paste TSV"
          placeholder={"Col A\tCol B\nOne\tTwo"}
          value={tsv}
          disabled={locked}
          onChange={(e) => setTsv(e.target.value)}
        />
        <button
          type="button"
          className="outline wide"
          disabled={locked || !tsv.trim()}
          onClick={() => applyTsv(tsv) && setTsv("")}
        >
          Apply TSV
        </button>
      </details>

      <div className="tb-toggles">
        <label>
          <input
            type="checkbox"
            disabled={locked}
            checked={draft.headerRow}
            onChange={(e) =>
              setDraft({ ...draft, headerRow: e.target.checked })
            }
          />
          Header row
        </label>
        <label>
          <input
            type="checkbox"
            disabled={locked}
            checked={draft.banded}
            onChange={(e) => setDraft({ ...draft, banded: e.target.checked })}
          />
          Banded rows
        </label>
      </div>

      <div className="tb-presets">
        {PRESETS.map((p) => (
          <button
            key={p.name}
            type="button"
            disabled={locked}
            onClick={() => setDraft({ ...draft, colors: { ...p.colors } })}
          >
            <i style={{ background: p.colors.headerBg }} />
            {p.name}
          </button>
        ))}
      </div>

      <div
        className={"tb-colors" + (locked ? " is-locked" : "")}
        aria-disabled={locked}
      >
        {COLOR_FIELDS.map(([key, label]) => (
          <div className="tb-colorItem" key={key}>
            <Swatch
              title={label}
              color={draft.colors[key]}
              set={(v) => !locked && setColor(key, v)}
            />
            <span>{label}</span>
          </div>
        ))}
      </div>

      <button
        type="button"
        className="primary wide"
        disabled={locked || ed.busy}
        onClick={commitTable}
      >
        {activeTable ? "Update table" : "Insert table"}
      </button>
      <p className="tb-hint">
        Paste spreadsheet cells directly into any cell to resize and fill the
        grid.
      </p>
    </div>
  );
}

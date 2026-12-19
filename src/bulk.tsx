import { filledFrameJson } from "./frames";
import { useEffect, useMemo, useRef, useState } from "react";
import { FabricText, Group, IText } from "fabric";
import {
  AlertTriangle,
  CheckCircle2,
  FileUp,
  Info,
  Lock,
  FileSpreadsheet,
  Trash2,
  CopyPlus,
} from "lucide-react";
import { Editor, Layer, type Page } from "./editor";
import { uid } from "./project";
import "./bulk.css";

const MAX_INPUT_CHARS = 524_288; // 512 KB of text
const MAX_FILE_BYTES = 1_048_576; // 1 MB file picker limit
const MAX_COLUMNS = 40;
const MAX_BATCH_ROWS = 200;
const MAX_CELL_CHARS = 4_000;
const MAX_PROJECT_PAGES = 500;
const MAX_PAGE_NAME = 80;
const PREVIEW_ROWS = 5;
const TOKEN_SOURCE = "\\{\\{([^{}]+?)\\}\\}";

const EXAMPLE_CSV = [
  "Name,Role,City,Tagline",
  'Maya Lin,Design Lead,San Francisco,"Clarity, craft & speed"',
  'Tomas Novak,Product Engineer,Prague,"Builds ""local-first"" tools"',
  'Amina Patel,Editorial Director,London,"Stories worth\nsharing"',
  'Kenji Sato,Research Analyst,Tokyo,"Signals over noise"',
].join("\n");

type Delimiter = "," | "\t" | ";";
type DelimiterMode = "auto" | Delimiter;

type ParsedTable = {
  delimiter: Delimiter;
  formatLabel: string;
  headers: string[];
  rows: string[][];
  totalRows: number;
  warnings: string[];
  error: string;
  headerLookup: Map<string, number>;
};

type EditableTextLayer = {
  pathKey: string;
  binding: string;
  field?: string;
  label: string;
  snippet: string;
  text: string;
  placeholders: string[];
  inGroup: boolean;
};

type StatusMessage = {
  tone: "ok" | "error" | "warn";
  text: string;
};

function makeTokenRegex() {
  return new RegExp(TOKEN_SOURCE, "g");
}

function extractPlaceholders(text: string): string[] {
  const re = makeTokenRegex();
  const seen = new Set<string>();
  const out: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    const token = match[1].trim();
    if (!token) continue;
    const key = token.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(token);
    }
  }
  return out;
}

function stripBom(input: string): string {
  return input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
}

function detectDelimiter(input: string): Delimiter {
  const sample = input.slice(0, 65_536);
  const candidates: Delimiter[] = ["\t", ",", ";"];
  let best: Delimiter = ",";
  let bestScore = -1;

  for (const delim of candidates) {
    const counts: number[] = [];
    let count = 0;
    let inQuotes = false;
    let atFieldStart = true;

    for (let i = 0; i < sample.length && counts.length < 16; i++) {
      const ch = sample[i];
      if (inQuotes) {
        if (ch === '"') {
          if (sample[i + 1] === '"') {
            i++;
          } else {
            inQuotes = false;
          }
        }
        continue;
      }

      if (ch === '"' && atFieldStart) {
        inQuotes = true;
        atFieldStart = false;
      } else if (ch === delim) {
        count++;
        atFieldStart = true;
      } else if (ch === "\r" || ch === "\n") {
        if (ch === "\r" && sample[i + 1] === "\n") i++;
        if (count > 0 || !atFieldStart) {
          counts.push(count);
        }
        count = 0;
        atFieldStart = true;
      } else {
        atFieldStart = false;
      }
    }
    if (counts.length < 16 && (count > 0 || !atFieldStart)) {
      counts.push(count);
    }

    const total = counts.reduce((sum, n) => sum + n, 0);
    if (total === 0) continue;

    const first = counts[0];
    const nonZeroRows = counts.filter((n) => n > 0).length;
    const consistent = counts.every((n) => n === first);
    const avg = total / counts.length;
    const variance =
      counts.reduce((sum, n) => sum + (n - avg) * (n - avg), 0) / counts.length;

    // Prioritize delimiters present consistently across sampled rows,
    // with a mild preference order Tab > Comma > Semicolon on exact ties.
    const priority = delim === "\t" ? 0.3 : delim === "," ? 0.2 : 0.1;
    const score =
      nonZeroRows * 10 +
      (consistent ? 15 : 0) +
      Math.min(avg, 12) -
      variance * 4 +
      priority;

    if (score > bestScore) {
      bestScore = score;
      best = delim;
    }
  }

  return best;
}

function formatLabelFor(delim: Delimiter): string {
  if (delim === "\t") return "TSV";
  if (delim === ";") return "CSV (;)";
  return "CSV";
}

function parseDelimited(
  rawInput: string,
  mode: DelimiterMode,
  hasHeaders: boolean,
): ParsedTable {
  const cleaned = stripBom(rawInput);
  const emptyResult = (error = "", delim: Delimiter = ","): ParsedTable => ({
    delimiter: delim,
    formatLabel: formatLabelFor(delim),
    headers: [],
    rows: [],
    totalRows: 0,
    warnings: [],
    error,
    headerLookup: new Map(),
  });

  if (!cleaned.trim()) {
    return emptyResult("");
  }

  if (cleaned.length > MAX_INPUT_CHARS) {
    return emptyResult(
      `Data is too large (${Math.ceil(cleaned.length / 1024)} KB). Keep input under 512 KB.`,
    );
  }

  const delimiter: Delimiter =
    mode === "auto" ? detectDelimiter(cleaned) : mode;
  const warnings: string[] = [];

  const records: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let justClosedQuote = false;
  let fieldStarted = false;
  let truncatedCells = 0;

  const pushCell = () => {
    if (field.length > MAX_CELL_CHARS) {
      truncatedCells++;
      row.push(field.slice(0, MAX_CELL_CHARS));
    } else {
      row.push(field);
    }
    field = "";
    justClosedQuote = false;
    fieldStarted = false;
  };

  const pushRow = () => {
    pushCell();
    records.push(row);
    row = [];
  };

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];

    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          if (field.length <= MAX_CELL_CHARS) field += '"';
          i++;
        } else {
          inQuotes = false;
          justClosedQuote = true;
        }
      } else if (ch === "\r") {
        if (cleaned[i + 1] === "\n") i++;
        if (field.length <= MAX_CELL_CHARS) field += "\n";
      } else {
        if (field.length <= MAX_CELL_CHARS) field += ch;
      }
      continue;
    }

    if (ch === '"' && !fieldStarted && !justClosedQuote) {
      inQuotes = true;
      fieldStarted = true;
      continue;
    }

    if (ch === delimiter) {
      pushCell();
      continue;
    }

    if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && cleaned[i + 1] === "\n") i++;
      pushRow();
      continue;
    }

    if (justClosedQuote) {
      // Ignore stray spaces/tabs right after a closing quote; preserve other characters defensively.
      if (ch === " " || ch === "\t") continue;
      justClosedQuote = false;
    }

    fieldStarted = true;
    if (field.length <= MAX_CELL_CHARS) field += ch;
  }

  if (fieldStarted || justClosedQuote || row.length > 0 || inQuotes) {
    pushRow();
  }

  if (inQuotes) {
    warnings.push("Unclosed quote detected — check the end of your data.");
  }

  // Drop completely empty trailing lines and blank single-cell lines.
  while (
    records.length > 0 &&
    records[records.length - 1].length === 1 &&
    records[records.length - 1][0].trim() === ""
  ) {
    records.pop();
  }
  const nonEmptyRecords = records.filter(
    (r) => !(r.length === 1 && r[0].trim() === ""),
  );

  if (!nonEmptyRecords.length) {
    return emptyResult("No rows found in the pasted data.", delimiter);
  }

  let widest = nonEmptyRecords.reduce((max, r) => Math.max(max, r.length), 0);
  if (widest > MAX_COLUMNS) {
    warnings.push(
      `Only the first ${MAX_COLUMNS} columns are kept (found ${widest}).`,
    );
    widest = MAX_COLUMNS;
  }

  let rawHeaders: string[];
  let body: string[][];
  if (hasHeaders) {
    rawHeaders = nonEmptyRecords[0].slice(0, MAX_COLUMNS);
    body = nonEmptyRecords.slice(1);
  } else {
    rawHeaders = Array.from({ length: widest }, (_, i) => `Column ${i + 1}`);
    body = nonEmptyRecords;
  }

  // Deduplicate headers cleanly while preserving readable names.
  const seenHeaders = new Map<string, number>();
  let duplicateHeaders = 0;
  const headers = rawHeaders.map((h, i) => {
    const base = h.replace(/[\r\n]+/g, " ").trim() || `Column ${i + 1}`;
    const key = base.toLowerCase();
    const count = (seenHeaders.get(key) ?? 0) + 1;
    seenHeaders.set(key, count);
    if (count > 1) {
      duplicateHeaders++;
      return `${base} (${count})`;
    }
    return base;
  });

  if (duplicateHeaders > 0) {
    warnings.push(
      `${duplicateHeaders} duplicate column ${duplicateHeaders === 1 ? "header was" : "headers were"} renamed.`,
    );
  }

  const headerCount = headers.length;
  if (!headerCount) {
    return emptyResult("No columns detected.", delimiter);
  }

  let extraCellRows = 0;
  let shortRows = 0;
  const normalizedRows = body.map((r) => {
    if (r.length > headerCount) {
      extraCellRows++;
      return r.slice(0, headerCount);
    }
    if (r.length < headerCount) {
      shortRows++;
      return [...r, ...Array(headerCount - r.length).fill("")];
    }
    return r;
  });

  if (extraCellRows > 0) {
    warnings.push(
      `${extraCellRows} ${extraCellRows === 1 ? "row has" : "rows have"} extra cells beyond the ${headerCount} headers (ignored).`,
    );
  }
  if (shortRows > 0) {
    warnings.push(
      `${shortRows} shorter ${shortRows === 1 ? "row was" : "rows were"} padded with empty cells.`,
    );
  }
  if (truncatedCells > 0) {
    warnings.push(
      `${truncatedCells} ${truncatedCells === 1 ? "cell exceeded" : "cells exceeded"} ${MAX_CELL_CHARS.toLocaleString()} characters and was trimmed.`,
    );
  }

  const totalRows = normalizedRows.length;
  let rows = normalizedRows;
  if (totalRows > MAX_BATCH_ROWS) {
    rows = normalizedRows.slice(0, MAX_BATCH_ROWS);
    warnings.push(
      `Batch limit is ${MAX_BATCH_ROWS} rows. Only the first ${MAX_BATCH_ROWS} of ${totalRows} rows will be used.`,
    );
  }

  const headerLookup = new Map<string, number>();
  headers.forEach((h, i) => {
    const key = h.trim().toLowerCase();
    if (!headerLookup.has(key)) headerLookup.set(key, i);
  });

  if (hasHeaders && totalRows === 0) {
    warnings.push("Headers detected — add at least one data row below.");
  }

  return {
    delimiter,
    formatLabel: formatLabelFor(delimiter),
    headers,
    rows,
    totalRows,
    warnings,
    error: "",
    headerLookup,
  };
}

function shorten(text: string, max = 32): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (!flat) return "(empty)";
  return flat.length > max ? flat.slice(0, max - 1) + "…" : flat;
}

function collectEditableTextLayers(items: Layer[]): {
  layers: EditableTextLayer[];
  lockedSkipped: number;
} {
  const layers: EditableTextLayer[] = [];
  let lockedSkipped = 0;

  const walk = (
    list: Layer[],
    prefix: number[],
    inGroup: boolean,
    parentLocked: boolean,
  ) => {
    list.forEach((obj, index) => {
      const path = [...prefix, index];
      if (
        ["watermark", "photo-frame", "table"].includes(obj.role ?? "") ||
        obj.chart
      )
        return;

      const isLocked = parentLocked || !obj.selectable || !obj.evented;

      if (obj instanceof Group) {
        walk(obj.getObjects() as Layer[], path, true, isLocked);
        return;
      }

      if (obj instanceof FabricText) {
        if (isLocked) {
          lockedSkipped++;
          return;
        }
        const text = obj.text ?? "";
        const rawName = (obj as Layer).name?.trim();
        layers.push({
          pathKey: path.join("."),
          binding: (obj as Layer).uid || path.join("."),
          field: (obj as Layer).dataField?.key,
          label: rawName || shorten(text, 24),
          snippet: shorten(text, 34),
          text,
          placeholders: extractPlaceholders(text),
          inGroup,
        });
      }
    });
  };

  walk(items, [], false, false);
  return { layers, lockedSkipped };
}

function sanitizePageJson(raw: any): {
  objects: any[];
  version?: string;
  background?: any;
} {
  const out: Record<string, any> = {
    objects: Array.isArray(raw?.objects) ? raw.objects : [],
  };
  if (typeof raw?.version === "string") out.version = raw.version;
  if (raw?.background !== undefined) out.background = raw.background;
  return out as { objects: any[]; version?: string; background?: any };
}

function isJsonTextObject(obj: any): boolean {
  return (
    obj &&
    typeof obj === "object" &&
    (obj.type === "IText" || obj.type === "Textbox" || obj.type === "Text") &&
    typeof obj.text === "string"
  );
}

function isJsonLocked(obj: any): boolean {
  return obj?.selectable === false || obj?.evented === false;
}

function isJsonSkipped(obj: any): boolean {
  return (
    ["watermark", "photo-frame", "table"].includes(obj?.role) ||
    Boolean(obj?.chart)
  );
}

function applyRowToJson(
  objects: any[],
  row: string[],
  headerLookup: Map<string, number>,
  directMap: Map<string, number>,
) {
  const walk = (list: any[], prefix: number[], skipEdits: boolean) => {
    for (let i = 0; i < list.length; i++) {
      const obj = list[i];
      if (!obj || typeof obj !== "object") continue;
      // Assign a fresh unique uid to every cloned object recursively.
      obj.uid = uid();

      const path = [...prefix, i];
      const pathKey = path.join(".");
      const skipHere = skipEdits || isJsonLocked(obj) || isJsonSkipped(obj);

      if (obj.type === "Group" && Array.isArray(obj.objects)) {
        walk(obj.objects, path, skipHere);
        continue;
      }

      if (skipHere || !isJsonTextObject(obj)) continue;

      const mappedCol = directMap.get(pathKey);
      if (mappedCol !== undefined) {
        const nextText = row[mappedCol] ?? "";
        if (nextText !== obj.text) {
          obj.text = nextText;
          if (
            obj.type === "IText" &&
            Number.isFinite(obj.dataField?.width) &&
            obj.dataField.width > 0
          ) {
            const sample = new FabricText(nextText, {
              fontFamily: obj.fontFamily,
              fontSize: obj.fontSize,
              fontWeight: obj.fontWeight,
              charSpacing: obj.charSpacing,
            });
            const factor = Math.min(
              1,
              obj.dataField.width / Math.max(1, sample.width),
            );
            obj.scaleX *= factor;
            obj.scaleY *= factor;
            sample.dispose();
          }
          if (obj.styles && typeof obj.styles === "object") obj.styles = [];
        }
        continue;
      }

      let replaced = false;
      const re = makeTokenRegex();
      const nextText = obj.text.replace(re, (full: string, rawName: string) => {
        const colIdx = headerLookup.get(String(rawName).trim().toLowerCase());
        if (colIdx === undefined) return full;
        replaced = true;
        return row[colIdx] ?? "";
      });
      if (replaced && nextText !== obj.text) {
        obj.text = nextText;
        if (obj.styles && typeof obj.styles === "object") obj.styles = [];
      }
    }
  };

  walk(objects, [], false);
}

function formatGeneratedPageName(
  baseName: string,
  row: string[],
  rowIndex: number,
  titleColIndex: number | null,
): string {
  const fallback = `${baseName} · ${rowIndex + 1}`;
  if (titleColIndex === null) return fallback.slice(0, MAX_PAGE_NAME);
  const raw = (row[titleColIndex] ?? "").replace(/[\r\n]+/g, " ").trim();
  return (raw || fallback).slice(0, MAX_PAGE_NAME);
}

export function BulkPanel({
  ed,
  download,
}: {
  ed: Editor;
  download: (range: string) => void;
}) {
  const [batch, setBatch] = useState<string[]>([]);
  const batchPages = ed.pages.flatMap((page, i) =>
    batch.includes(page.id) && !page.hidden ? [i + 1] : [],
  );
  const [rawData, setRawData] = useState("");
  const [delimiterMode, setDelimiterMode] = useState<DelimiterMode>("auto");
  const [hasHeaders, setHasHeaders] = useState(true);
  const [images, setImages] = useState<File[]>([]);
  const [photoMap, setPhotoMap] = useState<Record<string, string>>({});
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [titleCol, setTitleCol] = useState("");
  const [status, setStatus] = useState<StatusMessage | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Clear transient status when switching projects.
  useEffect(() => {
    setStatus(null);
    setMapping({});
    setRawData("");
    setBatch([]);
    setImages([]);
    setTitleCol("");
  }, [ed.projectKey]);

  // Clear layer-specific direct mappings when navigating to a different page.
  useEffect(() => {
    setMapping({});
    setPhotoMap({});
  }, [ed.page.id]);

  const parsed = useMemo(
    () => parseDelimited(rawData, delimiterMode, hasHeaders),
    [rawData, delimiterMode, hasHeaders],
  );

  // Read live canvas layers fresh on render so edits/locks reflect immediately.
  const { layers: textLayers, lockedSkipped } = useMemo(
    () => collectEditableTextLayers(ed.items),
    [ed, ed.revision, ed.index, ed.projectKey],
  );

  // Active direct mappings filtered to existing layers and valid column indices.
  const activeDirectMap = new Map<string, number>();
  for (const layer of textLayers) {
    const match =
      typeof layer.field === "string"
        ? parsed.headerLookup.get(layer.field.toLowerCase())
        : undefined;
    const val =
      (Object.hasOwn(mapping, layer.binding)
        ? mapping[layer.binding]
        : undefined) ?? (match === undefined ? undefined : String(match));
    if (val === undefined || val === "") continue;
    const idx = Number(val);
    if (Number.isInteger(idx) && idx >= 0 && idx < parsed.headers.length) {
      activeDirectMap.set(layer.pathKey, idx);
    }
  }

  // Detected {{placeholders}} across unlocked text layers not overridden by a direct mapping.
  const placeholderTokens: { token: string; matched: boolean }[] = [];
  const seenPlaceholder = new Set<string>();
  for (const layer of textLayers) {
    if (activeDirectMap.has(layer.pathKey)) continue;
    for (const token of layer.placeholders) {
      const key = token.toLowerCase();
      if (seenPlaceholder.has(key)) continue;
      seenPlaceholder.add(key);
      placeholderTokens.push({
        token,
        matched: parsed.headerLookup.has(key),
      });
    }
  }

  const matchedPlaceholderCount = placeholderTokens.filter(
    (p) => p.matched,
  ).length;
  const frames = ed.items.flatMap((target, index) =>
    target.selectable &&
    target.visible &&
    target.role === "photo-frame" &&
    target.uid
      ? [{ target, index, id: target.uid }]
      : [],
  );
  const photoBindings = frames.flatMap((f) => {
    const col = photoMap[f.id];
    return col && parsed.headers[Number(col)] !== undefined
      ? [{ ...f, col: Number(col) }]
      : [];
  });
  const nameKey = (name: string) => name.trim().normalize("NFC").toLowerCase();
  const byName = new Map(images.map((file) => [nameKey(file.name), file]));
  const totalBindings =
    activeDirectMap.size + matchedPlaceholderCount + photoBindings.length;

  const validTitleCol =
    titleCol !== "" &&
    Number.isInteger(Number(titleCol)) &&
    Number(titleCol) >= 0 &&
    Number(titleCol) < parsed.headers.length
      ? Number(titleCol)
      : null;

  const remainingSlots = Math.max(0, MAX_PROJECT_PAGES - ed.pages.length);
  const willGenerate = Math.min(parsed.rows.length, remainingSlots);
  const cappedByProjectLimit =
    parsed.rows.length > remainingSlots && remainingSlots > 0;

  const missing = new Set<string>();
  const used = new Set<File>();
  for (const row of parsed.rows.slice(0, willGenerate))
    for (const { col } of photoBindings) {
      const name = row[col] ?? "";
      const file = byName.get(nameKey(name));
      if (file) used.add(file);
      else missing.add(name.trim() || "(blank filename)");
    }
  let disabledReason = "";
  if (ed.page.locked) {
    disabledReason = "Unlock the current page to generate pages.";
  } else if (!rawData.trim()) {
    disabledReason = "Paste CSV or TSV data to begin.";
  } else if (parsed.error) {
    disabledReason = parsed.error;
  } else if (parsed.rows.length === 0) {
    disabledReason = "Add at least one data row below the headers.";
  } else if (remainingSlots === 0) {
    disabledReason = `Project limit reached (${MAX_PROJECT_PAGES} pages max).`;
  } else if (photoBindings.length && images.length !== byName.size) {
    disabledReason = "Choose photos with unique filenames.";
  } else if (missing.size) {
    disabledReason =
      "Missing photos: " +
      [...missing].slice(0, 3).join(", ") +
      (missing.size > 3 ? " and " + (missing.size - 3) + " more" : "");
  } else if (
    [...used].some((f) => f.size > 15 * 1024 * 1024) ||
    [...used].reduce((n, f) => n + f.size, 0) > 64 * 1024 * 1024
  ) {
    disabledReason = "Choose up to 64 MB of photos, 15 MB each.";
  } else if (totalBindings === 0) {
    disabledReason = frames.length
      ? "Map a frame to a filename column or connect a text layer."
      : textLayers.length === 0
        ? "Add an editable text layer on this page first."
        : "Map a text layer to a column or add matching {{placeholders}}.";
  }

  const canGenerate = !disabledReason && !ed.busy && willGenerate > 0;

  async function loadLocalFile(file?: File) {
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setStatus({
        tone: "error",
        text: `File is too large (${Math.ceil(file.size / 1024)} KB). Choose a file up to 1 MB.`,
      });
      return;
    }
    try {
      const text = await file.text();
      if (stripBom(text).length > MAX_INPUT_CHARS) {
        setStatus({
          tone: "error",
          text: "File content exceeds the 512 KB text limit.",
        });
        return;
      }
      setRawData(stripBom(text));
      setStatus({
        tone: "ok",
        text: `Loaded ${file.name}.`,
      });
    } catch {
      setStatus({
        tone: "error",
        text: "Could not read that file.",
      });
    }
  }

  function generate() {
    if (!canGenerate) return;
    ed.run(async () => {
      if (ed.page.locked) {
        setStatus({
          tone: "warn",
          text: "Unlock the current page before generating.",
        });
        return;
      }
      if (ed.active instanceof IText && ed.active.isEditing) {
        ed.active.exitEditing();
      }
      ed.c.discardActiveObject();

      const before = ed.state;
      const sourcePage = before.pages[before.index];
      const baseName = sourcePage.name?.trim() || "Page";
      const templateJson = sanitizePageJson(ed.c.toObject());
      const slots = Math.max(0, MAX_PROJECT_PAGES - before.pages.length);
      const count = Math.min(parsed.rows.length, slots);

      if (count <= 0) {
        setStatus({
          tone: "error",
          text: `Project limit reached (${MAX_PROJECT_PAGES} pages max).`,
        });
        return;
      }

      const replacements = new Map<string, any>();
      const generated: Page[] = [];
      for (let i = 0; i < count; i++) {
        const row = parsed.rows[i];
        const clonedJson = structuredClone(templateJson);
        for (const { target, col, index, id } of photoBindings) {
          const name = nameKey(row[col] ?? "");
          const key = JSON.stringify([id, name]);
          if (!replacements.has(key))
            replacements.set(
              key,
              await filledFrameJson(target, byName.get(name)!),
            );
          clonedJson.objects[index] = structuredClone(replacements.get(key));
        }
        applyRowToJson(
          clonedJson.objects,
          row,
          parsed.headerLookup,
          activeDirectMap,
        );
        generated.push({
          id: uid(),
          deck: sourcePage.deck,
          layout: sourcePage.layout,
          name: formatGeneratedPageName(baseName, row, i, validTitleCol),
          w: sourcePage.w,
          h: sourcePage.h,
          locked: false,
          hidden: false,
          json: clonedJson,
          thumb: undefined,
        });
      }

      const insertAt = before.index + 1;
      const nextPages = before.pages.slice();
      nextPages.splice(insertAt, 0, ...generated);

      await ed.restore({ ...before, pages: nextPages, index: insertAt }, true);
      ed.commit(before);
      setBatch(generated.map((p) => p.id));

      const label = count === 1 ? "page" : "pages";
      setStatus({
        tone: "ok",
        text: `Created ${count} ${label}. Undo once to remove them.`,
      });
    });
  }

  const previewRows = parsed.rows.slice(0, PREVIEW_ROWS);
  const extraPreviewCount = Math.max(0, parsed.rows.length - PREVIEW_ROWS);

  return (
    <div className="bulkPanel">
      {ed.page.locked && (
        <div className="bulkPanel-notice is-warn" role="status">
          <Lock size={14} />
          <span>
            This page is locked. Unlock it to inspect or generate bulk copies.
          </span>
        </div>
      )}

      <section className="bulkPanel-section">
        <div className="bulkPanel-head">
          <span className="bulkPanel-label">Data (CSV / TSV)</span>
          <span className="bulkPanel-spacer" />
          <button
            type="button"
            className="bulkPanel-miniBtn"
            disabled={ed.page.locked}
            onClick={() => {
              setMapping({});
              setRawData(EXAMPLE_CSV);
              setDelimiterMode("auto");
              setHasHeaders(true);
              setStatus(null);
            }}
          >
            <FileSpreadsheet size={12} />
            Example
          </button>
          <button
            type="button"
            className="bulkPanel-miniBtn"
            disabled={!rawData || ed.page.locked}
            onClick={() => {
              setRawData("");
              setMapping({});
              setTitleCol("");
              setStatus(null);
            }}
            aria-label="Clear data"
            title="Clear data"
          >
            <Trash2 size={12} />
          </button>
        </div>

        <textarea
          className="bulkPanel-textarea"
          aria-label="CSV or TSV data"
          disabled={ed.page.locked}
          spellCheck={false}
          placeholder={
            "Name,Role,City\nMaya Lin,Lead,SF\nTomas Novak,Engineer,Prague"
          }
          value={rawData}
          onChange={(e) => {
            setRawData(e.target.value);
            if (status) setStatus(null);
          }}
        />

        <div className="bulkPanel-controls">
          <label
            className={
              "bulkPanel-fileBtn" + (ed.page.locked ? " is-disabled" : "")
            }
            title="Load local .csv, .tsv, or .txt file (up to 1 MB)"
          >
            <FileUp size={13} />
            <span>Import file</span>
            <input
              ref={fileRef}
              hidden
              type="file"
              accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
              disabled={ed.page.locked}
              onChange={(e) => {
                void loadLocalFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          <select
            className="bulkPanel-select"
            aria-label="Delimiter"
            disabled={ed.page.locked}
            value={delimiterMode}
            onChange={(e) => {
              setDelimiterMode(e.target.value as DelimiterMode);
              if (status) setStatus(null);
            }}
          >
            <option value="auto">Auto</option>
            <option value=",">Comma</option>
            <option value={"\t"}>Tab</option>
            <option value=";">Semicolon</option>
          </select>
        </div>

        <label className="bulkPanel-check">
          <input
            type="checkbox"
            disabled={ed.page.locked}
            checked={hasHeaders}
            onChange={(e) => {
              setHasHeaders(e.target.checked);
              if (status) setStatus(null);
            }}
          />
          <span>First row is headers</span>
        </label>

        {parsed.error && (
          <div className="bulkPanel-notice is-error" role="alert">
            <AlertTriangle size={14} />
            <span>{parsed.error}</span>
          </div>
        )}

        {parsed.warnings.length > 0 && (
          <div className="bulkPanel-warnings">
            {parsed.warnings.map((w) => (
              <div key={w} className="bulkPanel-notice is-warn">
                <AlertTriangle size={13} />
                <span>{w}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {!parsed.error && parsed.headers.length > 0 && (
        <section className="bulkPanel-section">
          <div className="bulkPanel-head">
            <span className="bulkPanel-label">Preview</span>
            <span className="bulkPanel-spacer" />
            <span className="bulkPanel-meta">
              {parsed.rows.length} {parsed.rows.length === 1 ? "row" : "rows"} ·{" "}
              {parsed.headers.length}{" "}
              {parsed.headers.length === 1 ? "column" : "columns"} ·{" "}
              {parsed.formatLabel}
            </span>
          </div>

          {parsed.rows.length > 0 && (
            <div className="bulkPanel-tableWrap">
              <table className="bulkPanel-table">
                <thead>
                  <tr>
                    <th className="bulkPanel-rowIdx">#</th>
                    {parsed.headers.map((h, i) => (
                      <th key={i} title={h}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewRows.map((row, ri) => (
                    <tr key={ri}>
                      <td className="bulkPanel-rowIdx">{ri + 1}</td>
                      {row.map((cell, ci) => (
                        <td key={ci} title={cell}>
                          {cell.replace(/\n/g, " ↵ ")}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {extraPreviewCount > 0 && (
                <div className="bulkPanel-tableMore">
                  +{extraPreviewCount} more{" "}
                  {extraPreviewCount === 1 ? "row" : "rows"}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {placeholderTokens.length > 0 && (
        <section className="bulkPanel-section">
          <div className="bulkPanel-head">
            <span className="bulkPanel-label">Placeholders</span>
            <span className="bulkPanel-spacer" />
            <span className="bulkPanel-meta">
              {matchedPlaceholderCount}/{placeholderTokens.length} matched
            </span>
          </div>
          <div className="bulkPanel-badges">
            {placeholderTokens.map((item) => (
              <span
                key={item.token.toLowerCase()}
                className={
                  "bulkPanel-badge " +
                  (item.matched ? "is-matched" : "is-missing")
                }
                title={
                  item.matched
                    ? `Matches column "${item.token}"`
                    : `No column matches "${item.token}"`
                }
              >
                {item.matched ? (
                  <CheckCircle2 size={11} />
                ) : (
                  <AlertTriangle size={11} />
                )}
                <span>{`{{${item.token}}}`}</span>
              </span>
            ))}
          </div>
        </section>
      )}

      {frames.length > 0 && (
        <section className="bulkPanel-section">
          <div className="bulkPanel-head">
            <span className="bulkPanel-label">Map photos by filename</span>
          </div>
          <p>
            Choose local photos. Use filenames including the extension in your
            spreadsheet.
          </p>
          <input
            aria-label="Batch photos"
            type="file"
            accept="image/png,image/jpeg,image/webp,image/avif,image/gif"
            multiple
            style={{ maxWidth: "100%" }}
            onChange={(e) => setImages(Array.from(e.currentTarget.files ?? []))}
          />
          <div className="bulkPanel-mapList">
            {frames.map(({ target, id }, i) => (
              <div className="bulkPanel-mapRow" key={id}>
                <span className="bulkPanel-mapName">
                  {i + 1}. {target.name || "Frame"}
                </span>
                <select
                  aria-label={"Photo column for frame " + (i + 1)}
                  value={photoMap[id] ?? ""}
                  onChange={(e) =>
                    setPhotoMap({ ...photoMap, [id]: e.target.value })
                  }
                >
                  <option value="">Keep photo</option>
                  {parsed.headers.map((h, i) => (
                    <option key={i} value={i}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          {photoBindings.length > 0 && (
            <span className="bulkPanel-meta">
              {used.size} matching photos · {missing.size} missing
            </span>
          )}
        </section>
      )}
      <section className="bulkPanel-section">
        <div className="bulkPanel-head">
          <span className="bulkPanel-label">Map text layers</span>
          <span className="bulkPanel-spacer" />
          <span className="bulkPanel-meta">
            {textLayers.length} {textLayers.length === 1 ? "layer" : "layers"}
          </span>
        </div>

        {textLayers.length === 0 ? (
          <div className="bulkPanel-empty">
            Add a text box or use a placeholder like <code>{"{{Name}}"}</code>{" "}
            to insert a column from your data.
          </div>
        ) : (
          <div className="bulkPanel-mapList">
            {textLayers.map((layer) => {
              const value = activeDirectMap.has(layer.pathKey)
                ? String(activeDirectMap.get(layer.pathKey))
                : "";
              return (
                <div className="bulkPanel-mapRow" key={layer.pathKey}>
                  <div className="bulkPanel-mapInfo">
                    <span className="bulkPanel-mapName" title={layer.label}>
                      {layer.label}
                    </span>
                    {layer.inGroup && (
                      <span className="bulkPanel-mapTag">Group</span>
                    )}
                    {!value && layer.placeholders.length > 0 && (
                      <span className="bulkPanel-mapTag">
                        {layer.placeholders.length}{" "}
                        {layer.placeholders.length === 1 ? "token" : "tokens"}
                      </span>
                    )}
                  </div>
                  <div className="bulkPanel-mapSnippet" title={layer.text}>
                    {layer.snippet}
                  </div>
                  <select
                    className="bulkPanel-select"
                    aria-label={`Map layer ${layer.label}`}
                    disabled={ed.page.locked || parsed.headers.length === 0}
                    value={value}
                    onChange={(e) => {
                      const next = e.target.value;
                      setMapping((prev) => ({
                        ...prev,
                        [layer.binding]: next,
                      }));
                      if (status) setStatus(null);
                    }}
                  >
                    <option value="">Keep / {`{{placeholders}}`}</option>
                    {parsed.headers.map((h, idx) => (
                      <option key={idx} value={String(idx)}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>
        )}

        {lockedSkipped > 0 && (
          <div className="bulkPanel-hint">
            <Info size={12} style={{ verticalAlign: "-2px", marginRight: 4 }} />
            {lockedSkipped} locked text{" "}
            {lockedSkipped === 1 ? "layer" : "layers"} skipped.
          </div>
        )}
      </section>

      <section className="bulkPanel-footer">
        <div className="bulkPanel-field">
          <label className="bulkPanel-label" htmlFor="bulk-title-col">
            Page title
          </label>
          <select
            id="bulk-title-col"
            className="bulkPanel-select"
            disabled={ed.page.locked || parsed.headers.length === 0}
            value={validTitleCol !== null ? String(validTitleCol) : ""}
            onChange={(e) => setTitleCol(e.target.value)}
          >
            <option value="">
              Default ({(ed.page.name?.trim() || "Page").slice(0, 20)} · 1)
            </option>
            {parsed.headers.map((h, idx) => (
              <option key={idx} value={String(idx)}>
                {h}
              </option>
            ))}
          </select>
        </div>

        {cappedByProjectLimit && (
          <div className="bulkPanel-notice is-warn">
            <AlertTriangle size={13} />
            <span>
              Project limit is {MAX_PROJECT_PAGES} pages ({ed.pages.length}{" "}
              used). Only the first {remainingSlots}{" "}
              {remainingSlots === 1 ? "row" : "rows"} will be generated.
            </span>
          </div>
        )}

        <div className="bulkPanel-summary">
          <span>
            {willGenerate > 0 && totalBindings > 0 ? (
              <>
                <strong>{willGenerate}</strong>{" "}
                {willGenerate === 1 ? "page" : "pages"} ·{" "}
                <strong>{totalBindings}</strong>{" "}
                {totalBindings === 1 ? "field" : "fields"} mapped
              </>
            ) : (
              "Original page is kept untouched"
            )}
          </span>
          <span>
            {ed.pages.length}/{MAX_PROJECT_PAGES}
          </span>
        </div>

        <button
          type="button"
          className="primary bulkPanel-generate"
          disabled={!canGenerate}
          onClick={generate}
        >
          <CopyPlus size={15} />
          {willGenerate > 0 && totalBindings > 0
            ? `Generate ${willGenerate} ${willGenerate === 1 ? "page" : "pages"}`
            : "Generate pages"}
        </button>

        {batchPages.length > 0 && (
          <button
            className="outline wide"
            onClick={() => download(batchPages.join(","))}
          >
            Download batch ({batchPages.length})
          </button>
        )}

        {!status && disabledReason && rawData.trim() !== "" && (
          <div className="bulkPanel-hint">{disabledReason}</div>
        )}

        <div className="bulkPanel-status" role="status">
          {status && (
            <div
              className={
                "bulkPanel-notice " +
                (status.tone === "ok"
                  ? "is-ok"
                  : status.tone === "warn"
                    ? "is-warn"
                    : "is-error")
              }
            >
              {status.tone === "ok" ? (
                <CheckCircle2 size={14} />
              ) : (
                <AlertTriangle size={14} />
              )}
              <span>{status.text}</span>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

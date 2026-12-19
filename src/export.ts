import { stage } from "./render";
import {
  canExportBitmap,
  dataURL,
  saveBlob,
  usedFonts,
  type Editor,
  type Layer,
  type Page,
} from "./editor";
import { fonts } from "./library";
import { pdfSize } from "./sizes";

export function exportPages(ed: Editor, scope: string) {
  if (scope === "current") return [ed.page];
  if (scope === "visible") return ed.pages.filter((p) => !p.hidden);
  const numbers = new Set<number>();
  for (const range of scope.split(",")) {
    const matches = /^\s*(\d+)(?:\s*-\s*(\d+))?\s*$/.exec(range);
    if (!matches) return [];
    const start = Number(matches[1]),
      end = Number(matches[2] ?? start);
    if (start < 1 || start > end || end > ed.pages.length) return [];
    for (let n = start; n <= end; n++) numbers.add(n);
  }
  return ed.pages.filter((p, i) => numbers.has(i + 1) && !p.hidden);
}

async function renderImage(
  page: Page,
  fmt: string,
  scale: number,
  transparent: boolean,
  fontCSS: (family: string) => Promise<string>,
) {
  const s = await stage(page, fmt === "SVG" ? 1 : scale);
  try {
    if (transparent) {
      s.backgroundColor = "";
      s.remove(...s.getObjects().filter((o) => (o as Layer).backdrop));
      s.renderAll();
    }
    if (fmt === "SVG") {
      const css = await Promise.all(usedFonts(page.json).map(fontCSS));
      const svg = s
        .toSVG()
        .replace("<defs>", () => "<defs><style>" + css.join("\n") + "</style>");
      return new Blob([svg], { type: "image/svg+xml" });
    }
    return await new Promise<Blob>((ok, fail) =>
      s
        .getElement()
        .toBlob(
          (b) => (b ? ok(b) : fail(Error("Image too large"))),
          fmt === "JPG" ? "image/jpeg" : "image/png",
          0.97,
        ),
    );
  } finally {
    await s.dispose();
  }
}

async function printPages(pages: Page[], title: string) {
  const { jsPDF } = await import("jspdf");
  let pdf: InstanceType<typeof jsPDF> | undefined;
  for (const page of pages) {
    const [pw, ph] = pdfSize(page.w, page.h);
    const orientation = page.w > page.h ? "landscape" : "portrait";
    if (!pdf) pdf = new jsPDF({ unit: "pt", format: [pw, ph], orientation });
    else pdf.addPage([pw, ph], orientation);
    const s = await stage(page);
    try {
      pdf.addImage(
        s.toDataURL({ format: "jpeg", quality: 0.98, multiplier: 1 }),
        "JPEG",
        0,
        0,
        pw,
        ph,
      );
    } finally {
      await s.dispose();
    }
  }
  pdf?.save(title + ".pdf");
}

export async function exportDesign(
  ed: Editor,
  fmt: string,
  scale: number,
  transparent: boolean,
  scope: string,
) {
  const pages = exportPages(ed, scope);
  if (!pages.length) throw Error("Choose at least one visible page");
  if (fmt === "PDF") return printPages(pages, ed.title);
  if (fmt !== "SVG" && pages.some(({ w, h }) => !canExportBitmap(w, h, scale)))
    throw Error("Choose a smaller resolution");
  const css = new Map<string, string>();
  const fontCSS = async (family: string) => {
    const cached = css.get(family);
    if (cached) return cached;
    const src =
      ed.suite.fonts[family] ||
      (await dataURL(await (await fetch("./fonts/" + fonts[family])).blob()));
    const value =
      "@font-face{font-family:'" + family + "';src:url(" + src + ")}";
    css.set(family, value);
    return value;
  };
  const render = (page: Page) =>
    renderImage(page, fmt, scale, transparent, fontCSS);
  const ext = "." + fmt.toLowerCase();
  if (pages.length === 1)
    return saveBlob(await render(pages[0]), ed.title + ext);

  // Keep one rendered canvas alive at a time. Store compressed images directly
  // and avoid making a second contiguous copy of a large ZIP.
  const { Zip, ZipPassThrough } = await import("fflate");
  const chunks: Blob[] = [];
  const zip = new Zip((err, data) => {
    if (err) throw err;
    chunks.push(new Blob([new Uint8Array(data)]));
  });
  try {
    for (const p of pages) {
      const id = String(ed.pages.indexOf(p) + 1).padStart(3, "0");
      const label = p.name
        ?.replace(/[^\p{L}\p{N}_ -]+/gu, "")
        .trim()
        .slice(0, 80);
      const file = new ZipPassThrough(id + (label ? " - " + label : "") + ext);
      const blob = await render(p);
      zip.add(file);
      file.push(new Uint8Array(await blob.arrayBuffer()), true);
    }
    zip.end();
    saveBlob(new Blob(chunks, { type: "application/zip" }), ed.title + ".zip");
  } finally {
    zip.terminate();
  }
}

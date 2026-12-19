import { useEffect, useState } from "react";
import { Download, Printer } from "lucide-react";
import DOMPurify from "dompurify";
import type { Editor, Page } from "./editor";
import { Dialog } from "./controls";
import { pdfSize } from "./sizes";
import { stage } from "./render";
const mm = 72 / 25.4;
function geometry(p: Page, bleed: boolean, marks: boolean) {
  const [w, h] = pdfSize(p.w, p.h);
  const b = bleed ? 3 * mm : 0,
    margin = b + (marks ? 6 * mm : 0);
  const width = w + 2 * margin,
    height = h + 2 * margin;
  const scale = Math.max((w + 2 * b) / w, (h + 2 * b) / h);
  const lines: number[][] = [];
  if (marks)
    for (const x of [margin, width - margin]) {
      for (const y of [margin, height - margin]) {
        const dx = x === margin ? -1 : 1,
          dy = y === margin ? -1 : 1;
        lines.push(
          [x + dx * (b + mm), y, x + dx * (b + 5 * mm), y],
          [x, y + dy * (b + mm), x, y + dy * (b + 5 * mm)],
        );
      }
    }
  return { w, h, width, height, b, margin, scale, lines };
}
async function printPDF(
  pages: Page[],
  name: string,
  bleed: boolean,
  marks: boolean,
) {
  const { jsPDF } = await import("jspdf");
  let doc: InstanceType<typeof jsPDF> | undefined;
  for (const p of pages) {
    const g = geometry(p, bleed, marks);
    const { width, height, w, h, scale, lines } = g;
    const orientation = width > height ? "landscape" : "portrait";
    if (!doc)
      doc = new jsPDF({ unit: "pt", orientation, format: [width, height] });
    else doc.addPage([width, height], orientation);
    const sc = await stage(p);
    try {
      doc.saveGraphicsState();
      const pad = g.margin - g.b;
      doc
        .rect(pad, pad, w + g.b * 2, h + g.b * 2, null)
        .clip()
        .discardPath();
      doc.addImage(
        sc.toDataURL({ format: "jpeg", quality: 0.99, multiplier: 1 }),
        "JPEG",
        (width - w * scale) / 2,
        (height - h * scale) / 2,
        w * scale,
        h * scale,
      );
      doc.restoreGraphicsState();
      doc.setDrawColor(0);
      doc.setLineWidth(0.4);
      for (const [x, y, a, b] of lines) doc.line(x, y, a, b);
    } finally {
      await sc.dispose();
    }
  }
  doc?.save(name + " - print.pdf");
}

// Let the browser draw SVG paths and live type at print resolution. The
// separate print tree has no editor chrome or keyboard handlers.
async function printVector(p: Page, bleed: boolean, marks: boolean) {
  const g = geometry(p, bleed, marks);
  const stageCanvas = await stage(p);
  const root = document.createElement("div");
  const css = document.createElement("style");
  try {
    const svg = stageCanvas.toSVG({ suppressPreamble: true });
    const content = DOMPurify.sanitize(svg, {
      USE_PROFILES: { svg: true, svgFilters: true },
      FORBID_TAGS: ["style", "script", "foreignObject", "a"],
      RETURN_DOM_FRAGMENT: true,
    });
    const picture = content?.querySelector("svg");
    if (!picture) throw Error("The page could not be prepared.");
    for (const el of picture.querySelectorAll("*")) {
      for (const attr of [...el.attributes]) {
        if (
          attr.localName === "href" &&
          !/^(?:#|data:image\/(?:png|gif|jpeg|webp|avif);base64,)/i.test(
            attr.value,
          )
        )
          el.removeAttributeNode(attr);
      }
    }
    const { width, height, w, h, b, margin, scale, lines } = g;
    root.id = "printSheet";
    root.style.cssText =
      "overflow:hidden;position:fixed;left:-20000px;top:0;background:white;width:" +
      width +
      "pt;height:" +
      height +
      "pt";
    const art = document.createElement("div");
    art.style.cssText =
      "position:absolute;overflow:hidden;inset:" + (margin - b) + "pt";
    picture.setAttribute("width", w * scale + "pt");
    picture.setAttribute("height", h * scale + "pt");
    picture.style.cssText =
      "position:absolute;left:50%;top:50%;transform:translate(-50%,-50%)";
    art.append(picture);
    root.append(art);
    for (const [x1, y1, x2, y2] of lines) {
      const mark = document.createElement("div");
      mark.style.cssText =
        "position:absolute;background:black;left:" +
        Math.min(x1, x2) +
        "pt;top:" +
        Math.min(y1, y2) +
        "pt;width:" +
        (Math.abs(x1 - x2) || 0.4) +
        "pt;height:" +
        (Math.abs(y1 - y2) || 0.4) +
        "pt";
      root.append(mark);
    }
    css.textContent =
      "@media print{@page{margin:0;size:" +
      width +
      "pt " +
      height +
      "pt}html,body{margin:0!important;padding:0!important;overflow:visible!important}body>*:not(#printSheet){display:none!important}#printSheet{position:relative!important;left:0!important;print-color-adjust:exact;-webkit-print-color-adjust:exact}}";
    document.head.append(css);
    document.body.append(root);
    await document.fonts.ready;
    await Promise.all(
      Array.from(picture.querySelectorAll("image"), (el) => {
        const image = new Image();
        image.src = el.href.baseVal;
        return image.decode();
      }),
    );
    window.print();
  } finally {
    root.remove();
    css.remove();
    await stageCanvas.dispose();
  }
}
export function PrintSetup({ ed, close }: { ed: Editor; close: () => void }) {
  const [bleed, B] = useState(false),
    [marks, M] = useState(true),
    [all, A] = useState(false);
  const p = ed.page;
  const { w, h, width, height, margin, scale, b } = geometry(p, bleed, marks);
  const [image, I] = useState(p.thumb);
  useEffect(() => {
    I(ed.bitmap(Math.min(1, 720 / Math.max(p.w, p.h))).toDataURL());
  }, [p.id]);
  const size = (x: number, y: number) =>
    [x, y].map((v) => Number((v / mm).toFixed(1))).join(" × ") + " mm";
  const pages = all ? ed.pages.filter((v) => !v.hidden) : [p];
  function start(pdf: boolean) {
    close();
    ed.run(async () => {
      ed.capture();
      if (pdf)
        await printPDF(
          all ? ed.pages.filter((v) => !v.hidden) : [ed.page],
          ed.title,
          bleed,
          marks,
        );
      else await printVector(ed.page, bleed, marks);
    });
  }
  return (
    <Dialog title="Print setup" close={close}>
      <div className="printPreview">
        <div
          style={{
            width: Math.min(288, (180 * width) / height),
            aspectRatio: width + "/" + height,
            position: "relative",
            background: "white",
          }}
        >
          <div
            style={{
              position: "absolute",
              inset:
                (100 * (margin - b)) / height +
                "% " +
                (100 * (margin - b)) / width +
                "%",
              overflow: "hidden",
            }}
          >
            <img
              alt="Print preview"
              src={image}
              style={{
                width: ((w * scale) / (w + 2 * b)) * 100 + "%",
                height: ((h * scale) / (h + 2 * b)) * 100 + "%",
                position: "absolute",
                top: "50%",
                left: "50%",
                transform: "translate(-50%,-50%)",
              }}
            />
          </div>
          <svg
            viewBox={"0 0 " + width + " " + height}
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
            }}
          >
            {geometry(p, bleed, marks).lines.map(([x1, y1, x2, y2], i) => (
              <line
                key={i}
                {...{ x1, y1, x2, y2 }}
                stroke="black"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            <rect
              x={margin}
              y={margin}
              width={w}
              height={h}
              stroke="#8750ed"
              strokeDasharray="4 3"
              vectorEffect="non-scaling-stroke"
              fill="none"
            />
          </svg>
        </div>
      </div>
      <div className="printInfo">
        <strong>Trim · {size(w, h)}</strong>
        <span>Sheet · {size(width, height)}</span>
      </div>
      <label className="row">
        <input
          type="checkbox"
          checked={bleed}
          onChange={(e) => B(e.target.checked)}
        />
        3 mm bleed
      </label>
      <label className="row">
        <input
          type="checkbox"
          checked={marks}
          onChange={(e) => M(e.target.checked)}
        />
        Crop marks
      </label>
      <p className="printNote">
        {bleed
          ? "Bleed enlarges the artwork slightly. Keep important details inside the purple trim line."
          : "The purple line shows the finished size. Print at actual size with margins off."}
      </p>
      <button className="outline wide" onClick={() => start(false)}>
        <Printer size={16} />
        Print current page as SVG
      </button>
      <label className="row">
        <input
          type="checkbox"
          checked={all}
          onChange={(e) => A(e.target.checked)}
        />
        Include all visible pages in PDF
      </label>
      <button
        className="primary wide"
        disabled={!pages.length}
        onClick={() => start(true)}
      >
        <Download size={16} />
        Download print PDF
      </button>
      <small className="muted">
        The PDF uses raster images. Browser printing preserves supported vector
        artwork and type.
      </small>
    </Dialog>
  );
}

import {
  Circle,
  Group,
  FabricObject,
  FabricText,
  Path,
  Rect,
  StaticCanvas,
} from "fabric";

import types from "./chart-types.json";
export const categories: Record<string, string[]> = types;
export const palettes = [
  [
    "#4b7df6",
    "#ac8df5",
    "#ffb35f",
    "#ffd852",
    "#21c79b",
    "#ff7899",
    "#33bfe2",
    "#7064d5",
  ],
  ["#007d76", "#10baa0", "#94dfb4", "#efbb66", "#ef826c", "#5982c4"],
  ["#771e54", "#c44278", "#ff769e", "#ffc5a6", "#ffac52", "#ef6252"],
  ["#193451", "#37608b", "#6e98c4", "#9fc3eb", "#ffc15e", "#dc6468"],
  ["#7548df", "#ca74f4", "#ff87bf", "#ffb984", "#98e6ee", "#61a8fa"],
  ["#000000", "#515151", "#8c8c8c", "#bdbdbd", "#d1d1d1", "#353535"],
];
export type Chart = {
  kind: string;
  data: string;
  color: string;
  names?: string[];
  title?: string;
  palette?: number;
  background?: string;
  grid?: boolean;
  labels?: boolean;
  values?: boolean;
  legend?: boolean;
};
export const multi = (k: string) =>
  [
    "Grouped",
    "Stacked",
    "Multi-line",
    "Multi-area",
    "Stacked area",
    "100% stacked",
    "Stacked row",
    "Grouped row",
    "Bar & line",
    "Radar",
    "Range area",
    "Streamgraph",
  ].includes(k);
export const circular = (k: string) =>
  /Pie|donut/i.test(k) || k === "Waffle" || k === "Radial bars";
export const xy = (k: string) => k === "Scatter" || k === "Bubble";
function sampleRows(kind: string) {
  if (kind === "Funnel")
    return [
      ["Visits", 820],
      ["Trials", 551],
      ["Orders", 337],
      ["Renewals", 165],
    ];
  if (kind === "Waterfall")
    return [
      ["Opening", 40],
      ["Sales", 28],
      ["Returns", -15],
      ["Licensing", 24],
      ["Costs", -18],
      ["Services", 10],
    ];
  if (kind === "Radar" || kind === "Rose")
    return [
      ["Speed", 84, 49],
      ["Power", 56, 89],
      ["Range", 98, 57],
      ["Control", 72, 95],
      ["Balance", 48, 70],
      ["Agility", 77, 35],
    ];
  if (xy(kind))
    return [
      [5, 16, 8],
      [8, 40, 20],
      [12, 25, 4],
      [17, 53, 12],
      [24, 46, 27],
      [30, 76, 15],
      [37, 62, 6],
      [40, 85, 22],
    ];
  if (circular(kind) || kind === "Treemap")
    return [
      ["Sales", 54],
      ["Finance", 26],
      ["Marketing", 15],
      ["HR", 9],
    ];
  const values =
    kind === "Streamgraph"
      ? [
          [7, 34, 18, 38, 17, 6],
          [9, 28, 41, 22, 14, 7],
          [5, 12, 9, 15, 32, 5],
        ]
      : [
          [24, 46, 39, 62, 70, 91],
          [14, 24, 30, 26, 54, 61],
          [9, 14, 11, 18, 30, 47],
        ];
  return ["Jan", "Feb", "Mar", "Apr", "May", "Jun"].map((name, i) => [
    name,
    ...values.map((row) => row[i]),
  ]);
}
export function sample(kind: string): Chart {
  const named: Record<string, string[]> = {
    "Range area": ["Label", "High", "Low"],
    "Bar & line": ["Label", "Actual", "Target"],
  };
  const names =
    named[kind] ??
    (xy(kind) ? ["X", "Y", "Size"] : ["Label", "North", "West", "East"]);
  const columns = multi(kind) || kind === "Bubble" ? names.length : 2;
  return {
    kind,
    names,
    data: sampleRows(kind)
      .map((row) => row.slice(0, columns).join("\t"))
      .join("\n"),
    color: palettes[0][0],
    background: "White",
    values: kind === "Funnel" || kind === "Waterfall",
  };
}
export function parseRows(data: string) {
  return data
    .split(/\r?\n/)
    .slice(0, 32)
    .map((row) =>
      row.includes("\t")
        ? row.split("\t")
        : row.trim().split(/\s*[,;]\s*|\s+(?=-?[\d.]+$)/),
    )
    .map((row) => row.slice(0, 4));
}
function format(n: number) {
  return new Intl.NumberFormat("en", {
    notation: Math.abs(n) >= 10000 ? "compact" : "standard",
    maximumSignificantDigits: 4,
  }).format(n);
}
export function chart(spec: Chart, mini = false) {
  const { kind: k } = spec,
    palette = [...(palettes[spec.palette || 0] || palettes[0])];
  palette[0] = spec.color;
  const rows = parseRows(spec.data).filter((row) => row.some((s) => s.trim()));
  const series = multi(k)
    ? Math.max(1, ...rows.map((r) => r.length - 1))
    : k === "Bubble"
      ? 2
      : 1;
  const data = rows.map((row) =>
    Array.from({ length: series }, (_, j) => Number(row[j + 1] || 0)),
  );
  const names = rows.map((row) => row[0]?.trim().slice(0, 48)),
    n = rows.length;
  if (
    !n ||
    names.some((s) => !s) ||
    data.some((r) => r.some((v) => !isFinite(v) || Math.abs(v) > 1e12)) ||
    rows.some((r) => !r.slice(1).some((c) => c.trim()))
  )
    throw Error("Give each row a label and a number.");
  const normalized = k === "100% stacked",
    stream = k === "Streamgraph",
    fall = k === "Waterfall",
    combo = k === "Bar & line",
    stacked = k.startsWith("Stacked") || normalized || stream,
    parts = circular(k) || ["Treemap", "Funnel", "Rose"].includes(k),
    scatter = xy(k);
  const total = data.reduce((s, r) => s + r[0], 0);
  if (
    (parts || stacked) &&
    (data.flat().some((v) => v < 0) || (!total && parts))
  )
    throw Error("Use positive values for this chart.");
  if (k === "Radar" && data.flat().some((v) => v < 0))
    throw Error("Use non-negative values for a radar chart.");
  if (normalized)
    for (const row of data) {
      const sum = row.reduce((a, b) => a + b, 0);
      if (sum) row.forEach((v, i) => (row[i] = (v / sum) * 100));
    }
  if ((combo || k === "Range area") && series < 2)
    throw Error("Add another series for this chart.");
  if (scatter && names.some((s) => !Number.isFinite(+s) || Math.abs(+s) > 1e12))
    throw Error("Use numbers for the X and Y axes.");
  if (k === "Bubble" && data.some((r) => r[1] < 0))
    throw Error("Use positive bubble sizes.");
  const objects: FabricObject[] = [];
  const dark = spec.background === "Dark",
    ink = dark ? "#f1f3ff" : "#192238",
    muted = dark ? "#c4cade" : "#515d72",
    rule = dark ? "#3a4050" : "#e4e8f1";
  const bg =
    spec.background === "Transparent"
      ? "transparent"
      : dark
        ? "#171c2c"
        : "#ffffff";
  function onColour(fill: string) {
    const [r, g, b] = [1, 3, 5]
      .map((i) => parseInt(fill.slice(i, i + 2), 16) / 255)
      .map((c) => (c < 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return r * 0.2126 + g * 0.7152 + b * 0.0722 > 0.179 ? "#000000" : "#ffffff";
  }
  const paint = (i: number) => palette[i % palette.length];
  function box(
    x: number,
    y: number,
    w: number,
    h: number,
    fill: string,
    r = 0,
  ) {
    objects.push(
      new Rect({
        left: x + w / 2,
        top: y + h / 2,
        width: w,
        height: h,
        fill,
        strokeWidth: 0,
        rx: r,
        ry: r,
      }),
    );
  }
  function dot(
    left: number,
    top: number,
    radius: number,
    fill: string,
    opacity = 1,
  ) {
    if (radius > 0)
      objects.push(
        new Circle({ left, top, radius, fill, strokeWidth: 0, opacity }),
      );
  }
  function text(
    str: string,
    x: number,
    y: number,
    fontSize: number,
    max: number,
    fill = ink,
    anchor: "left" | "center" | "right" = "center",
    weight = 550,
  ) {
    const t = new FabricText(str, {
      left: x,
      top: y,
      originX: anchor,
      fontFamily: "Inter",
      fontWeight: weight,
      fontSize,
      fill,
      strokeWidth: 0,
    });
    if (t.width > max) t.scaleToWidth(max);
    objects.push(t);
  }
  function path(
    d: string,
    fill: string | null,
    stroke: string | null = null,
    width = 0,
    opacity = 1,
  ) {
    objects.push(
      new Path(d, {
        fill,
        stroke,
        opacity,
        strokeWidth: width,
        strokeLineCap: "round",
        strokeLineJoin: "round",
      }),
    );
  }
  // Keep one coordinate system across the gallery, preview and editable object.
  box(0, 0, 1000, 620, bg);
  let top = mini ? 44 : 64;
  const title = spec.title?.trim();
  if (title && !mini) {
    text(title, 52, 51, 36, 900, ink, "left", 720);
    top = 120;
  }
  const legend = !mini && spec.legend !== false;
  if (legend && series > 1 && !scatter) {
    for (let j = 0; j < series; j++) {
      const l = 62 + j * 302;
      dot(l, top - 10, 10, paint(j));
      text(
        spec.names?.[j + 1] || "Series " + (j + 1),
        l + 22,
        top - 10,
        23,
        248,
        muted,
        "left",
      );
    }
    top += 52;
  }
  if (k === "Radar" || k === "Rose") {
    if (n < 3 || n > 16) throw Error("Use 3 to 16 rows for this radial chart.");
    const topY = mini ? 22 : top,
      cy = (topY + 590) / 2,
      cx = 500,
      radius = mini ? 271 : (590 - topY) / 2 - 40;
    const max = Math.max(...data.flat()) || 1;
    const angle = (i: number) => (i * 2 * Math.PI) / n - Math.PI / 2;
    function point(i: number, r: number) {
      return [cx + r * Math.cos(angle(i)), cy + r * Math.sin(angle(i))];
    }
    function polygon(r: number) {
      return (
        names.map((_, i) => (i ? "L" : "M") + point(i, r).join(" ")).join("") +
        "Z"
      );
    }
    if (spec.grid !== false && k === "Radar") {
      for (let i = 1; i <= 4; i++)
        path(
          polygon((i * radius) / 4),
          null,
          mini ? "#aebbd6" : rule,
          mini ? 10 : 2,
        );
      names.forEach((_, i) =>
        path(
          "M" + cx + " " + cy + "L" + point(i, radius).join(" "),
          null,
          rule,
          mini ? 7 : 1.5,
        ),
      );
    }
    if (k === "Radar") {
      for (let j = 0; j < series; j++) {
        const pts = data.map((r, i) => point(i, (radius * r[j]) / max));
        const d =
          pts.map((p, i) => (i ? "L" : "M") + p.join(" ")).join("") + "Z";
        path(d, paint(j), null, 0, mini ? 0.38 : 0.21);
        path(d, null, paint(j), mini ? 19 : 4);
        pts.forEach(([x, y]) => dot(x, y, mini ? 17 : 5, paint(j)));
      }
    } else {
      data.forEach(([v], i) => {
        if (!v) return;
        const r = radius * Math.sqrt(v / max);
        path(
          "M" +
            cx +
            " " +
            cy +
            "L" +
            point(i - 0.48, r).join(" ") +
            "A" +
            r +
            " " +
            r +
            " 0 0 1 " +
            point(i + 0.48, r).join(" ") +
            "Z",
          paint(i),
        );
      });
    }
    if (!mini)
      names.forEach((name, i) => {
        const [x, y] = point(i, radius + 27);
        const label = [
          ...(spec.labels === false ? [] : [name]),
          ...(spec.values ? [data[i].map(format).join(" / ")] : []),
        ].join("  ");
        if (label)
          text(
            label,
            x,
            y,
            20,
            n > 9 ? 98 : 172,
            ink,
            Math.abs(x - cx) < 8 ? "center" : x < cx ? "right" : "left",
          );
      });
  } else if (k === "Funnel") {
    const max = Math.max(...data.map((r) => r[0])),
      step = (572 - top) / n,
      mid = mini ? 500 : 515;
    const width = (i: number) => (data[i][0] / max) * (mini ? 884 : 540);
    data.forEach(([v], i) => {
      const a = width(i) / 2,
        b = i === n - 1 ? a : width(i + 1) / 2;
      const y = top + i * step,
        base = y + step * 0.9;
      path(
        "M" +
          (mid - a) +
          " " +
          y +
          "H" +
          (mid + a) +
          "L" +
          (mid + b) +
          " " +
          base +
          "H" +
          (mid - b) +
          "Z",
        paint(i),
      );
      if (!mini && spec.labels !== false)
        text(
          names[i],
          218,
          y + step * 0.45,
          Math.min(24, step * 0.77),
          180,
          ink,
          "right",
        );
      if (!mini && spec.values)
        text(
          format(v),
          814,
          y + step * 0.45,
          Math.min(24, step * 0.77),
          140,
          ink,
          "left",
        );
    });
  } else if (circular(k)) {
    const half = k === "Half donut",
      ring = k !== "Pie",
      cx = mini || !legend ? 500 : 310,
      cy = half ? 528 : (top + 570) / 2;
    const r = half
      ? mini
        ? 404
        : legend
          ? 257
          : 365
      : mini
        ? 285
        : Math.min(242, (570 - top) / 2);
    let a = half ? Math.PI : -Math.PI / 2;
    const xyAt = (rad: number, t: number) =>
      [cx + Math.cos(t) * rad, cy + Math.sin(t) * rad].join(" ");
    if (k === "Waffle") {
      const cell = mini ? 56 : r / 5;
      let end = 0;
      data.forEach(([v], i) => {
        const start = Math.round(end);
        end += (v / total) * 100;
        for (let a = start; a < Math.round(end); a++) {
          box(
            cx + ((a % 10) - 5) * cell,
            cy + (4 - Math.floor(a / 10)) * cell,
            cell * 0.89,
            cell * 0.89,
            paint(i),
            cell * 0.15,
          );
        }
      });
    } else if (k === "Radial bars") {
      if (n > 14) throw Error("Use at most 14 rows for radial bars.");
      const max = Math.max(...data.map((r) => r[0])),
        step = (r * 0.84) / n;
      data.forEach(([v], i) => {
        const radius = r - step * (i + 0.5);
        const arc = (value: number, stroke: string) => {
          if (value === 0) return;
          const delta = (Math.PI * 1.76 * value) / max,
            start = -Math.PI / 2;
          path(
            "M" +
              xyAt(radius, start) +
              "A" +
              radius +
              " " +
              radius +
              " 0 " +
              (delta > Math.PI ? 1 : 0) +
              " 1 " +
              xyAt(radius, start + delta),
            null,
            stroke,
            step * 0.8,
          );
        };
        arc(max, rule);
        arc(v, paint(i));
      });
    } else {
      data.forEach(([v], i) => {
        if (!v) return;
        const da = (v / total) * (half ? Math.PI : Math.PI * 2),
          b = a + Math.min(da, Math.PI * 2 - 0.0001),
          large = da > Math.PI ? 1 : 0,
          ri = r * 0.54;
        const slice =
          "M" +
          xyAt(r, a) +
          "A" +
          r +
          " " +
          r +
          " 0 " +
          large +
          " 1 " +
          xyAt(r, b) +
          (ring
            ? "L" +
              xyAt(ri, b) +
              "A" +
              ri +
              " " +
              ri +
              " 0 " +
              large +
              " 0 " +
              xyAt(ri, a)
            : "L" + cx + " " + cy) +
          "Z";
        path(slice, paint(i));
        if (spec.values && !mini && da > 0.37) {
          const rad = r * (ring ? 0.78 : 0.68);
          text(
            format((100 * v) / total) + "%",
            cx + Math.cos((a + b) / 2) * rad,
            cy + Math.sin((a + b) / 2) * rad,
            22,
            72,
            onColour(paint(i)),
          );
        }
        a += da;
      });
      if (ring && !mini) {
        text(
          format(total),
          cx,
          cy - (half ? 52 : 9),
          52,
          r * 0.86,
          ink,
          "center",
          740,
        );
        text("Total", cx, cy + (half ? -9 : 35), 22, 115, muted);
      }
    }
    if (legend) {
      const cols = Math.ceil(n / 10),
        count = Math.ceil(n / cols),
        step = Math.min(58, (570 - top) / count),
        w = 385 / cols;
      names.forEach((s, i) => {
        const x = 580 + Math.floor(i / count) * w,
          y = (top + 570) / 2 + ((i % count) - (count - 1) / 2) * step;
        dot(x, y, 9, paint(i));
        text(s, x + 18, y, 24, w * 0.57, ink, "left");
        text(
          (k === "Waffle" || k === "Radial bars") && spec.values
            ? format(
                (data[i][0] /
                  (k === "Waffle"
                    ? total
                    : Math.max(...data.map((r) => r[0])))) *
                  100,
              ) + "%"
            : format(data[i][0]),
          x + w - 24,
          y,
          24,
          w * 0.28,
          muted,
          "right",
        );
      });
    }
  } else if (k === "Treemap") {
    function split(ids: number[], x: number, y: number, w: number, h: number) {
      if (ids.length === 1) {
        const i = ids[0],
          gap = mini ? 12 : 4;
        box(
          x + gap,
          y + gap,
          Math.max(0.1, w - 2 * gap),
          Math.max(0.1, h - 2 * gap),
          paint(i),
          mini ? 16 : 5,
        );
        if (!mini && Math.min(w, h) > 49) {
          text(
            names[i],
            x + w / 2,
            y + h / 2 - (spec.values ? 12 : 0),
            26,
            w - 24,
            onColour(paint(i)),
          );
          if (spec.values)
            text(
              format(data[i][0]),
              x + w / 2,
              y + h / 2 + 14,
              20,
              w - 24,
              onColour(paint(i)),
            );
        }
        return;
      }
      const sum = ids.reduce((s, i) => s + data[i][0], 0);
      let a = 0,
        j = 0;
      while (a < sum / 2 && j < ids.length - 1) a += data[ids[j++]][0];
      const share = a / sum;
      if (w > h) {
        split(ids.slice(0, j), x, y, w * share, h);
        split(ids.slice(j), x + w * share, y, w * (1 - share), h);
      } else {
        split(ids.slice(0, j), x, y, w, h * share);
        split(ids.slice(j), x, y + h * share, w, h * (1 - share));
      }
    }
    split(
      data
        .map((_, i) => i)
        .filter((i) => data[i][0] > 0)
        .sort((a, b) => data[b][0] - data[a][0]),
      40,
      top,
      920,
      580 - top,
    );
  } else {
    const row = k === "Row" || k.endsWith(" row"),
      labels = !mini && spec.labels !== false;
    const left = mini ? 50 : labels ? (row ? 165 : 115) : 55,
      right = mini ? 950 : 935,
      base = mini ? 576 : labels ? 547 : 570;
    const w = right - left,
      h = base - top,
      step = (row ? h : w) / n;
    const sums = [0];
    if (fall) for (const [v] of data) sums.push(sums.at(-1)! + v);
    const all = fall
      ? sums
      : stream
        ? data.flatMap((r) => {
            const limit = r.reduce((a, b) => a + b, 0) / 2;
            return [-limit, limit];
          })
        : stacked
          ? data.map((r) => r.reduce((a, b) => a + b, 0))
          : data.map((r) => (scatter ? r.slice(0, 1) : r)).flat();
    const low = Math.min(0, ...all),
      high = normalized ? 100 : Math.max(0, ...all);
    const rawStep = (high - low || 1) / 5,
      unit = 10 ** Math.floor(Math.log10(rawStep));
    const tick =
      ([1, 2, 2.5, 5, 10].find((v) => v * unit >= rawStep) || 10) * unit;
    const min = Math.floor(low / tick) * tick,
      max = Math.ceil((high || (!low ? 1 : 0)) / tick) * tick;
    const position = (v: number) =>
      row
        ? left + (w * (v - min)) / (max - min)
        : base - (h * (v - min)) / (max - min);
    const zero = position(0);
    const bar = [
      "Bar",
      "Colour bar",
      "Grouped",
      "Stacked",
      "Row",
      "Dot plot",
      "Lollipop",
      "Stacked row",
      "Grouped row",
      "100% stacked",
      "Waterfall",
      "Bar & line",
    ].includes(k);
    const x = (i: number) =>
      left + (bar ? (i + 0.5) * step : n > 1 ? (w * i) / (n - 1) : w / 2);
    if (!mini)
      for (let j = 0; j <= Math.round((max - min) / tick); j++) {
        const v = +(min + j * tick).toPrecision(10),
          y = position(v);
        if (spec.grid !== false || Math.abs(y - zero) < 0.001)
          box(
            row ? y : left,
            row ? top : y,
            row ? 1.6 : w,
            row ? h : 1.6,
            rule,
          );
        if (labels && !stream)
          text(
            format(Math.abs(v) < tick * 0.01 ? 0 : v) + (normalized ? "%" : ""),
            row ? y : left - 20,
            row ? base + 33 : y,
            22,
            85,
            muted,
            row ? "center" : "right",
          );
      }
    if (labels && !scatter)
      names.forEach((s, i) => {
        const stride = Math.ceil(n / (row ? 15 : 11));
        if (i % stride === 0)
          text(
            s,
            row ? left - 16 : x(i),
            row ? top + step * (i + 0.5) : base + 35,
            23,
            row ? 133 : Math.min(step * stride * 0.93, 120),
            ink,
            row ? "right" : "center",
          );
      });
    if (bar) {
      data.forEach((r, i) => {
        let sum = 0;
        const bw = step * (mini ? 0.77 : 0.72),
          slot = bw / (stacked || combo ? 1 : series);
        r.forEach((v, j) => {
          if (combo && j > 0) return;
          const start = fall ? sums[i] : stacked ? sum : 0,
            end = start + v;
          const a = position(start),
            b = position(end),
            u = Math.min(a, b),
            len = Math.abs(b - a),
            width = slot * (series > 1 && !stacked ? 0.9 : 1);
          const mid =
            (row ? top : left) +
            step * (i + 0.5) +
            (stacked || combo ? 0 : (j - (series - 1) / 2) * slot);
          if (fall && i > 0)
            box(
              mid - step + width / 2,
              a - (mini ? 5 : 1),
              step - width,
              mini ? 10 : 2,
              muted,
            );
          const c =
            fall && v < 0
              ? paint(2)
              : paint(k === "Colour bar" || k === "Dot plot" ? i : j);
          if (k === "Dot plot" || k === "Lollipop") {
            if (k === "Lollipop")
              box(mid - (mini ? 11 : 3), u, mini ? 22 : 6, len, c);
            dot(mid, b, Math.min(step * 0.29, mini ? 42 : 16), c);
          } else if (len) {
            const rad = stacked
              ? 0
              : Math.min(mini ? 20 : 10, width / 4, len / 2);
            if (row) box(u, mid - width / 2, len, width, c, rad);
            else box(mid - width / 2, u, width, len, c, rad);
          }
          if (spec.values && !mini && (!stacked || (len > 28 && width > 30))) {
            text(
              format(v) + (normalized ? "%" : ""),
              row ? (stacked ? (a + b) / 2 : b + Math.sign(v) * 22) : mid,
              row ? mid : stacked ? (a + b) / 2 : b + (v < 0 ? 16 : -16),
              19,
              row ? 43 : width,
              stacked ? onColour(c) : ink,
            );
          }
          sum += v;
        });
      });
      if (combo)
        for (let j = 1; j < series; j++) {
          const line = data.map((r, i) => [x(i), position(r[j])]);
          if (n > 1)
            path(
              line.map(([a, b], i) => (i ? "L" : "M") + a + " " + b).join(""),
              null,
              paint(j),
              mini ? 28 : 6,
            );
          line.forEach(([x, y], i) => {
            dot(x, y, mini ? 36 : 10, paint(j));
            if (!mini && spec.values)
              text(format(data[i][j]), x, y - 22, 18, step * 0.8);
          });
        }
    } else if (scatter) {
      const start = Math.min(0, ...names.map(Number)),
        end = Math.max(0, ...names.map(Number)) || 1;
      const radius = k === "Bubble" ? (mini ? 63 : 30) : mini ? 37 : 11;
      const size = Math.max(...data.map((r) => r[1] || 0), 1);
      for (let i = 0; i <= 4 && labels; i++)
        text(
          format(start + (i * (end - start)) / 4),
          left + radius + (i * (w - 2 * radius)) / 4,
          base + 32,
          22,
          148,
          muted,
        );
      data.forEach(([y, z], i) => {
        const cx =
          left +
          radius +
          ((+names[i] - start) / (end - start)) * (w - 2 * radius);
        const r = k === "Bubble" ? radius * Math.sqrt(z / size) : radius;
        dot(cx, position(y), r, paint(k === "Bubble" ? i % 3 : 0), 0.9);
        if (!mini && spec.values)
          text(format(y), cx, position(y) - r - 13, 18, 90);
      });
    } else {
      const range = k === "Range area",
        area = k.toLowerCase().includes("area") || stream;
      if (range && n > 1) {
        const edge = (fn: (...values: number[]) => number) =>
          data.map((r, i) => [x(i), position(fn(...r))].join(" "));
        path(
          "M" +
            edge(Math.max).join("L") +
            "L" +
            edge(Math.min).reverse().join("L") +
            "Z",
          paint(0),
          null,
          0,
          0.32,
        );
      }
      for (let j = 0; j < series; j++) {
        const before = (r: number[]) =>
          stacked
            ? r.slice(0, j).reduce((a, b) => a + b, 0) -
              (stream ? r.reduce((a, b) => a + b, 0) / 2 : 0)
            : 0;
        const pts = data.map((r, i) => [x(i), position(before(r) + r[j])]);
        const stepLine = w / Math.max(1, n - 1);
        const d = pts
          .map(([a, b], i) =>
            !i
              ? "M" + a + " " + b
              : k.startsWith("Smooth")
                ? "C" +
                  (a - stepLine / 2) +
                  " " +
                  pts[i - 1][1] +
                  " " +
                  (a - stepLine / 2) +
                  " " +
                  b +
                  " " +
                  a +
                  " " +
                  b
                : k === "Step"
                  ? "H" + a + "V" + b
                  : "L" + a + " " + b,
          )
          .join("");
        if (area && !range && n > 1)
          path(
            d +
              data
                .map((r, i) => "L" + x(i) + " " + position(before(r)))
                .reverse()
                .join("") +
              "Z",
            paint(j),
            null,
            0,
            stacked ? 0.95 : 0.47,
          );
        if (n > 1) path(d, null, paint(j), mini ? 27 : area ? 4 : 7);
        pts.forEach(([a, b], i) => {
          if (!area || n === 1) dot(a, b, mini ? 28 : 8, paint(j));
          if (spec.values && !mini) {
            const floor = position(before(data[i]));
            if (!stacked || Math.abs(floor - b) > 28)
              text(
                format(data[i][j]),
                a,
                stacked ? (b + floor) / 2 : b - 23,
                19,
                Math.min(100, step * 0.88),
                stacked ? onColour(paint(j)) : ink,
              );
          }
        });
      }
    }
  }
  const result = new Group(objects);
  result.set({ chart: spec, name: k + " chart" });
  return result;
}
const cards = new Map<string, string>();
export function chartCard(kind: string) {
  if (!cards.has(kind)) {
    const sc = new StaticCanvas(undefined, {
      width: 240,
      height: 150,
      enableRetinaScaling: false,
      renderOnAddRemove: false,
    });
    const g = chart(sample(kind), true);
    sc.setZoom(0.24);
    sc.add(g);
    cards.set(kind, sc.toDataURL({ format: "png", multiplier: 1 }));
    void sc.dispose();
  }
  return cards.get(kind)!;
}

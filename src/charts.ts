import {
  Circle,
  Group,
  FabricObject,
  FabricText,
  Path,
  Rect,
  StaticCanvas,
} from "fabric";

export const categories: Record<string, string[]> = {
  "Bar charts": ["Bar", "Row", "Colour bar", "Grouped", "Stacked", "Lollipop"],
  "Line charts": ["Line", "Multi-line", "Step"],
  "Pie and donut charts": ["Pie", "Donut", "Half donut"],
  "Area charts": ["Area", "Stacked area", "Multi-area"],
  "Scatter and dot charts": ["Scatter", "Bubble", "Dot plot"],
  "Hierarchy charts": ["Treemap"],
};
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
  ["Grouped", "Stacked", "Multi-line", "Multi-area", "Stacked area"].includes(
    k,
  );
export const circular = (k: string) => /Pie|donut/i.test(k);
export const xy = (k: string) => k === "Scatter" || k === "Bubble";
export function sample(kind: string): Chart {
  const items = xy(kind)
    ? [
        [5, 16, 8],
        [8, 40, 20],
        [12, 25, 4],
        [17, 53, 12],
        [24, 46, 27],
        [30, 76, 15],
        [37, 62, 6],
        [40, 85, 22],
      ]
    : circular(kind) || kind === "Treemap"
      ? [
          ["Sales", 54],
          ["Finance", 26],
          ["Marketing", 15],
          ["HR", 9],
        ]
      : ["Jan", "Feb", "Mar", "Apr", "May", "Jun"].map((n, i) => [
          n,
          [24, 46, 39, 62, 70, 91][i],
          [14, 24, 30, 26, 54, 61][i],
          [9, 14, 11, 18, 30, 47][i],
        ]);
  return {
    kind,
    data: items
      .map((r) =>
        r.slice(0, kind === "Bubble" || multi(kind) ? 4 : 2).join("\t"),
      )
      .join("\n"),
    color: palettes[0][0],
    names: xy(kind) ? ["X", "Y", "Size"] : ["Label", "North", "West", "East"],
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
  const stacked = k.startsWith("Stacked"),
    parts = circular(k) || k === "Treemap",
    scatter = xy(k);
  const total = data.reduce((s, r) => s + r[0], 0);
  if (
    (parts || stacked) &&
    (data.flat().some((v) => v < 0) || (!total && parts))
  )
    throw Error("Use positive values for this chart.");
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
    mini || spec.background === "Transparent"
      ? "transparent"
      : dark
        ? "#171c2c"
        : "#ffffff";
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
  if (circular(k)) {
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
          "#141b29",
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
        text(format(data[i][0]), x + w - 24, y, 24, w * 0.28, muted, "right");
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
            "#151725",
          );
          if (spec.values)
            text(
              format(data[i][0]),
              x + w / 2,
              y + h / 2 + 14,
              20,
              w - 24,
              "#151725",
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
    const row = k === "Row",
      labels = !mini && spec.labels !== false;
    const left = mini ? 50 : labels ? (row ? 165 : 115) : 55,
      right = mini ? 950 : 935,
      base = mini ? 576 : labels ? 547 : 570;
    const w = right - left,
      h = base - top,
      step = (row ? h : w) / n;
    const all = stacked
      ? data.map((r) => r.reduce((a, b) => a + b, 0))
      : data.map((r) => (scatter ? r.slice(0, 1) : r)).flat();
    const low = Math.min(0, ...all),
      high = Math.max(0, ...all);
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
        if (labels)
          text(
            format(Math.abs(v) < tick * 0.01 ? 0 : v),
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
          slot = bw / (stacked ? 1 : series);
        r.forEach((v, j) => {
          const start = stacked ? sum : 0,
            end = start + v;
          const a = position(start),
            b = position(end),
            u = Math.min(a, b),
            len = Math.abs(b - a),
            width = slot * (series > 1 && !stacked ? 0.9 : 1);
          const mid =
            (row ? top : left) +
            step * (i + 0.5) +
            (stacked ? 0 : (j - (series - 1) / 2) * slot);
          const c = paint(k === "Colour bar" || k === "Dot plot" ? i : j);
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
          if (spec.values && !mini && (!stacked || len > 28)) {
            text(
              format(v),
              row ? b + Math.sign(v) * 22 : mid,
              row ? mid : stacked ? (a + b) / 2 : b + (v < 0 ? 16 : -16),
              19,
              row ? 43 : width,
              ink,
            );
          }
          sum += v;
        });
      });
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
      const area = k.toLowerCase().includes("area");
      for (let j = 0; j < series; j++) {
        const before = (r: number[]) =>
          stacked ? r.slice(0, j).reduce((a, b) => a + b, 0) : 0;
        const pts = data.map((r, i) => [x(i), position(before(r) + r[j])]);
        const d = pts
          .map(([a, b], i) =>
            !i
              ? "M" + a + " " + b
              : k === "Step"
                ? "H" + a + "V" + b
                : "L" + a + " " + b,
          )
          .join("");
        if (area && n > 1)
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
          if (spec.values && !mini)
            text(format(data[i][j]), a, b - 23, 19, Math.min(100, step * 0.88));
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

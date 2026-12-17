// All curves use a 100 × 100 view box. The same path is used for previews,
// vector export, image masks and individual editable objects on the canvas.
export const motifGroups: Record<string, string[]> = {};
export const motifs: Record<string, string> = {};
function add(group: string, key: string, d: string) {
  (motifGroups[group] ??= []).push(key);
  motifs[key] = d;
}
const tau = Math.PI * 2;
const contour = (points: number, point: (t: number) => number[]) =>
  Array.from(
    { length: points },
    (_, i) =>
      (i ? "L" : "M") +
      point(i / points)
        .map((n) => +n.toFixed(2))
        .join(" "),
  ).join("") + "Z";
const polar = (radius: (a: number) => number, count = 180) =>
  contour(count, (t) => {
    const a = t * tau - Math.PI / 2,
      r = radius(a);
    return [50 + r * Math.cos(a), 50 + r * Math.sin(a)];
  });
for (let i = 0; i < 12; i++) {
  const n = i + 3;
  add(
    "Flowers & seals",
    "Bloom " + n,
    polar((a) => 36 + 13 * Math.cos((a + Math.PI / 2) * n)),
  );
  add(
    "Flowers & seals",
    "Seal " + n * 2,
    polar((a) => 46 + 3.4 * Math.sin(a * n * 2), 240),
  );
  add(
    "Organic forms",
    "Pebble " + (i + 1),
    polar(
      (a) =>
        37 +
        5 * Math.sin(2 * a + i) +
        5 * Math.cos((3 + (i % 3)) * a - i * 0.7) +
        2.5 * Math.sin(7 * a + i),
    ),
  );
  add(
    "Organic forms",
    "Clover " + n,
    polar(
      (a) =>
        11 + 38 * Math.sqrt(Math.abs(Math.cos(((a + Math.PI / 2) * n) / 2))),
      n * 32,
    ),
  );
  add(
    "Rays & fans",
    "Sunray " + n * 2,
    contour(8 * n, (t) => {
      const index = Math.round(t * n * 8),
        r = [14, 49, 49, 14][index % 4],
        a =
          ((Math.floor(index / 4) + [0, 0, 0.52, 0.52][index % 4]) * tau) /
          (n * 2);
      return [50 + r * Math.cos(a), 50 + r * Math.sin(a)];
    }),
  );
  const arc = (a: number, r: number) => [
    50 + r * Math.cos(a),
    50 + r * Math.sin(a),
  ];
  add(
    "Rays & fans",
    "Arc " + n * 24 + " degrees",
    contour(160, (t) =>
      arc(((Math.min(t, 1 - t) * 2 * n) / 15 - 0.25) * tau, t < 0.5 ? 49 : 34),
    ),
  );
  const m = n - 1;
  add(
    "Waves & ribbons",
    "Wave " + m,
    contour(200, (t) => {
      const f = Math.min(t, 1 - t) * 2;
      return [
        100 * f,
        50 + 20 * Math.sin(f * Math.PI * m) + (t < 0.5 ? -8 : 8),
      ];
    }),
  );
  add(
    "Waves & ribbons",
    "Ribbon " + m,
    contour(200, (t) => {
      const f = Math.min(t, 1 - t) * 2;
      return [
        100 * f,
        48 +
          24 * Math.sin(f * Math.PI * m * 0.5) +
          (t < 0.5 ? -12 : 12) * Math.sin(f * Math.PI),
      ];
    }),
  );
  let dots = "",
    tiles = "",
    lines = "";
  const cell = 100 / n;
  for (let j = 0; j < n; j++) {
    lines += "M0 " + j * cell + "h100v" + cell * 0.53 + "H0Z";
    for (let k = 0; k < n; k++) {
      if ((j + k) % 2 === 0)
        tiles +=
          "M" +
          k * cell +
          " " +
          j * cell +
          "h" +
          cell +
          "v" +
          cell +
          "h-" +
          cell +
          "Z";
      const r = cell * 0.42 * (1 - (k / n) * 0.75);
      dots +=
        "M" +
        ((j + 0.5) * cell - r) +
        " " +
        (k + 0.5) * cell +
        "a" +
        r +
        " " +
        r +
        " 0 1 0 " +
        2 * r +
        " 0a" +
        r +
        " " +
        r +
        " 0 1 0 " +
        -2 * r +
        " 0Z";
    }
  }
  add("Halftones & tiles", "Halftone dots " + n, dots);
  add("Halftones & tiles", "Checkerboard " + n, tiles);
  add("Stripes & grids", "Stripes " + n, lines);
  add(
    "Stripes & grids",
    "Grid " + n,
    lines +
      Array.from(
        { length: n },
        (_, j) =>
          "M" + j * cell + " 0h" + cell * 0.53 + "v100h-" + cell * 0.53 + "Z",
      ).join(""),
  );
}
const symbols = {
  Document: "M5 10H95V81Q75 67 50 82T5 82Z",
  Decision: "M0 50L50 9L100 50L50 91Z",
  Database:
    "M6 20C6 -4 94 -4 94 20C94 43 6 43 6 20ZM6 28C6 50 94 50 94 28V80C94 104 6 104 6 80Z",
  Preparation: "M0 50L18 15H82L100 50L82 85H18Z",
  Delay: "M5 15H60A35 35 0 0 1 60 85H5Z",
  Input: "M5 27L95 5V95H5Z",
  Merge: "M4 15H96L50 90Z",
  Display: "M0 50L17 15H68C104 15 104 85 68 85H17Z",
  Process: "M3 18H13V82H3ZM17 18H83V82H17ZM87 18H97V82H87Z",
  Loop: "M5 45A45 45 0 1 1 18 82L31 69A27 27 0 1 0 23 45H37L14 69L0 45Z",
  Storage: "M16 12H96C77 24 77 76 96 88H16C-4 76 -4 24 16 12Z",
  Terminator: "M29 24H71A26 26 0 1 1 71 76H29A26 26 0 1 1 29 24Z",
};
for (const [name, path] of Object.entries(symbols))
  add("Flowchart", name, path);

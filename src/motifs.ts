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

// Geometry is shared by the element grid, image masks and exported paths.
const collections: Record<string, Record<string, string>> = {
  Geometry: {
    "Right triangle": "M5 4V96H97Z",
    Corner: "M5 5H95V30H30V95H5Z",
    "Cut corners": "M0 25 25 0H100V75L75 100H0Z",
    "Quarter circle": "M0 0A100 100 0 0 1 100 100H0Z",
    "Half pill": "M0 15H65A35 35 0 0 1 65 85H0Z",
    Leaf: "M3 97Q-8 0 97 3Q108 100 3 97Z",
    Shield: "M50 1Q72 14 96 14V49Q96 78 50 100Q4 78 4 49V14Q28 14 50 1Z",
    Kite: "M50 0L92 35L50 100L8 35Z",
    "Pie slice": "M50 50V1A49 49 0 0 1 99 50Z",
    "Three quarters": "M50 50H99A49 49 0 1 1 50 1Z",
    "Diamond cut": "M1 33L23 9H77L99 33L50 92Z",
    "Concave square": "M0 0Q50 25 100 0Q75 50 100 100Q50 75 0 100Q25 50 0 0Z",
    Infinity:
      "M50 37C-7 -33 -17 132 50 63C117 132 107 -33 50 37ZM39 50C1 95 1 5 39 50ZM61 50C99 5 99 95 61 50Z",
    Ring: "M50 1A49 49 0 1 1 50 99A49 49 0 1 1 50 1ZM50 17A33 33 0 1 0 50 83A33 33 0 1 0 50 17Z",
    Hourglass: "M5 4H95L58 50L95 96H5L42 50Z",
    "Bow tie": "M2 9L50 40L98 9V91L50 60L2 91Z",
  },
  Connectors: {
    "Left arrow": "M100 34H45V9L0 50 45 91V66H100Z",
    "Down arrow": "M33 0V55H5L50 100 95 55H67V0Z",
    "Diagonal arrow": "M28 7H93V72L73 52L26 99L1 74L48 27Z",
    "Split arrow": "M43 100V42H24V62L0 35L24 8V28H76V8L100 35L76 62V42H57V100Z",
    "Elbow arrow": "M4 12H20V61H70V42L99 69L70 96V77H4Z",
    "Return arrow":
      "M0 29L29 3V21H65A32 32 0 0 1 65 85H25V69H65A16 16 0 0 0 65 37H29V55Z",
    "Curved arrow": "M2 93Q4 17 66 18V0L99 28L66 56V38Q21 35 2 93Z",
    "Double block arrow": "M0 50L28 20V36H72V20L100 50 72 80V64H28V80Z",
    "Connector dots":
      "M0 50A10 10 0 0 1 20 48H80A10 10 0 1 1 80 52H20A10 10 0 0 1 0 50Z",
    "Dimension line": "M0 30H5V48H95V30H100V70H95V52H5V70H0Z",
    "Long dash": "M0 47H42V53H0ZM58 47H100V53H58Z",
    Zigzag:
      "M0 65L17 31L34 59L50 31L66 59L83 31L100 65L94 69L83 46L66 74L50 46L34 74L17 46L6 69Z",
  },
  "Labels & callouts": {
    "Rounded speech":
      "M18 8H82Q99 8 99 25V60Q99 77 82 77H54L32 95V77H18Q1 77 1 60V25Q1 8 18 8Z",
    "Speech right": "M0 10H100V76H85L90 98L60 76H0Z",
    Caption: "M0 13H100V73H63L50 91L37 73H0Z",
    Pin: "M50 100Q14 61 14 38A36 36 0 1 1 86 38Q86 61 50 100ZM50 22A16 16 0 1 0 50 54A16 16 0 1 0 50 22Z",
    Ticket: "M0 20H100V39A11 11 0 0 0 100 61V80H0V61A11 11 0 0 0 0 39Z",
    "Ribbon label": "M0 22H100L82 50L100 78H0L18 50Z",
    "Price tag": "M1 50L30 17H99V83H30ZM16 50A6 6 0 1 0 28 50A6 6 0 1 0 16 50Z",
    Pennant: "M10 0L95 50L10 100Z",
    "Notched label":
      "M15 14H85Q85 29 100 29V71Q85 71 85 86H15Q15 71 0 71V29Q15 29 15 14Z",
    "Bookmark pointed": "M15 1H85V68L50 99L15 68Z",
    Crown: "M0 18L26 48L50 8L74 48L100 18L86 86H14Z",
    Rosette:
      "M27 57L12 98L34 89L47 99L55 66L65 99L78 89L93 98L76 57A39 39 0 1 0 27 57Z",
  },
  "Maths & notation": {
    Equals: "M8 29H92V43H8ZM8 57H92V71H8Z",
    "Not equal":
      "M6 27H54L72 4L84 13L73 27H94V42H62L50 58H94V73H39L23 96L11 87L20 73H6V58H31L43 42H6Z",
    Division:
      "M4 43H96V57H4ZM39 20A11 11 0 1 1 61 20A11 11 0 1 1 39 20ZM39 80A11 11 0 1 1 61 80A11 11 0 1 1 39 80Z",
    "Plus minus": "M42 4H58V30H86V45H58V71H42V45H14V30H42ZM14 80H86V95H14Z",
    "Square root": "M0 54H23L36 80L53 5H100V14H61L42 98H30L17 63H0Z",
    Sum: "M12 4H88V26H78V16H35L66 50L35 84H78V74H88V96H12V84L46 50L12 16Z",
    Integral: "M74 3Q43 -6 43 25V75Q43 94 25 85V97Q57 106 57 75V25Q57 6 74 15Z",
    Pi: "M7 17H93V31H77V74Q77 82 91 78V90Q62 98 62 74V31H39L32 91H17L24 31H7Z",
  },
};
for (const [group, entries] of Object.entries(collections))
  for (const [key, d] of Object.entries(entries)) add(group, key, d);
for (const count of [4, 6, 8, 10]) {
  add(
    "Connectors",
    "Dotted line " + count,
    Array.from({ length: count }, (_, i) => {
      const r = 30 / count,
        x = ((i + 0.5) * 100) / count;
      return (
        "M" +
        (x - r) +
        " 50a" +
        r +
        " " +
        r +
        " 0 1 1 " +
        2 * r +
        " 0a" +
        r +
        " " +
        r +
        " 0 1 1 " +
        -2 * r +
        " 0Z"
      );
    }).join(""),
  );
}
for (const n of [3, 4, 5, 6, 8, 10, 12, 16]) {
  add(
    "Badges & ornaments",
    "Petals " + n,
    polar((a) => 40 + 9 * Math.cos(n * (a + Math.PI / 2)), 256),
  );
  add(
    "Badges & ornaments",
    "Pinwheel " + n,
    polar((a) => 28 + 21 * (((a / tau) * n + 100) % 1), n * 24),
  );
  add(
    "Badges & ornaments",
    "Scallop " + n,
    polar((a) => 34 + 15 * Math.abs(Math.sin((n * a) / 2)), n * 28),
  );
}

import { FabricObject, Rect, Path, IText, Circle } from "fabric";

import { collection, buildCollection } from "./collection";

export const layouts = [
  ["Product launch", "Flowchart", "Launch process", 1600, 900],
  ["Fieldwork", "Presentation", "Research report", 1920, 1080],
  ["Project timeline", "Planner", "Project schedule", 1600, 900],
  ["Studio CV", "Print", "Designer résumé", 2480, 3508],
  ["Daybreak", "Social", "Morning run club", 1080, 1080],
  ["Team structure", "Flowchart", "Organisation chart", 1600, 900],
  ["Weekly planner", "Planner", "Week at a glance", 1754, 1240],
  ["Decision tree", "Flowchart", "Yes or no", 1600, 900],
  ["Market day", "Print", "Food poster", 2480, 3508],
  ["Quarterly report", "Presentation", "Growth metrics", 1920, 1080],
  ["Night shift", "Social", "Live music story", 1080, 1920],
  ["Creative cycle", "Flowchart", "Creative process", 1600, 900],
  ["Design review", "Flowchart", "Swimlane process map", 1600, 900],
  ["Research map", "Flowchart", "Brainstorm mind map", 1600, 900],
  [
    "The reading room",
    "Social",
    "Book club invitation Instagram post",
    1080,
    1350,
  ],
  ["Run of show", "Planner", "Workshop agenda", 1600, 900],
  ["Orbit launch", "Social", "X post announcement", 1600, 900],
  ["Reading list", "Print", "A5 checklist", 1748, 2480],
  ["Winter talks", "Print", "A3 event poster", 3508, 4961],
] as const;
export type Layout = (typeof layouts)[number] | (typeof collection)[number];

// Lay out objects in a 1600-unit design space, then scale to print or social dimensions.
function layoutTools(w: number) {
  const k = w / 1600,
    ink = "#000000",
    slate = "#506167",
    mint = "#c3edcd",
    lilac = "#d4c8ff",
    peach = "#ffbc8d",
    sky = "#a8ddff";
  const list: FabricObject[] = [];
  function add(o: FabricObject, n: string) {
    o.set({
      name: n,
      perPixelTargetFind: o instanceof Path || o instanceof Circle,
      strokeWidth: 0,
      left: o.left * k,
      top: o.top * k,
      scaleX: o.scaleX * k,
      scaleY: o.scaleY * k,
    });
    list.push(o);
    return o;
  }
  function rect(
    x: number,
    y: number,
    w: number,
    h: number,
    fill: string,
    r = 0,
    n = "Block",
  ) {
    return add(
      new Rect({
        left: x + w / 2,
        top: y + h / 2,
        width: w,
        height: h,
        rx: r,
        ry: r,
        fill,
      }),
      n,
    );
  }
  function text(
    s: string,
    x: number,
    y: number,
    size: number,
    max: number,
    color = ink,
    bold = 500,
    font = "Inter",
    center = false,
  ) {
    const o = new IText(s, {
      fontSize: size,
      fontFamily: font,
      fontWeight: bold,
      fill: color,
      lineHeight: 1.1,
      charSpacing: -18,
      textAlign: center ? "center" : "left",
      strokeWidth: 0,
    });
    const ratio = Math.min(1, max / o.width);
    o.scale(ratio);
    o.set({
      left: x + (center ? 0 : o.getScaledWidth() / 2),
      top: y + o.getScaledHeight() / 2,
    });
    return add(o, s.split("\n")[0]);
  }
  function dot(x: number, y: number, r: number, color: string) {
    return add(
      new Circle({ left: x, top: y, radius: r, fill: color }),
      "Circle",
    );
  }
  function path(d: string, color: string, n = "Shape") {
    const o = new Path(d, { fill: color, strokeWidth: 0 });
    o.set({ left: o.pathOffset.x, top: o.pathOffset.y });
    return add(o, n);
  }
  function arrow(x: number, y: number, len: number, down = false) {
    const d = down
      ? "M" + x + " " + y + "h5v" + (len - 15) + "h11l-13 16-13-16h10Z"
      : "M" + x + " " + y + "v5h" + (len - 15) + "v11l16-13-16-13v10Z";
    path(d, ink, "Arrow");
  }
  function header(title: string, tag: string) {
    text(tag, 78, 56, 25, 1420, slate, 650);
    text(title, 76, 96, 86, 1430, ink, 740);
    rect(80, 233, 1440, 3, ink);
  }
  function node(
    x: number,
    y: number,
    w: number,
    label: string,
    color: string,
    h = 106,
  ) {
    rect(x, y, w, h, color, 19, "Step");
    text(label, x + w / 2, y + h / 2 - 20, 36, w - 32, ink, 680, "Inter", true);
  }
  return {
    k,
    list,
    ink,
    slate,
    mint,
    lilac,
    peach,
    sky,
    add,
    rect,
    text,
    dot,
    path,
    arrow,
    header,
    node,
  };
}
export type LayoutTools = ReturnType<typeof layoutTools>;
export function buildLayout(t: Layout) {
  const name = t[0];
  const kit = layoutTools(t[3]);
  const {
    k,
    list,
    ink,
    slate,
    mint,
    lilac,
    peach,
    sky,
    add,
    rect,
    text,
    dot,
    path,
    arrow,
    header,
    node,
  } = kit;
  const colors = [sky, lilac, peach, mint];
  switch (name) {
    case "Design review":
      header("Design review", "WORKFLOW    /    03");
      ["Design", "Editorial", "Production"].forEach((v, i) => {
        const y = 296 + i * 169;
        rect(80, y, 1440, 145, "#fff", 9, "Lane");
        rect(80, y, 276, 145, colors[i], 9, "Owner");
        text(v, 109, y + 46, 40, 237, ink, 650);
      });
      node(408, 316, 272, "Prototype", "#d5e8ff");
      arrow(693, 366, 92);
      node(798, 316, 287, "Review", "#d5e8ff");
      arrow(940, 431, 48, true);
      node(798, 488, 287, "Edit copy", "#e9e0ff");
      arrow(1096, 537, 90);
      node(1200, 488, 272, "Sign off", "#e9e0ff");
      arrow(1336, 602, 48, true);
      node(1200, 658, 272, "Publish", "#ffdbc7");
      break;
    case "Research map":
      text("RESEARCH MAP    /    01", 64, 43, 23, 660, slate, 600);
      ["Interviews", "References", "Field notes", "Next steps"].forEach(
        (label, i) => {
          const x = i % 2 ? 1140 : 80,
            y = i > 1 ? 615 : 130;
          const start = i % 2 ? 990 : 610,
            stop = i % 2 ? 1140 : 460,
            mid = (start + stop) / 2;
          const sign = i > 1 ? 1 : -1;
          const branch = new Path(
            "M" +
              start +
              " 446C" +
              mid +
              " 446 " +
              mid +
              " " +
              (y + 78) +
              " " +
              stop +
              " " +
              (y + 78),
            { fill: null, stroke: ink, strokeWidth: 4 },
          );
          branch.set({
            left: branch.pathOffset.x * k,
            top: branch.pathOffset.y * k,
            scaleX: k,
            scaleY: k,
            name: "Branch",
            perPixelTargetFind: true,
          });
          list.push(branch);
          node(x, y, 380, label, colors[i], 156);
          text(
            [
              "Who uses this space?",
              "What came before?",
              "What did we see?",
              "What do we test?",
            ][i],
            x + 190,
            y + (sign === 1 ? 174 : -48),
            27,
            396,
            slate,
            530,
            "Inter",
            true,
          );
        },
      );
      rect(583, 332, 434, 224, ink, 112, "Topic");
      text(
        "Public space",
        800,
        403,
        67,
        350,
        "#fff",
        400,
        "Instrument Serif",
        true,
      );
      break;
    case "The reading room":
      text(
        "COMMUNITY BOOK CLUB",
        800,
        111,
        50,
        1370,
        "#7e2615",
        710,
        "Inter",
        true,
      );
      text(
        "The Reading\nRoom",
        800,
        229,
        292,
        1450,
        "#7e2615",
        400,
        "Instrument Serif",
        true,
      );
      ["#163f3a", "#f65732", "#ffa5af"].forEach((col, i) => {
        const x = 163 + i * 62,
          y = 1055 + i * 153;
        rect(x, y, 1186, 152, col, 77, "Book spine");
        rect(x + 124, y + 18, 11, 116, "#ffeacc");
        text(
          ["ESSAYS", "FICTION", "POETRY"][i],
          x + 191,
          y + 47,
          46,
          840,
          i === 2 ? "#7e2615" : "#ffeacc",
          640,
        );
      });
      text(
        "Thursday, 14 May    /    7 pm",
        800,
        1693,
        63,
        1400,
        "#7e2615",
        650,
        "Inter",
        true,
      );
      text(
        "The Old Library    ·    Free entry",
        800,
        1803,
        48,
        1400,
        "#7e2615",
        540,
        "Inter",
        true,
      );
      break;
    case "Run of show":
      text(
        "Workshop agenda",
        72,
        42,
        136,
        1420,
        "#0f3332",
        400,
        "Instrument Serif",
      );
      [
        "Introductions",
        "Sketch ideas",
        "Compare approaches",
        "Choose a direction",
        "Assign owners",
      ].forEach((title, i) => {
        const y = 262 + i * 116;
        rect(72, y, 1452, 2, "#638182");
        text(
          ["09:00", "09:15", "09:45", "10:10", "10:30"][i],
          79,
          y + 31,
          44,
          257,
          "#007556",
          580,
        );
        text(title, 430, y + 30, 46, 861, ink, 540);
        text(
          ["15 min", "30 min", "25 min", "20 min", "10 min"][i],
          1350,
          y + 34,
          36,
          192,
          "#0f3332",
          500,
        );
      });
      break;
    case "Orbit launch":
      for (let i = 0; i < 7; i++)
        dot(
          1309,
          451,
          584 - i * 84,
          [
            "#2e4192",
            "#4d64da",
            "#768bff",
            "#a2bdff",
            "#c4f2ff",
            "#f4faff",
            "#fc6b43",
          ][i],
        );
      text("ORBIT    /    02", 73, 69, 34, 573, "#233788", 740);
      text("See you\nin orbit.", 65, 200, 161, 628, "#111a44", 650);
      text("Live on Friday at noon", 74, 754, 47, 682, "#233788", 510);
      break;
    case "Reading list":
      text(
        "Reading list",
        86,
        77,
        218,
        1397,
        "#29262d",
        400,
        "Instrument Serif",
      );
      text("TITLE AND AUTHOR", 205, 464, 36, 872, slate, 630);
      text("FINISHED", 1249, 464, 33, 303, slate, 630);
      for (let i = 0; i < 10; i++) {
        const y = 573 + i * 155;
        rect(91, y + 99, 1410, 2, "#9babb8");
        rect(98, y + 11, 54, 54, ink, 10, "Checkbox");
        rect(103, y + 16, 44, 44, "#ffffff", 6);
        if (i === 0)
          text("Frankenstein    /    Mary Shelley", 206, y + 3, 48, 952);
      }
      break;
    case "Winter talks":
      text(
        "Winter\nTalks",
        78,
        36,
        384,
        1398,
        "#173f83",
        400,
        "Instrument Serif",
      );
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 12;
        add(
          new Rect({
            left: 1065,
            top: 1320,
            width: 1060,
            height: 44,
            rx: 17,
            ry: 17,
            angle: (a * 180) / Math.PI,
            fill: "#3281de",
          }),
          "Snow ray",
        );
      }
      dot(1065, 1320, 147, "#fd6c36");
      text(
        "ART    /    SCIENCE    /    CULTURE",
        76,
        1912,
        54,
        1427,
        "#163769",
        650,
      );
      text(
        "December 4–6    ·    Civic Hall",
        78,
        2048,
        76,
        1454,
        "#173f83",
        580,
      );
      break;
    case "Product launch":
      header("Product launch", "PROCESS FLOW    /    01");
      ["Research", "Design", "Test", "Launch"].forEach((v, i) => {
        const x = 78 + i * 370;
        rect(x, 320, 324, 384, colors[i], 24, "Phase");
        dot(x + 61, 383, 32, ink);
        text(String(i + 1), x + 61, 365, 30, 48, "#ffffff", 650, "Inter", true);
        text(v, x + 29, 455, 52, 275, ink, 730);
        text(
          [
            "Define a problem.\nMeet the users.",
            "Sketch ideas.\nBuild a prototype.",
            "Gather feedback.\nRefine the details.",
            "Release the work.\nTrack the results.",
          ][i],
          x + 30,
          550,
          29,
          276,
        );
        if (i < 3) arrow(x + 328, 510, 38);
      });
      text("PRODUCT TEAM", 80, 810, 23, 520, slate, 680);
      text("Discovery to delivery", 1220, 810, 24, 300);
      break;
    case "Fieldwork":
      for (let i = 0; i < 16; i++) {
        const x = 1170 + i * 11,
          y = 452 - i * 4;
        add(
          new Rect({
            left: x,
            top: y,
            width: 545 - i * 16,
            height: 760 - i * 19,
            angle: -42 + i * 4,
            rx: 260,
            ry: 260,
            fill: i % 2 ? "#ffffff" : "#00815f",
          }),
          "Contour",
        );
      }
      text("STUDIO    /    08", 77, 72, 29, 750, "#00815f", 600);
      text("Fieldwork", 62, 294, 218, 793, "#132e28", 400, "Instrument Serif");
      text("A guide to urban biodiversity", 80, 593, 42, 799, "#132e28");
      text("RESEARCH REPORT", 80, 805, 25, 800, "#00815f", 650);
      break;
    case "Project timeline":
      header("Project timeline", "PLANNING    /    Q2");
      rect(78, 295, 1444, 507, "#ffffff", 16);
      ["April", "May", "June"].forEach((s, i) => {
        text(s, 595 + i * 360, 324, 29, 300, slate, 600, "Inter", true);
        rect(416 + i * 360, 302, 2, 489, "#c6d3e5");
      });
      ["Research", "Prototyping", "Development", "Review", "Release"].forEach(
        (s, i) => {
          const y = 390 + i * 79;
          rect(80, y, 1440, 2, "#d5dae6");
          text(s, 108, y + 18, 31, 285, ink, 570);
          rect(
            440 + [0, 176, 348, 684, 876][i],
            y + 12,
            [264, 305, 460, 284, 176][i],
            52,
            ["#2145b6", "#458ee8", "#8860cc", "#25a499", "#fa8553"][i],
            11,
            "Duration",
          );
        },
      );
      break;
    case "Team structure":
      header("Our team", "ORGANISATION CHART");
      node(615, 278, 370, "Director", mint);
      rect(798, 384, 4, 46, ink);
      rect(290, 429, 1020, 4, ink);
      ["Operations", "Design", "Engineering"].forEach((s, i) => {
        const x = 290 + i * 510;
        arrow(x - 2, 429, 62, true);
        node(x - 203, 496, 406, s, colors[i]);
        arrow(x - 2, 602, 65, true);
        node(
          x - 203,
          670,
          406,
          ["Project lead", "Design lead", "Technical lead"][i],
          "#e6e8ea",
        );
      });
      break;
    case "Decision tree":
      header("Ready to publish?", "DECISION TREE");
      node(80, 437, 282, "Draft", lilac);
      arrow(365, 489, 99);
      path("M466 490 L705 302 L944 490 L705 678Z", "#ffce93", "Decision");
      text("Approved?", 705, 465, 42, 315, ink, 690, "Inter", true);
      rect(944, 489, 140, 4, ink);
      rect(1080, 350, 4, 299, ink);
      arrow(1080, 350, 100);
      arrow(1080, 647, 100);
      text("Yes", 1108, 299, 28, 100);
      text("No", 1108, 594, 28, 100);
      node(1188, 300, 330, "Publish", mint);
      node(1188, 596, 330, "Revise", "#fda7b8");
      break;
    case "Creative cycle":
      header("Creative process", "WORKFLOW    /    STUDIO");
      ["Discover", "Define", "Develop", "Deliver"].forEach((s, i) => {
        const x = 256 + i * 360;
        dot(x, 514, 143, colors[i]);
        text("0" + (i + 1), x, 451, 32, 190, slate, 570, "Inter", true);
        text(s, x, 510, 45, 250, ink, 700, "Inter", true);
        if (i < 3) arrow(x + 153, 512, 53);
      });
      rect(254, 666, 4, 103, ink);
      rect(1334, 666, 4, 103, ink);
      rect(254, 766, 1084, 4, ink);
      text("Review and repeat", 800, 793, 27, 750, slate, 520, "Inter", true);
      break;
    case "Weekly planner":
      text("Weekly planner", 72, 58, 119, 1200, ink, 400, "Instrument Serif");
      text("WEEK OF", 1105, 133, 26, 180, ink, 640);
      rect(1248, 164, 261, 2, ink);
      [
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday",
        "Friday",
        "Saturday",
        "Sunday",
        "Notes",
      ].forEach((s, i) => {
        const x = 74 + (i % 4) * 368,
          y = 260 + Math.floor(i / 4) * 405;
        rect(x, y, 348, 378, colors[i % 4], 22);
        text(s, x + 24, y + 24, 37, 295, ink, 700);
        for (let j = 0; j < 5; j++)
          rect(x + 24, y + 132 + 48 * j, 292, 1.6, slate);
      });
      break;
    case "Studio CV":
      text("Elliot Chen", 98, 94, 190, 1410, ink, 400, "Instrument Serif");
      text("Product designer", 109, 361, 58, 1240, ink, 550);
      rect(110, 519, 1380, 4, ink);
      text("PROFILE", 110, 607, 30, 346, slate, 680);
      text(
        "I design tools that help people understand\ncomplex information. My work spans research,\nprototyping and visual design.",
        527,
        593,
        49,
        959,
      );
      rect(110, 885, 1380, 2, slate);
      text("EXPERIENCE", 110, 956, 30, 360, slate, 680);
      ["Product designer", "Visual designer", "Design intern"].forEach(
        (s, i) => {
          const y = 943 + i * 242;
          text(s, 527, y, 52, 930, ink, 680);
          text(
            [
              "North Studio    /    2024 – present",
              "Field Office    /    2021 – 2024",
              "Forma    /    2020 – 2021",
            ][i],
            528,
            y + 80,
            35,
            936,
            slate,
          );
          text(
            [
              "Led the redesign of a research platform.",
              "Created a visual identity for a city museum.",
              "Built a library of accessible interface patterns.",
            ][i],
            528,
            y + 143,
            36,
            941,
          );
        },
      );
      rect(110, 1709, 1380, 2, slate);
      text("SKILLS", 110, 1785, 30, 364, slate, 680);
      text("Prototyping, user interviews, illustration", 528, 1773, 42, 950);
      text("EDUCATION", 110, 1930, 30, 335, slate, 680);
      text("BA Graphic Design    /    2020", 528, 1917, 42, 925);
      rect(110, 2080, 1380, 3, ink);
      text("elliot@example.com", 110, 2123, 34, 800);
      text("London, UK", 1250, 2123, 34, 240);
      break;
    case "Daybreak":
      for (let i = 0; i < 28; i++) {
        const a = (i * Math.PI) / 14;
        add(
          new Rect({
            left: 800 + 480 * Math.sin(a),
            top: 767 + 480 * Math.cos(a),
            angle: (-a * 180) / Math.PI,
            width: 32,
            height: 390,
            fill: "#ffba72",
          }),
          "Sun ray",
        );
      }
      dot(800, 767, 280, "#ffda7b");
      text(
        "Daybreak",
        800,
        520,
        340,
        1490,
        "#431922",
        400,
        "Instrument Serif",
        true,
      );
      text("RUN    CLUB", 800, 950, 72, 1100, "#431922", 800, "Inter", true);
      text(
        "SATURDAYS     •     07:00",
        800,
        1467,
        42,
        1390,
        "#431922",
        650,
        "Inter",
        true,
      );
      break;
    case "Market day":
      text(
        "Market day",
        800,
        110,
        318,
        1430,
        "#144833",
        400,
        "Instrument Serif",
        true,
      );
      [
        [588, 1119, 420],
        [1050, 1440, 382],
        [1068, 850, 299],
      ].forEach(([x, y, r]) => {
        dot(x, y, r, "#f6492a");
        path(
          "M" +
            x +
            " " +
            (y - r * 0.55) +
            "l-133 -61 95 -4 -53 -102 114 72 93 -97 -30 120 104 10Z",
          "#19462d",
          "Leaf",
        );
      });
      text(
        "SATURDAY     /     10 AM TO 4 PM",
        800,
        1923,
        51,
        1400,
        "#144833",
        780,
        "Inter",
        true,
      );
      text(
        "Fresh produce at the town square",
        800,
        2038,
        55,
        1400,
        "#144833",
        500,
        "Inter",
        true,
      );
      break;
    case "Quarterly report":
      text("Growth\nreport", 83, 110, 172, 762, "#202454", 690);
      [245, 380, 341, 500, 637].forEach((v, i) =>
        rect(
          818 + i * 145,
          740 - v,
          120,
          v,
          ["#655ee8", "#887bff", "#ae8dff", "#ffa886", "#59c495"][i],
          14,
          "Column",
        ),
      );
      text("Q3   /   BUSINESS REVIEW", 94, 728, 36, 690, "#4531a9", 650);
      break;
    case "Night shift":
      for (let i = 0; i < 6; i++)
        dot(800, 1324, 771 - i * 51, i % 2 ? "#ffffff" : "#8650f2");
      text(
        "Night\nShift",
        800,
        936,
        288,
        826,
        "#220e53",
        400,
        "Instrument Serif",
        true,
      );
      text(
        "CLUB SESSION   /   22:00",
        800,
        2400,
        70,
        1390,
        "#220e53",
        650,
        "Inter",
        true,
      );
      text("FRIDAY NIGHT", 800, 231, 54, 1360, "#220e53", 600, "Inter", true);
      break;
    default:
      buildCollection(name, kit);
  }
  return list;
}

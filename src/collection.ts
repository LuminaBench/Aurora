import type { LayoutTools } from "./layouts";

export const collection = [
  [
    "Fold studio",
    "Business",
    "Graphic designer business card contact",
    1050,
    600,
  ],
  ["Sound check", "Creator", "Podcast cover interview music audio", 1080, 1080],
  ["Summer vows", "Events", "Wedding invitation save the date", 1080, 1350],
  ["Class timetable", "Education", "School weekly lesson schedule", 3508, 2480],
  ["Studio invoice", "Business", "A4 freelance bill receipt", 2480, 3508],
  ["Everyday colour", "Creator", "YouTube video thumbnail tutorial", 1280, 720],
  ["The courtyard", "Events", "Restaurant dinner menu cafe A5", 1748, 2480],
  [
    "Field notes",
    "Education",
    "Science nature worksheet school A4",
    2480,
    3508,
  ],
  [
    "Habit tracker",
    "Planner",
    "Monthly routine goals bullet journal",
    2480,
    3508,
  ],
  ["Open air", "Events", "Concert festival admission ticket", 1500, 500],
  [
    "Fern & Co",
    "Business",
    "Plant shop floral botanical logo brand",
    1024,
    1024,
  ],
  [
    "Studio plans",
    "Business",
    "Pricing table comparison slide presentation",
    1920,
    1080,
  ],
  ["Coastal rail", "Poster", "Travel holiday train print A3", 3508, 4961],
  [
    "Study cards",
    "Education",
    "Vocabulary flashcard language revision",
    1600,
    900,
  ],
  ["Frame by frame", "Creator", "Film video storyboard shot list", 1920, 1080],
  [
    "Course award",
    "Education",
    "Certificate of achievement graduation",
    3508,
    2480,
  ],
  [
    "Archive sale",
    "Social",
    "Fashion promotion Instagram story discount",
    1080,
    1920,
  ],
  [
    "Local edition",
    "Creator",
    "Newsletter newspaper community magazine A4",
    2480,
    3508,
  ],
  [
    "Assembly pass",
    "Batch",
    "Conference badge name tag event bulk create",
    1050,
    1350,
  ],
  [
    "Orchard dinner",
    "Batch",
    "Wedding place seating card name guest bulk create",
    1200,
    600,
  ],
  [
    "Speaker series",
    "Batch",
    "Speaker conference event presentation slide bulk create",
    1920,
    1080,
  ],
  [
    "Studio spotlight",
    "Batch",
    "Employee team profile Instagram social bulk create",
    1080,
    1080,
  ],
] as const;

export function buildCollection(
  name: (typeof collection)[number][0],
  kit: LayoutTools,
) {
  const { rect, text, dot, path, header, slate, lilac, mint, peach, sky } = kit;
  const navy = "#152143",
    green = "#174b3a",
    red = "#ef4324",
    blue = "#244de8",
    gold = "#ffbb2e",
    serif = "Instrument Serif";
  function centre(
    s: string,
    y: number,
    size: number,
    colour: string,
    font = "Inter",
    weight = 600,
    x = 800,
    width = 1400,
  ) {
    return text(s, x, y, size, width, colour, weight, font, true);
  }
  function flower(
    x: number,
    y: number,
    r: number,
    colour: string,
    centreColour: string,
  ) {
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      dot(
        x + r * 0.63 * Math.cos(a),
        y + r * 0.63 * Math.sin(a),
        r * 0.36,
        colour,
      );
    }
    dot(x, y, r * 0.39, centreColour);
  }
  function frame(
    x: number,
    y: number,
    w: number,
    h: number,
    colour: string,
    weight = 3,
  ) {
    rect(x, y, w, weight, colour);
    rect(x, y + h - weight, w, weight, colour);
    rect(x, y, weight, h, colour);
    rect(x + w - weight, y, weight, h, colour);
  }
  function field(
    key: string,
    s: string,
    y: number,
    size: number,
    colour: string,
    font = "Inter",
    weight = 650,
    x = 800,
    width = 1340,
  ) {
    const o = centre(s, y, size, colour, font, weight, x, width);
    o.set({ name: key, dataField: { key, width: (width * kit.k) / o.scaleX } });
  }
  switch (name) {
    case "Assembly pass":
      rect(50, 50, 1500, 1957, navy, 84, "Badge");
      rect(104, 109, 1392, 774, blue, 48, "Stage");
      rect(604, 161, 392, 59, "#ffffff", 29, "Clip slot");
      for (let i = 0; i < 6; i++)
        path(
          "M" + (235 + 172 * i) + " 680l201 -345h130l-201 345Z",
          i % 2 ? mint : "#fff",
          "Ribbon",
        );
      centre("ASSEMBLY     /     DESIGN WEEK", 746, 47, "#fff", "Inter", 760);
      rect(104, 925, 1392, 736, "#fff", 44, "Name plate");
      field("Name", "Elena Reyes", 1071, 152, navy);
      field("Role", "Creative director", 1315, 73, blue, "Inter", 530);
      field("City", "Madrid", 1475, 54, slate, "Inter", 470);
      dot(237, 1830, 66, mint);
      text("ALL ACCESS", 384, 1777, 88, 860, mint, 740);
      text("06", 1271, 1777, 86, 170, mint, 600);
      break;
    case "Orchard dinner":
      frame(37, 37, 1526, 726, green, 3);
      frame(52, 52, 1496, 696, green, 1);
      for (const x of [172, 1428]) {
        for (const [y, r] of [
          [174, 85],
          [629, 66],
        ])
          flower(x, y, r, y < 400 ? "#e99859" : peach, green);
        path(`M${x} 540q-94 -159 0 -250q86 114 0 250Z`, mint, "Leaf");
      }
      centre("THE ORCHARD     ·     MIDSUMMER DINNER", 155, 31, green);
      field("Name", "Elena Reyes", 274, 174, green, serif, 400, 800, 990);
      centre("~", 463, 82, "#de773b", serif, 400);
      field("City", "Madrid", 598, 42, green, "Inter", 500);
      break;
    case "Speaker series":
      rect(48, 48, 645, 804, "#ff4c29", 28, "Poster");
      for (let i = 0; i < 6; i++)
        dot(370, 430, 279 - i * 43, i % 2 ? red : navy);
      dot(370, 430, 112, gold);
      centre("TALKS     01 – 04", 753, 39, navy, "Inter", 770, 370, 540);
      centre("GUEST SPEAKER", 103, 32, red, "Inter", 720, 1120, 730);
      rect(763, 187, 714, 3, navy);
      field("Name", "Elena Reyes", 259, 138, navy, serif, 400, 1120, 730);
      field(
        "Role",
        "Creative director",
        461,
        54,
        navy,
        "Inter",
        635,
        1120,
        710,
      );
      field("City", "Madrid", 551, 40, red, "Inter", 550, 1120, 710);
      rect(763, 707, 714, 3, navy);
      centre(
        "FRIDAY   /   MAIN STAGE   /   19.30",
        770,
        30,
        navy,
        "Inter",
        680,
        1120,
        720,
      );
      break;
    case "Studio spotlight":
      rect(58, 58, 1484, 1484, "#e9e0ff", 56, "Profile");
      rect(144, 153, 1312, 4, navy);
      text("STUDIO PEOPLE", 146, 204, 38, 800, navy, 750);
      text("VOL.  01", 1241, 204, 38, 217, navy, 700);
      for (let i = 0; i < 3; i++)
        flower(459 + 341 * i, 557, 214, [peach, "#fff", mint][i], navy);
      field("Name", "Elena Reyes", 842, 157, navy, "Inter", 770);
      field("Role", "Creative director", 1073, 75, navy, "Inter", 490);
      rect(325, 1281, 950, 134, navy, 67, "Location");
      field("City", "Madrid", 1314, 54, "#ffffff", "Inter", 620, 800, 825);
      break;
    case "Fold studio":
      rect(50, 50, 563, 814, blue, 30, "Brand panel");
      for (let i = 0; i < 3; i++) {
        const y = 242 + i * 135;
        path("M143 " + y + "l375 -78v109l-375 78Z", "#ffffff", "Fold");
      }
      text("Fold", 705, 93, 212, 780, navy, 780);
      text("INDEPENDENT DESIGN STUDIO", 721, 358, 38, 781, blue, 670);
      rect(720, 491, 790, 3, navy);
      text("Maya Ellis", 716, 551, 66, 770, navy, 650);
      text("Art director", 719, 638, 41, 770, slate);
      text("maya@example.com", 719, 764, 44, 770, navy);
      break;
    case "Sound check":
      centre("A PODCAST ABOUT LIVE MUSIC", 95, 42, navy);
      rect(83, 232, 1434, 698, "#f3edff", 52, "Wave panel");
      [
        54, 116, 228, 315, 139, 70, 250, 440, 565, 340, 226, 462, 298, 157, 248,
        407, 275, 132, 56,
      ].forEach((height, i) => {
        rect(
          142 + i * 70,
          581 - height / 2,
          52,
          height,
          i > 9 ? red : "#673ad9",
          26,
          "Wave",
        );
      });
      centre("SOUND CHECK", 953, 262, navy, "Anton", 400);
      centre("WITH DANI WEST     /     EPISODE 08", 1440, 43, navy);
      break;
    case "Summer vows":
      frame(65, 65, 1470, 1870, "#bd8352", 3);
      flower(800, 353, 198, "#ffb99f", gold);
      centre("TOGETHER WITH THEIR FAMILIES", 652, 35, green);
      centre("Mira & Ellis", 793, 278, green, serif, 400);
      centre(
        "invite you to celebrate their wedding",
        1180,
        66,
        green,
        serif,
        400,
      );
      centre("14   /   08   /   2027", 1440, 70, green);
      centre("THE WALLED GARDEN    ·    3 PM", 1595, 39, green);
      centre("Kindly reply by 1 July", 1795, 49, green, serif, 400);
      break;
    case "Class timetable": {
      text("Class timetable", 70, 43, 94, 1170, navy, 740);
      text("TERM   01", 1315, 87, 38, 192, slate, 700);
      const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
      const subjects = [
        "Maths",
        "Art",
        "Science",
        "English",
        "Music",
        "History",
      ];
      days.forEach((day, i) => {
        const x = 245 + i * 258;
        rect(
          x,
          218,
          244,
          94,
          [lilac, sky, mint, peach, "#ffe59f"][i],
          16,
          "Day",
        );
        centre(day, 242, 36, navy, "Inter", 680, x + 122, 222);
      });
      ["09:00", "10:00", "11:15", "12:15", "13:15", "14:15"].forEach(
        (hour, j) => {
          const y = 333 + j * 120;
          rect(75, y + 106, 1445, 2, "#c6cbd6");
          text(hour, 79, y + 33, 35, 156, slate, 600);
          if (j === 3) {
            rect(245, y, 1276, 104, "#f3f3f8", 16, "Break");
            centre("Lunch", y + 32, 35, slate, "Inter", 550, 883);
          } else
            days.forEach((_, i) =>
              centre(
                subjects[(i + j) % 6],
                y + 32,
                35,
                navy,
                "Inter",
                500,
                367 + i * 258,
                230,
              ),
            );
        },
      );
      break;
    }
    case "Studio invoice":
      text("Invoice", 91, 103, 177, 891, navy, 740);
      rect(1150, 124, 355, 98, "#e4ebff", 49, "Number tag");
      centre("INV  /  0042", 151, 38, blue, "Inter", 690, 1328, 312);
      text("Northline Studio", 99, 409, 53, 650, navy, 680);
      text("hello@example.com\nBristol, UK", 100, 507, 38, 650, slate);
      text("Bill to", 883, 409, 53, 622, navy, 680);
      text("Studio Maple\nLondon, UK", 885, 507, 38, 620, slate);
      rect(96, 784, 1408, 112, navy, 12, "Table heading");
      ["Description", "Qty", "Rate", "Amount"].forEach((s, i) =>
        text(s, [128, 806, 1007, 1268][i], 818, 36, 208, "#ffffff", 650),
      );
      [
        ["Design concepts", "2", "£300", "£600"],
        ["Art direction", "1", "£450", "£450"],
        ["Print artwork", "3", "£100", "£300"],
      ].forEach((row, i) => {
        const y = 970 + i * 162;
        row.forEach((s, j) =>
          text(s, [128, 822, 1007, 1268][j], y, 41, j ? 194 : 620, navy),
        );
        rect(100, y + 102, 1400, 2, "#c5cbd8");
      });
      text("Total due", 800, 1531, 54, 354, navy, 630);
      text("£1,350", 1183, 1510, 82, 310, blue, 720);
      text("Payment", 100, 1820, 53, 650, navy, 680);
      text(
        "Please pay within 14 days of issue.\nUse the invoice number as your reference.",
        100,
        1916,
        39,
        1390,
        slate,
      );
      rect(100, 2110, 1400, 3, navy);
      text("ISSUED   02 JUN 2027", 100, 2149, 31, 600, navy, 600);
      text("DUE   16 JUN 2027", 1160, 2149, 31, 341, navy, 600);
      break;
    case "Everyday colour":
      rect(62, 65, 1476, 770, "#f1f0eb", 35, "Backdrop");
      text("DESIGN LESSON   /   04", 130, 138, 32, 670, navy, 700);
      text("COLOUR\nTHEORY", 117, 222, 204, 703, navy, 400, "Anton");
      dot(1143, 353, 234, red);
      dot(1000, 564, 230, gold);
      dot(1262, 564, 230, blue);
      path("M1132 392L1227 565H1037Z", "#ffffff", "Prism");
      break;
    case "The courtyard":
      centre("The Courtyard", 92, 218, green, serif, 400);
      centre("DINNER     /     SPRING MENU", 402, 39, green);
      [
        [
          "To start",
          "Peas, lemon and ricotta",
          "8",
          "Roasted beetroot and dill",
          "9",
        ],
        [
          "Mains",
          "Herb gnocchi with broad beans",
          "18",
          "Sea trout with wild garlic",
          "24",
        ],
        [
          "Dessert",
          "Lemon tart and crème fraîche",
          "8",
          "Rhubarb with almond cream",
          "7",
        ],
      ].forEach(([category, a, b, c, d], i) => {
        const y = 585 + i * 455;
        rect(128, y, 1344, 3, green);
        text(category, 130, y + 43, 99, 1000, green, 400, serif);
        text(a, 132, y + 204, 46, 1140, green);
        text("£" + b, 1360, y + 204, 46, 130, green);
        text(c, 132, y + 304, 46, 1140, green);
        text("£" + d, 1360, y + 304, 46, 130, green);
      });
      rect(128, 1960, 1344, 3, green);
      centre(
        "Ask our team about allergens and dietary needs.",
        2075,
        42,
        green,
        "Inter",
        450,
      );
      break;
    case "Field notes":
      text("Nature diary", 92, 80, 137, 1260, green, 700);
      flower(1376, 178, 122, mint, green);
      text("NAME", 100, 360, 32, 260, green, 700);
      text("DATE", 937, 360, 32, 204, green, 700);
      rect(233, 400, 641, 2, slate);
      rect(1058, 400, 455, 2, slate);
      text("Draw a plant you found today.", 100, 539, 58, 1400, green, 600);
      frame(100, 669, 1400, 778, "#78ae97", 4);
      text("Where did it grow?", 100, 1538, 52, 1400, green, 620);
      text("What did its leaves feel like?", 100, 1860, 52, 1400, green, 620);
      for (const y of [1705, 1794, 2026, 2115])
        rect(100, y, 1400, 2, "#a0b8b0");
      break;
    case "Habit tracker":
      text("Habit tracker", 86, 96, 171, 1200, navy, 400, serif);
      text("JUNE", 1307, 196, 39, 198, blue, 700);
      ["Read", "Walk", "Stretch", "Write", "Sleep 8h"].forEach((s, i) => {
        const y = 435 + i * 310;
        dot(130, y + 32, 26, [blue, red, "#169a74", "#9b57cc", gold][i]);
        text(s, 194, y, 53, 800, navy, 640);
        for (let j = 0; j < 30; j++) {
          const x = 101 + (j % 15) * 94,
            top = y + 94 + Math.floor(j / 15) * 86;
          rect(x, top, 78, 72, "#f1f3fa", 11, "Day");
          centre(String(j + 1), top + 18, 30, slate, "Inter", 500, x + 39, 65);
        }
      });
      rect(100, 2016, 1390, 2, navy);
      text(
        "One thing I’ll keep doing next month",
        100,
        2075,
        44,
        1400,
        navy,
        540,
      );
      break;
    case "Open air":
      rect(45, 43, 1510, 447, "#ffdc74", 34, "Ticket");
      rect(1147, 43, 6, 447, "#ffffff");
      dot(1150, 43, 38, "#ffffff");
      dot(1150, 490, 38, "#ffffff");
      text("OPEN AIR", 104, 75, 203, 946, navy, 400, "Anton");
      text(
        "RIVERSIDE PARK    /    17 JUL    /    6 PM",
        113,
        388,
        38,
        970,
        navy,
        700,
      );
      centre("ADMIT ONE", 112, 40, navy, "Inter", 750, 1350, 320);
      for (let i = 0; i < 26; i++)
        rect(1220 + 10 * i, 205, i % 3 ? 4 : 8, 132, navy, 0, "Ticket stripe");
      centre("№  004182", 376, 34, navy, "Inter", 600, 1350, 308);
      break;
    case "Fern & Co":
      dot(800, 682, 478, "#e9f1da");
      path(
        "M790 1010V664Q786 349 497 411Q467 672 754 702V1010Z",
        green,
        "Left leaf",
      );
      path("M805 866Q802 540 1127 554Q1139 857 805 866Z", green, "Right leaf");
      dot(967, 401, 87, "#ffa440");
      centre("Fern & Co", 1210, 200, green, serif, 400);
      break;
    case "Studio plans":
      header("Choose your workspace", "STUDIO MEMBERSHIPS    /    MONTHLY");
      [
        ["Day pass", "£18", "A desk for a day", "Shared kitchen"],
        ["Resident", "£180", "A dedicated desk", "24-hour access"],
        ["Team", "£620", "Four desks", "Private meeting room"],
      ].forEach(([title, price, a, b], i) => {
        const x = 80 + i * 487;
        rect(x, 298, 465, 518, [sky, lilac, mint][i], 23, "Plan");
        text(title, x + 39, 354, 42, 390, navy, 650);
        text(price, x + 34, 448, 99, 399, navy, 760);
        rect(x + 39, 608, 387, 2, navy);
        text(a, x + 39, 651, 32, 397, navy);
        text(b, x + 39, 709, 32, 397, navy);
      });
      break;
    case "Coastal rail":
      rect(83, 89, 1434, 1594, "#bde3ed", 0, "Sky");
      dot(1043, 611, 284, "#ff6535");
      path("M83 1013Q408 1080 796 888T1517 845V1683H83Z", "#338cc5", "Sea");
      path(
        "M83 896L316 699L461 727L617 917L808 995L925 1166L700 1280L83 1321Z",
        green,
        "Cliff",
      );
      path("M83 1123Q388 1034 762 1259T1517 1380V1683H83Z", "#163e78", "Bay");
      path("M83 1377Q322 1308 668 1483T1517 1542V1683H83Z", "#ffcd79", "Shore");
      for (let i = 0; i < 3; i++)
        rect(
          1065 + i * 54,
          1011 + i * 54,
          282 - i * 98,
          10,
          "#ffffff",
          5,
          "Reflection",
        );
      text("The coast", 77, 1696, 299, 1440, "#163e78", 400, serif);
      text(
        "BY RAIL     /     SOUTHBOUND     /     EVERY DAY",
        100,
        2110,
        44,
        1400,
        "#163e78",
        680,
      );
      break;
    case "Study cards":
      rect(57, 56, 1486, 788, "#ebf4fe", 38, "Card");
      text("FRENCH     /     NOUNS", 123, 113, 32, 880, blue, 700);
      text("04   /   12", 1304, 113, 32, 172, blue, 700);
      centre("le soleil", 209, 225, navy, serif, 400);
      centre("the sun", 526, 68, blue);
      centre("Le soleil brille aujourd’hui.", 708, 44, navy, "Inter", 460);
      break;
    case "Frame by frame":
      header("Opening sequence", "STORYBOARD     /     SCENE 01");
      ["Wide shot", "Close-up", "Tracking shot"].forEach((s, i) => {
        const x = 79 + i * 490;
        rect(
          x,
          300,
          460,
          259,
          ["#f5edf9", "#ebf2fe", "#f6efe2"][i],
          9,
          "Frame",
        );
        centre("0" + (i + 1), 389, 69, navy, "Inter", 720, x + 230, 256);
        text(s, x, 609, 39, 448, navy, 640);
        text(
          [
            "The train pulls in.",
            "A hand opens the door.",
            "Follow the traveller.",
          ][i],
          x,
          683,
          32,
          455,
          slate,
        );
        rect(x, 776, 458, 2, slate);
        text(
          ["4 seconds", "2 seconds", "6 seconds"][i],
          x,
          807,
          27,
          433,
          slate,
        );
      });
      break;
    case "Course award":
      frame(38, 38, 1524, 1055, navy, 6);
      frame(55, 55, 1490, 1021, "#bb9044", 2);
      centre("WEST HILL SCHOOL OF ART", 132, 32, navy);
      centre("Certificate of achievement", 246, 121, navy, serif, 400);
      centre("Presented to", 473, 38, slate, "Inter", 450);
      centre("Sam Parker", 539, 135, blue, serif, 400);
      centre(
        "For completing the summer illustration course",
        739,
        39,
        navy,
        "Inter",
        470,
      );
      rect(212, 932, 358, 2, navy);
      rect(1030, 932, 358, 2, navy);
      centre("DATE", 961, 26, slate, "Inter", 550, 391);
      centre("SIGNATURE", 961, 26, slate, "Inter", 550, 1209);
      flower(800, 923, 98, gold, navy);
      break;
    case "Archive sale":
      centre("NORTH     /     STUDIO", 220, 56, navy);
      rect(84, 522, 1432, 1538, "#fce2eb", 48, "Sale panel");
      centre("ARCHIVE", 683, 325, red, "Anton", 400, 800, 1270);
      centre("SALE", 1106, 459, red, "Anton", 400, 800, 1270);
      centre("UP TO 50% OFF", 1755, 82, navy, "Inter", 790);
      centre("12 – 16 JULY", 2251, 69, navy);
      rect(392, 2477, 816, 180, navy, 90, "Link");
      centre("SHOP THE SALE", 2530, 54, "#ffffff");
      break;
    case "Local edition":
      text("The Local", 77, 54, 254, 1350, navy, 400, serif);
      rect(88, 392, 1425, 5, navy);
      text("THE NEIGHBOURHOOD NEWSLETTER", 93, 437, 31, 993, navy, 730);
      text("MAY   /   07", 1309, 437, 31, 206, navy, 730);
      rect(89, 547, 1421, 600, "#cbe8de", 0, "Garden");
      for (const [i, colour] of [peach, "#ffffff", gold].entries()) {
        const x = 400 + i * 400;
        rect(x - 8, 830, 16, 317, green, 0, "Stem");
        flower(x, 812, 178, colour, green);
      }
      text("A garden for everyone", 85, 1224, 132, 1425, navy, 400, serif);
      text(
        "Residents turn an empty lot into a shared growing space.",
        95,
        1422,
        48,
        1415,
        navy,
        570,
      );
      rect(91, 1587, 1415, 2, navy);
      text("Get involved", 95, 1668, 61, 690, green, 640);
      text(
        "Join the planting team on\nSaturday at 10 am. Meet at\nthe gate on Mill Lane.",
        95,
        1795,
        44,
        664,
        navy,
        420,
      );
      text("What’s on", 861, 1668, 61, 617, green, 640);
      text(
        "Seed swap    /    14 May\nFamily picnic    /    21 May\nOpen day    /    28 May",
        862,
        1795,
        44,
        666,
        navy,
        420,
      );
      rect(88, 2100, 1425, 4, navy);
      text(
        "SEND YOUR STORIES TO NEWS@EXAMPLE.COM",
        95,
        2143,
        30,
        1410,
        navy,
        670,
      );
      break;
  }
}

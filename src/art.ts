// Seeded, resolution-independent artwork for Aurora's starter templates.
type Context = CanvasRenderingContext2D;
function randomSource(seed: number) {
  return () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
function gradient(c: Context, h: number, colors: string[]) {
  const g = c.createLinearGradient(0, 0, 0, h);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}
function glow(c: Context, x: number, y: number, r: number, color: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + "00");
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}
function ellipse(c: Context, x: number, y: number, w: number, h = w, a = 0) {
  c.beginPath();
  c.ellipse(x, y, w, h, a, 0, Math.PI * 2);
  c.fill();
}
function star(c: Context, x: number, y: number, r: number) {
  c.beginPath();
  c.moveTo(x, y - r);
  for (const [i, j] of [
    [0.72, 0],
    [0, 1],
    [-0.72, 0],
    [0, -1],
  ])
    c.quadraticCurveTo(x, y, x + i * r, y + j * r);
  c.fill();
}
function dusk(c: Context, blue = false) {
  const rand = randomSource(112);
  c.fillStyle = gradient(
    c,
    720,
    blue
      ? ["#041525", "#16445b", "#429ba5", "#c7eedc", "#fffdda"]
      : ["#131040", "#352279", "#7349ca", "#d77ad5", "#ff9990", "#ffcc87"],
  );
  c.fillRect(0, 0, 1600, 900);
  glow(c, 800, 678, 450, "#ffdb86be");
  glow(c, 1360, 416, 444, blue ? "#67ffed48" : "#ef74ef5c");
  for (let i = 0; i < 1300; i++) {
    const x = rand() * 1600,
      y = rand() * 540;
    c.fillStyle = "rgba(255,255,255," + rand() * (1 - y / 580) + ")";
    ellipse(c, x, y, 0.4 + rand() ** 5 * 1.6);
  }
  [
    [204, 251, 9],
    [1182, 90, 6],
    [1340, 302, 15],
    [360, 122, 5],
    [266, 442, 12],
    [1002, 486, 8],
    [1473, 159, 5],
    [540, 481, 6],
    [115, 109, 6],
  ].forEach(([x, y, r]) => {
    glow(c, x, y, r * 1.9, "#fff7db64");
    c.fillStyle = "#fffde5";
    star(c, x, y, r);
  });
  // Wisps of high cloud
  for (let i = 0; i < 170; i++) {
    let x = rand() * 1600,
      y = 454 + rand() * 185;
    c.fillStyle = "rgba(255,210,180," + rand() * 0.12 + ")";
    ellipse(c, x, y, rand() * 180, rand() * 3, (x - 800) * 0.00009);
  }
  glow(c, 800, 666, 210, "#fff797d0");
  c.fillStyle = "#fff7c8";
  ellipse(c, 800, 667, 58);
  const colors = blue
    ? ["#437e8980", "#33657b", "#1f4c5c", "#143147", "#0c2536", "#021521"]
    : ["#c66699a8", "#aa518e", "#78408a", "#462776", "#261955", "#110d32"];
  function ridge(anchors: number[], layer: number, trees = false) {
    const yAt = (x: number) => {
      let p = (x / 1600) * (anchors.length - 1),
        i = Math.floor(p);
      return (
        anchors[i] +
        ((anchors[i + 1] ?? anchors[i]) - anchors[i]) * (p - i) +
        Math.sin(x * 0.024 + layer) * 5 +
        Math.cos(x * 0.058) * 2 +
        Math.sin(x * 0.17) * 1.4 +
        rand() * 3
      );
    };
    c.fillStyle = colors[layer];
    c.beginPath();
    c.moveTo(0, 900);
    for (let x = 0; x <= 1600; x++) c.lineTo(x, yAt(x));
    c.lineTo(1600, 900);
    c.fill();
    if (trees)
      for (let i = 0; i < 2600; i++) {
        const x = rand() * 1600,
          y = yAt(x) + 4,
          h =
            rand() ** 3 *
              (layer === 5 ? 100 : 26) *
              (Math.abs(x - 800) / 800) ** 2 +
            6;
        c.beginPath();
        c.moveTo(x, y - h);
        for (let t = 1; t <= 8; t++)
          c.lineTo(
            x + h * (t * 0.02) * (t % 2 ? 0.44 : 1),
            y - h + (t * h) / 7,
          );
        for (let t = 8; t > 0; t--)
          c.lineTo(
            x - h * (t * 0.02) * (t % 2 ? 0.44 : 1),
            y - h + (t * h) / 7,
          );
        c.fill();
      }
  }
  ridge([490, 549, 526, 591, 584, 636, 670, 651, 613, 638, 544, 552, 477], 0);
  ridge([480, 525, 602, 575, 623, 646, 695, 663, 657, 596, 533, 566, 497], 1);
  ridge([555, 506, 567, 624, 667, 668, 708, 688, 626, 632, 589, 475], 2);
  ridge(
    [471, 564, 606, 644, 673, 700, 719, 707, 689, 670, 582, 537, 491],
    3,
    true,
  );
  const water = gradient(c, 900, ["#ffad97", "#ffad97"]);
  water.addColorStop(0.797, blue ? "#99dcdc" : "#ffb68d");
  water.addColorStop(0.87, blue ? "#276984" : "#c06db2");
  water.addColorStop(1, blue ? "#072649" : "#442381");
  c.fillStyle = water;
  c.fillRect(0, 716, 1600, 184);
  for (let i = 0; i < 4900; i++) {
    const y = 716 + rand() * 190,
      x = rand() * 1600;
    c.fillStyle =
      Math.abs(x - 800) < rand() * (44 + (y - 716) * 0.6)
        ? "#fff6b4bc"
        : rand() > 0.5
          ? "#46127530"
          : "#ffffff30";
    c.fillRect(x, y, rand() * 32, rand() * 2);
  }
  ridge(
    [555, 590, 670, 703, 734, 752, 794, 759, 733, 705, 616, 571, 555],
    4,
    true,
  );
  ridge(
    [621, 702, 748, 759, 800, 843, 895, 922, 864, 834, 796, 726, 645, 607],
    5,
    true,
  );
}
export function artwork(id: string) {
  const el = document.createElement("canvas");
  el.width = 1600;
  el.height = 900;
  const c = el.getContext("2d")!,
    rand = randomSource(11);
  switch (id) {
    case "Afterglow":
    case "Alpine":
      c.save();
      c.beginPath();
      c.arc(1180, 450, 365, 0, 2 * Math.PI);
      c.clip();
      c.translate(380, 0);
      dusk(c, id === "Alpine");
      c.restore();
      break;
    case "Flux":
    case "Mono":
      c.save();
      c.translate(390, 0);
      c.scale(0.8, 1);
      c.strokeStyle = id === "Flux" ? "#214ff2" : "#131313";
      c.lineWidth = 12;
      for (let i = 0; i < 65; i++) {
        c.beginPath();
        c.ellipse(
          1280 - i * 6,
          450 + Math.sin(i * 0.045) * 240,
          640 - i * 6,
          220 + i,
          1.7 + i * 0.044,
          0,
          Math.PI * 2,
        );
        c.stroke();
      }
      c.restore();
      break;
    case "Solstice":
      c.fillStyle = "#f94a20";
      ellipse(c, 800, 588, 290);
      for (let i = 0; i < 20; i++) {
        c.clearRect(0, 585 + i * 17, 1600, 4 + i * 0.78);
      }
      break;
    case "Bloom":
    case "Forma":
      c.fillStyle = id === "Bloom" ? "#fc3b13" : "#b9e6ff";
      for (let i = 0; i < 12; i++) {
        let a = (i * Math.PI) / 6;
        ellipse(
          c,
          800 + Math.cos(a) * 310,
          450 + Math.sin(a) * 310,
          268,
          id === "Bloom" ? 139 : 44,
          a + 0.6,
        );
      }
      ellipse(c, 800, 450, 300);
      break;
    case "Orbit":
      for (let i = 0; i < 40; i++) {
        c.strokeStyle = "hsl(" + (220 + i * 3) + ",100%,75%)";
        c.lineWidth = 4;
        c.beginPath();
        c.ellipse(
          800,
          450,
          644 - i * 3,
          140 + i * 3,
          -0.7 + i * 0.029,
          0,
          Math.PI * 2,
        );
        c.stroke();
      }
      break;
    case "Tide":
      for (let j = 0; j < 8; j++) {
        c.globalCompositeOperation = j % 2 ? "destination-out" : "source-over";
        c.fillStyle = "#1853ce";
        c.beginPath();
        c.moveTo(0, 900);
        for (let i = 0; i <= 1600; i++)
          c.lineTo(i, 580 + Math.sin(i * 0.012 + j * 0.33) * 60 + j * 62);
        c.lineTo(1600, 900);
        c.fill();
      }
      break;
    default: {
      const gold = id === "Sunday",
        colors = gold
          ? ["#f76112", "#ffb637", "#fff27f", "#ffeeea"]
          : ["#3754fa", "#de70ff", "#ff90aa", "#fff2ab"];
      c.beginPath();
      c.ellipse(800, 433, 640, 275, -0.2, 0, Math.PI * 2);
      c.clip();
      c.fillStyle = colors[0];
      c.fillRect(0, 0, 1600, 900);
      for (let i = 0; i < 13; i++)
        glow(c, rand() * 1600, rand() * 900, 200 + rand() * 640, colors[i % 4]);
    }
  }
  // Trim transparent margins so transform handles and guides follow the art.
  const grain = ["Alpine", "Afterglow", "Sunday", "Haze"].includes(id);
  const d = c.getImageData(0, 0, el.width, el.height);
  let left = el.width,
    top = el.height,
    right = 0,
    bottom = 0;
  for (let i = 0; i < d.data.length; i += 4) {
    if (!d.data[i + 3]) continue;
    const x = (i / 4) % el.width,
      y = Math.floor(i / 4 / el.width);
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x + 1);
    bottom = Math.max(bottom, y + 1);
    if (grain) {
      const n = (rand() - 0.5) * (id === "Afterglow" ? 17 : 26);
      for (let j = 0; j < 3; j++) d.data[i + j] += n;
    }
  }
  el.width = right - left;
  el.height = bottom - top;
  c.putImageData(d, -left, -top);
  return {
    src: el.toDataURL(),
    left: (left + right) / 2,
    top: (top + bottom) / 2,
  };
}

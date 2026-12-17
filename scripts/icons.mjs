// Store each Lucide symbol as a single editable stroked vector path.
import { readdir, writeFile } from "node:fs/promises";
const dir = "../node_modules/lucide-react/dist/esm/icons/";
const paths = {};
function vector([type, attrs]) {
  const {
    x = 0,
    y = 0,
    width: w,
    height: h,
    cx,
    cy,
    r,
    rx = r,
    ry = r,
    x1,
    y1,
    x2,
    y2,
  } = Object.fromEntries(Object.entries(attrs).map(([k, v]) => [k, Number(v)]));
  switch (type) {
    case "path":
      return attrs.d.replace(/^m/, "M");
    case "line":
      return "M" + x1 + " " + y1 + "L" + x2 + " " + y2;
    case "polyline":
      return "M" + attrs.points;
    case "circle":
    case "ellipse":
      return (
        "M" +
        (cx - rx) +
        " " +
        cy +
        "a" +
        rx +
        " " +
        ry +
        " 0 1 0 " +
        2 * rx +
        " 0a" +
        rx +
        " " +
        ry +
        " 0 1 0 " +
        -2 * rx +
        " 0Z"
      );
    case "rect": {
      const a = Math.min(rx || 0, w / 2, h / 2);
      return `M${x + a} ${y} H${x + w - a} Q${x + w} ${y} ${x + w} ${y + a} V${y + h - a} Q${x + w} ${y + h} ${x + w - a} ${y + h} H${x + a} Q${x} ${y + h} ${x} ${y + h - a} V${y + a} Q${x} ${y} ${x + a} ${y}Z`;
    }
    default:
      throw Error(type);
  }
}
for (const file of (await readdir(new URL(dir, import.meta.url))).sort()) {
  if (!file.endsWith(".mjs")) continue;
  const { __iconData: icon } = await import(dir + file);
  if (icon && icon.name + ".mjs" === file) {
    const path = icon.node.map(vector).join(" ");
    if (!/NaN|undefined/.test(path)) paths[icon.name] = path;
  }
}
console.log(Object.keys(paths).length);
await writeFile("public/icons.json", JSON.stringify(paths));

import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
test("Every bundled icon matches its Lucide geometry", async ({ page }) => {
  const paths = JSON.parse(
    await readFile("public/icons.json", "utf8"),
  ) as Record<string, string>;
  const originals = await Promise.all(
    Object.entries(paths).map(async ([name, d]) => {
      const icon = await import(
        pathToFileURL(
          "node_modules/lucide-react/dist/esm/icons/" + name + ".mjs",
        ).href
      );
      return {
        name,
        d,
        node: icon.__iconData.node as [string, Record<string, string>][],
      };
    }),
  );
  expect(originals.length).toBeGreaterThan(2000);
  const issues = await page.evaluate((icons) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 96;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.scale(4, 4);
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.lineWidth = 2;
    function pixels(path: Path2D) {
      ctx.clearRect(0, 0, 24, 24);
      ctx.stroke(path);
      return ctx.getImageData(0, 0, 96, 96).data;
    }
    return icons.flatMap(({ name, d, node }) => {
      const path = new Path2D();
      for (const [tag, attrs] of node) {
        const {
          x,
          y,
          width,
          height,
          cx,
          cy,
          r,
          rx = r,
          ry = r,
          x1,
          x2,
          y1,
          y2,
        } = Object.fromEntries(
          Object.entries(attrs).map(([k, v]) => [k, Number(v)]),
        );
        if (tag === "path") path.addPath(new Path2D(attrs.d));
        if (tag === "polyline") path.addPath(new Path2D("M" + attrs.points));
        if (tag === "line") {
          path.moveTo(x1, y1);
          path.lineTo(x2, y2);
        }
        if (tag === "rect")
          path.roundRect(x || 0, y || 0, width, height, rx || ry || 0);
        if (tag === "ellipse" || tag === "circle") {
          path.moveTo(cx + rx, cy);
          path.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
          path.closePath();
        }
      }
      const a = pixels(path),
        b = pixels(new Path2D(d));
      let diff = 0,
        total = 0;
      for (let i = 3; i < a.length; i += 4) {
        diff += Math.abs(a[i] - b[i]);
        total += a[i];
      }
      // Arc and native ellipse rasterisation differ slightly along the edge.
      return !total || diff / total > 0.02
        ? [{ name, change: diff / total }]
        : [];
    });
  }, originals);
  expect(issues).toEqual([]);
});

import { test, expect, Page, Locator } from "@playwright/test";
import { readFile } from "node:fs/promises";
const button = (p: Page | Locator, name: string) =>
  p.getByRole("button", { name, exact: true });
const click = (p: Page | Locator, name: string) => button(p, name).click();
const active = (p: Page) => p.locator(".sheet.active");
const errors = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page: p }) => {
  errors.set(p, []);
  p.on("pageerror", (e) => errors.get(p)!.push(e.message));
  await p.goto("./");
  await p.locator(".gallery img").first().waitFor();
});
test.afterEach(({ page: p }) => expect(errors.get(p)).toEqual([]));
async function download(p: Page, action: string) {
  const file = p.waitForEvent("download", { timeout: 5000 });
  await click(p, action);
  return readFile(await (await file).path());
}
async function save(p: Page) {
  await click(p, "File");
  return JSON.parse((await download(p, "Save project")).toString());
}
async function reopen(p: Page, data: any) {
  await p
    .locator("input[accept*=aurora]")
    .last()
    .setInputFiles({
      name: "saved.aurora",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(data)),
    });
  await expect(p.locator(".busy")).toHaveCount(0);
}
test("Pick a rotated paper format, return home and resume", async ({
  page: p,
}) => {
  await click(p, "All sizes");
  await expect(p.locator(".formatList button")).toHaveCount(23);
  await click(p, "Rotate");
  await click(p, "A4");
  await expect(button(p, "3508 × 2480 px")).toBeVisible();
  await click(p, "Home");
  await click(p, "Resume Untitled design");
  await expect(button(p, "3508 × 2480 px")).toBeVisible();
  await click(p, "Download");
  await click(p, "PDF");
  const pdf = (await download(p, "Download PDF")).toString("latin1");
  expect(pdf).toMatch(/MediaBox\s*\[0.? 0.? 841\.8\d+ 595\.2/);
});
test("Search templates, edit a flowchart and keep legacy data", async ({
  page: p,
}) => {
  await p.getByRole("searchbox").fill("decision");
  await click(p, "Create Decision tree");
  const d = await save(p);
  expect(d.pages[0].json.objects.some((o: any) => o.text === "Approved?")).toBe(
    true,
  );
  d.suite.recipes = [
    {
      name: "Legacy example",
      author: "Local",
      version: 1,
      steps: ["Contrast"],
    },
  ];
  d.suite.notes = [{ title: "Original notes", content: "My work" }];
  d.mode = "Notebook";
  d.pages[0].speaker = "Notes";
  await reopen(p, d);
  const copy = await save(p);
  expect(copy.suite.recipes).toEqual(d.suite.recipes);
  expect(copy.suite.notes).toEqual(d.suite.notes);
  expect(copy.pages[0].speaker).toBe("Notes");
  expect(copy.mode).toBe("Design");
});
test("Hollow shapes have transparent centres and editable outlines after reopen", async ({
  page: p,
}) => {
  await click(p, "X post");
  await click(p, "Elements");
  const circle = p.getByTitle("Circle", { exact: true });
  const box = await circle.boundingBox();
  await click(p, "Hollow");
  expect(await circle.boundingBox()).toEqual(box);
  await p.getByLabel(/Outline width/).fill("7");
  await p.getByTitle("Heart", { exact: true }).click();
  await click(p, "Outline colour");
  await click(p.locator(".popup"), "Dash");
  await p.keyboard.press("Escape");
  const d = await save(p);
  expect(d.pages[0].json.objects[0]).toMatchObject({
    fill: null,
    stroke: "#000000",
    strokeWidth: 7,
    strokeDashArray: [21, 10.5],
  });
  await reopen(p, d);
  await click(p, "Layers");
  await p.locator(".layer button.grow").first().click();
  await click(p, "Outline colour");
  await click(p.locator(".popup"), "Solid");
  await p.keyboard.press("Escape");
  const o = (await save(p)).pages[0].json.objects[0];
  expect(o.fill).toEqual("#000000");
  expect(o.strokeWidth).toBe(0);
});
test("Shape paint menu stays in place and dashes track the outline width", async ({
  page: p,
}) => {
  await click(p, "X post");
  await click(p, "Rectangle (R)");
  await click(p, "Fill colour");
  const popup = p.locator(".popup");
  const bounds = await popup.boundingBox();
  await click(popup, "Hollow");
  expect(await popup.boundingBox()).toEqual(bounds);
  await click(popup, "Both");
  expect(await popup.boundingBox()).toEqual(bounds);
  await click(popup, "Dash");
  await popup.getByLabel(/^Outline width/).fill("6");
  await p.keyboard.press("Escape");
  expect((await save(p)).pages[0].json.objects[0]).toMatchObject({
    stroke: "#000000",
    strokeWidth: 6,
    strokeDashArray: [18, 9],
  });
});
test("Shift straightens a curved pen gesture from the start", async ({
  page: p,
}) => {
  await click(p, "X post");
  await click(p, "Draw");
  await click(p, "Pen");
  await p.getByRole("checkbox", { name: "Straighten near-lines" }).uncheck();
  const b = (await p.locator(".upper-canvas").boundingBox())!;
  await p.mouse.move(b.x + 50, b.y + 50);
  await p.mouse.down();
  await p.mouse.move(b.x + 145, b.y + 182, { steps: 9 });
  await p.keyboard.down("Shift");
  await p.mouse.move(b.x + 375, b.y + 50, { steps: 8 });
  await p.mouse.up();
  await p.keyboard.up("Shift");
  const brush = (await save(p)).pages[0].json.objects[0];
  expect(brush.fill).toMatch(/^(#000000|rgba?\(0,0,0[,)]|black)/);
  const points = brush.ink.points;
  expect(points).toHaveLength(2);
  expect(points[0][1]).toBeCloseTo(points[1][1]);
  expect(points[0][0]).toBeLessThan(points[1][0]);
});
test("Scroll between pages, reorder, lock, exclude and export", async ({
  page: p,
}) => {
  await click(p, "Create Product launch");
  await click(p, "Add page");
  await p.getByLabel("Page 2 title").fill("Finish");
  await p.getByLabel("Page 2 title").press("Enter");
  await click(active(p), "Lock page");
  await expect(p.locator(".barArea")).toHaveCount(0);
  await click(active(p), "Unlock page");
  await click(active(p), "Move page up");
  await expect(active(p).getByLabel("Page 1 title")).toHaveValue("Finish");
  await click(active(p), "Hide page from export");
  await p.locator(".workspace").evaluate((e) => e.scrollTo(0, e.scrollHeight));
  await expect(active(p).getByLabel("Page 2 title")).toHaveValue(
    "Product launch",
  );
  await click(active(p), "Duplicate page");
  await expect(p.locator(".sheet")).toHaveCount(3);
  await click(active(p), "Delete page");
  await expect(p.locator(".sheet")).toHaveCount(2);
  await click(p, "Download");
  await click(p, "PDF");
  const pdf = await download(p, "Download PDF");
  expect(pdf.toString("latin1").match(/\/Type \/Page\b/g)).toHaveLength(1);
  const d = await save(p);
  expect(d.pages[0]).toMatchObject({ hidden: true, name: "Finish" });
});
test("Charts accept spreadsheets, switch type, customise and reopen", async ({
  page: p,
}) => {
  await click(p, "X post");
  await click(p, "Charts");
  const cards = p.locator(".chartCard img");
  await expect(cards).toHaveCount(33);
  expect(
    await cards.evaluateAll((imgs) =>
      imgs.every((i) => (i as HTMLImageElement).naturalWidth > 0),
    ),
  ).toBe(true);
  await click(p, "Start with data");
  await p
    .locator(".chartTable td input")
    .first()
    .evaluate((el) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData(
        "text/plain",
        "Team\tSales\tExpenses\nNorth\t220\t43\nWest\t140\t66\nSouth\t300\t99",
      );
      el.dispatchEvent(
        new ClipboardEvent("paste", { clipboardData, bubbles: true }),
      );
    });
  await expect(p.getByLabel("Chart type")).toHaveValue("Grouped");
  await click(p, "Customise");
  await p.getByLabel("Chart title").fill("Regional totals");
  await click(p, "Dark");
  await click(p, "Palette 2");
  await click(p, "Add chart");
  const d = await save(p);
  const g = d.pages[0].json.objects[0];
  expect(g.chart).toMatchObject({
    kind: "Grouped",
    names: ["Team", "Sales", "Expenses"],
    background: "Dark",
    title: "Regional totals",
    palette: 1,
  });
  expect(g.objects.some((o: any) => o.text === "Regional totals")).toBe(true);
  await reopen(p, d);
  await click(p, "Layers");
  await p.locator(".layer button.grow").first().click();
  await click(p, "Edit chart");
  await expect(p.getByLabel("Expenses 2")).toHaveValue("66");
  await p.getByLabel("Chart type").selectOption("Multi-line");
  await click(p, "Update chart");
  const reloaded = await save(p);
  expect(reloaded.pages[0].json.objects[0].uid).toBe(g.uid);
  expect(reloaded.pages[0].json.objects[0].chart.kind).toBe("Multi-line");
});
test("Phone can open a template, add a page and insert shapes", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 390, height: 844 });
  await expect(button(p, "Instagram post")).toBeInViewport();
  await click(p, "Create Product launch");
  await click(p, "Add page");
  await click(p, "Elements");
  const circle = p.getByTitle("Circle", { exact: true });
  const box = await circle.boundingBox();
  await click(p, "Hollow");
  expect(await circle.boundingBox()).toEqual(box);
  await p.getByTitle("Circle", { exact: true }).click();
  await expect(button(p, "Outline colour")).toBeInViewport();
  await click(p, "Download");
  await expect(button(p, "Download PNG")).toBeInViewport();
});
test("Drag page thumbnails after reopening a mixed-size design", async ({
  page: p,
}) => {
  await click(p, "Create Fieldwork");
  await click(p, "Add page");
  await click(p, "Resize");
  await p.locator(".presets button").filter({ hasText: /^A5/ }).click();
  await click(p, "Resize page");
  const data = await save(p);
  await reopen(p, data);
  await p.locator("footer button").filter({ hasText: "Pages" }).click();
  const tiles = p.locator(".film button[draggable]");
  await expect(tiles.locator("img")).toHaveCount(2);
  await tiles.first().dragTo(tiles.last());
  await expect(tiles.last()).toContainText("Fieldwork");
  await click(p, "Undo (⌘Z)");
  await expect(tiles.first()).toContainText("Fieldwork");
  await tiles.first().click();
  await expect(active(p).getByLabel("Page 1 title")).toHaveValue("Fieldwork");
  const width = await p
    .locator(".sheet.inactive .pagePreview")
    .evaluate((el) => el.clientWidth);
  expect(width).toBeLessThan(650);
});

test("Black defaults apply to quick shapes, shortcuts, elements and icons", async ({
  page: p,
}) => {
  await click(p, "X post");
  await click(p, "Rectangle (R)");
  await p.keyboard.press("o");
  await p.keyboard.press("l");
  await click(p, "Elements");
  await expect(p.locator(".shapes button")).toHaveCount(300);
  await p.getByTitle("Kite", { exact: true }).click();
  await click(p, "Icons");
  await click(p, "Nature");
  await p.getByLabel("Icon weight").fill("2.5");
  await p.getByPlaceholder(/Search .*icons/).fill("book-open");
  await p.getByTitle("book-open", { exact: true }).click();
  const d = (await save(p)).pages[0].json;
  expect(d.background).toBe("#ffffff");
  expect(d.objects.slice(0, -1).map((o: any) => o.fill)).toEqual(
    Array(4).fill("#000000"),
  );
  expect(d.objects.at(-1)).toMatchObject({
    stroke: "#000000",
    strokeWidth: 2.5,
    symbol: true,
  });
});
test("White templates and all chart presets keep the page white", async ({
  page: p,
}) => {
  test.setTimeout(70000);
  const names = await p
    .locator(".gallery button")
    .evaluateAll((buttons) =>
      buttons.map((b) => b.getAttribute("aria-label")!),
    );
  expect(names).toHaveLength(30);
  for (const name of names) {
    await click(p, name);
    await expect(p.locator(".upper-canvas")).toBeVisible();
    await expect
      .poll(
        () =>
          p.locator(".lower-canvas").evaluate((canvas: HTMLCanvasElement) => {
            const c = canvas.getContext("2d")!;
            const rgb = c.getImageData(0, 0, canvas.width, canvas.height).data;
            let white = 0;
            for (let i = 0; i < rgb.length; i += 4)
              if (
                rgb[i] === 255 &&
                rgb[i + 1] === 255 &&
                rgb[i + 2] === 255 &&
                rgb[i + 3] === 255
              )
                white++;
            return (4 * white) / rgb.length;
          }),
        { message: name },
      )
      .toBeGreaterThan(0.14);
    await click(p, "Home");
  }
  await click(p, "X post");
  await click(p, "Charts");
  const kinds = await p.locator(".chartCard").allInnerTexts();
  expect(kinds).toHaveLength(33);
  for (const kind of kinds) {
    await click(p, kind);
    await expect(p.getByLabel("Chart type")).toHaveValue(kind);
    await click(p, "Browse charts");
  }
  const d = await save(p);
  const charts = d.pages[0].json.objects;
  expect(charts.map((o: any) => o.chart.kind)).toEqual(kinds);
  for (const chart of charts)
    expect(chart.objects[0].fill, chart.chart.kind).toEqual("#ffffff");
  await reopen(p, d);
  await click(p, "Layers");
  await expect(p.locator(".layer")).toHaveCount(33);
});
test("Repeat watermark, adjust spacing, reopen and switch to a single mark", async ({
  page: p,
}) => {
  await click(p, "X post");
  await click(p, "Watermark");
  await expect(button(p, "Skills")).toHaveCount(0);
  await p.getByLabel("Watermark text").fill("© Example");
  await click(p, "Repeat");
  await p.getByLabel(/^Angle/).fill("-39");
  await p.getByLabel(/^Spacing/).fill("8");
  await p.getByLabel(/^Opacity/).fill("24");
  await click(p, "Add watermark");
  const first = await save(p);
  const marks = first.pages[0].json.objects;
  expect(marks).toHaveLength(1);
  expect(marks[0]).toMatchObject({
    role: "watermark",
    opacity: 0.24,
    watermark: { tiled: true, stagger: true, angle: -39, spacing: 8 },
  });
  expect(marks[0].objects.length).toBeGreaterThan(10);
  expect(
    marks[0].objects.every(
      (o: any) => o.text === "© Example" && o.angle === -39,
    ),
  ).toBe(true);
  await p.getByLabel(/^Spacing/).fill("38");
  await click(p, "Update watermark");
  const sparse = (await save(p)).pages[0].json.objects;
  expect(sparse).toHaveLength(1);
  expect(sparse[0].objects.length).toBeLessThan(marks[0].objects.length);
  await reopen(p, first);
  await expect(p.getByLabel(/^Angle/)).toHaveValue("-39");
  await click(p, "Single");
  await click(p, "Centre");
  await click(p, "Update watermark");
  const single = (await save(p)).pages[0].json.objects;
  expect(single).toHaveLength(1);
  expect(single[0]).toMatchObject({
    text: "© Example",
    left: 800,
    top: 450,
    angle: 0,
    role: "watermark",
  });
});
test("Watermark a batch of PNGs without modifying the original pages", async ({
  page: p,
}) => {
  await click(p, "X post");
  await click(p, "Add page");
  await click(p, "Watermark");
  await p.getByLabel("Upload logo").setInputFiles({
    name: "logo.png",
    mimeType: "image/png",
    buffer: await readFile("public/icon192.png"),
  });
  await expect(button(p, "Use text")).toBeVisible();
  await click(p, "Repeat");
  await p.getByLabel("All pages", { exact: true }).check();
  await p.getByLabel("Export only").check();
  const { unzipSync } = await import("fflate");
  const files = unzipSync(await download(p, "Export marked PNGs"));
  expect(Object.keys(files)).toEqual(["Page-1.png", "Page-2.png"]);
  expect(files["Page-1.png"].length).toBeGreaterThan(20000);
  const pages = (await save(p)).pages;
  expect(pages.every((pg: any) => !pg.json.objects.length)).toBe(true);
  await p.getByLabel("Export only").uncheck();
  await click(p, "Add watermark");
  const marked = await save(p);
  const ref = marked.pages[0].json.objects[0].watermark.logo.__auroraAsset;
  expect(marked.assets[ref]).toMatch(/^data:image\/png/);
  expect(
    marked.pages.every(
      (pg: any) => pg.json.objects[0].watermark.logo.__auroraAsset === ref,
    ),
  ).toBe(true);
  await reopen(p, marked);
  await expect(button(p, "Use text")).toBeVisible();
  await p.getByLabel("All pages", { exact: true }).check();
  await click(p, "Remove from all pages");
  const cleared = await save(p);
  expect(cleared.pages.every((pg: any) => !pg.json.objects.length)).toBe(true);
});

test("Batch watermarks skip locked and hidden pages and undo together", async ({
  page: p,
}) => {
  await click(p, "Create Product launch");
  const d = await save(p);
  const source = d.pages[0];
  d.pages = [
    source,
    { ...source, id: "hidden", hidden: true },
    { ...source, id: "locked", locked: true },
    { ...source, id: "last" },
  ];
  await reopen(p, d);
  await click(p, "Watermark");
  await p.getByLabel("All pages", { exact: true }).check();
  await click(p, "Repeat");
  await click(p, "Add watermark");
  const result = await save(p);
  const layers = (pg: any) => pg.json.objects;
  expect(
    result.pages.map(
      (pg: any) => layers(pg).filter((o: any) => o.role === "watermark").length,
    ),
  ).toEqual([1, 0, 0, 1]);
  expect(layers(result.pages[3]).slice(0, -1)).toEqual(layers(source));
  await click(p, "Undo (⌘Z)");
  const undo = await save(p);
  for (const page of undo.pages)
    expect(layers(page)).toHaveLength(layers(source).length);
});

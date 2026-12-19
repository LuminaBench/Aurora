import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { unzipSync } from "fflate";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const click = (p: Page, name: string) => button(p, name).click();
const ready = (p: Page) => expect(p.locator(".busy")).toHaveCount(0);
const errors = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page: p }) => {
  errors.set(p, []);
  p.on("pageerror", (e) => errors.get(p)!.push(e.message));
  await p.goto("./");
  await click(p, "X post");
  await ready(p);
});
test.afterEach(({ page: p }) => expect(errors.get(p)).toEqual([]));
async function download(p: Page, action: string) {
  const d = p.waitForEvent("download");
  await click(p, action);
  return readFile(await (await d).path());
}
async function save(p: Page) {
  await click(p, "File");
  return JSON.parse((await download(p, "Save project")).toString());
}
async function open(p: Page, data: any) {
  await p
    .locator("input[accept*=aurora]")
    .last()
    .setInputFiles({
      name: "test.aurora",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(data)),
    });
  await ready(p);
  await expect(p.locator(".toast")).not.toHaveText(/Unsupported|Invalid/);
}
test("Guide rulers place, snap, persist, lock and remove at fit zoom", async ({
  page: p,
}) => {
  await click(p, "File");
  await click(p, "Layout guides");
  await click(p, "Thirds");
  await click(p, "Apply guides");
  await expect(p.locator(".paper .gridLine")).toHaveCount(4);
  const box = (await p.locator(".upper-canvas").boundingBox())!;
  const x = Math.round(box.x + box.width * 0.21),
    y = box.y + box.height / 2;
  await p.mouse.move(box.x - 9, y);
  await p.mouse.down();
  await p.mouse.move(x, y, { steps: 6 });
  await p.mouse.up();
  const pin = p.locator(".guidePin");
  await expect(pin).toHaveCount(1);
  await click(p, "Rectangle (R)");
  await p.mouse.move(box.x + box.width / 2, y);
  await p.mouse.down();
  await p.mouse.move(x + 3, y, { steps: 6 });
  await expect(p.locator(".guide.v")).toBeVisible();
  await p.mouse.up();
  const data = await save(p),
    pg = data.pages[0];
  expect(pg.json.objects[0].left).toBeCloseTo(pg.layout.x[0] * pg.w);
  await click(p, "Undo (⌘Z)");
  await open(p, data);
  await expect(pin).toHaveCount(1);
  await p.keyboard.press("Shift+r");
  await expect(pin).toHaveCount(0);
  await p.keyboard.press("Shift+r");
  await click(p, "Layout guides");
  await p.getByLabel("Lock guides").check();
  await click(p, "Apply guides");
  await expect(pin).toBeDisabled();
  await click(p, "Undo (⌘Z)");
  await expect(pin).toBeEnabled();
  await pin.press("Delete");
  await expect(pin).toHaveCount(0);
  expect((await save(p)).pages[0].json.objects).toHaveLength(1);
});
test("Right click selects behind, copies formatting, and pastes layers where clicked", async ({
  page: p,
}) => {
  await click(p, "Rectangle (R)");
  await click(p, "Brand");
  await click(p, "Apply Accent");
  await click(p, "Collapse panel");
  await p.keyboard.press("o");
  const canvas = p.locator(".upper-canvas");
  const menu = (name: string) =>
    p.getByRole("menuitem", { name, exact: true }).click();
  const right = () => canvas.click({ button: "right" });
  await right();
  await menu("Select behind");
  await right();
  await menu("Copy style");
  await right();
  await menu("Select behind");
  await right();
  await menu("Paste style");
  await ready(p);
  const data = await save(p);
  expect(data.pages[0].json.objects.map((o: any) => o.fill)).toEqual([
    "#7049db",
    "#7049db",
  ]);
  await right();
  await menu("Copy");
  await canvas.click({ position: { x: 100, y: 80 }, button: "right" });
  await menu("Paste here");
  await ready(p);
  const copy = (await save(p)).pages[0].json.objects;
  expect(copy).toHaveLength(3);
  expect(copy[2].left).toBeLessThan(300);
  await right();
  await menu("Delete");
  expect((await save(p)).pages[0].json.objects).toHaveLength(2);
});
test("A kit with a logo can travel between designs and undo restores the previous kit", async ({
  page: p,
}) => {
  await click(p, "Brand");
  await p.getByLabel("Upload brand logo").first().setInputFiles("preview.png");
  await ready(p);
  await expect(button(p, "Insert preview")).toBeVisible();
  const buffer = await download(p, "Save brand kit");
  await click(p, "Remove preview");
  await expect(button(p, "Insert preview")).toHaveCount(0);
  await p.getByLabel("Brand kit file").setInputFiles({
    name: "test.brand.json",
    mimeType: "application/json",
    buffer,
  });
  await ready(p);
  await expect(button(p, "Insert preview")).toBeVisible();
  await click(p, "Undo (⌘Z)");
  await expect(button(p, "Insert preview")).toHaveCount(0);
  await click(p, "Redo (⇧⌘Z)");
  await ready(p);
  await click(p, "Insert preview");
  await ready(p);
  const data = await save(p);
  expect(data.assets).toHaveLength(1);
  expect(data.suite.brand.logos[0].name).toBe("preview");
  await open(p, data);
  await expect(button(p, "Insert preview")).toBeVisible();
});
test("Frame grids fill together, crop separately and survive project round trip", async ({
  page: p,
}) => {
  await click(p, "Frames");
  await click(p, "Add 2 Columns collage (2 frames)");
  await p
    .getByLabel("Place photo in frame")
    .setInputFiles(["preview.png", "preview.png"]);
  await ready(p);
  const filled = await save(p);
  expect(
    filled.pages[0].json.objects.map((o: any) => o.photoFrame.state),
  ).toEqual(["filled", "filled"]);
  expect(filled.assets).toHaveLength(1);
  await click(p, "Undo (⌘Z)");
  await ready(p);
  expect(
    (await save(p)).pages[0].json.objects.map((o: any) => o.photoFrame.state),
  ).toEqual(["empty", "empty"]);
  await open(p, filled);
  const el = p.locator(".upper-canvas"),
    b = (await el.boundingBox())!;
  await el.click({ position: { x: b.width * 0.25, y: b.height * 0.5 } });
  await expect(button(p, "Edit frame")).toBeVisible();
  await click(p, "Change frame shape to Circle");
  await p
    .locator(".framesPanel-inspector input[type=range]")
    .first()
    .fill("175");
  const groups = (await save(p)).pages[0].json.objects;
  expect(groups[0].photoFrame).toMatchObject({ shape: "Circle", zoom: 1.75 });
  expect(groups[0].uid).toBe(filled.pages[0].json.objects[0].uid);
  expect(groups[1].photoFrame.zoom).toBe(1);
  await p.keyboard.press("Delete");
  expect((await save(p)).pages[0].json.objects).toHaveLength(1);
});
test("Bulk text replacement preserves original, handles CSV quoting and exports page ranges", async ({
  page: p,
}) => {
  await click(p, "Add text (T)");
  await p.keyboard.type("Hello {{Name}}");
  await p.keyboard.press("Escape");
  await click(p, "File");
  await click(p, "Bulk create");
  await p
    .getByLabel("CSV or TSV data")
    .fill('Name,Place\n"River, Lee",Bath\n"Kim ""K""",Seattle');
  await click(p, "Generate 2 pages");
  await ready(p);
  const data = await save(p);
  expect(data.pages.map((v: any) => v.json.objects[0].text)).toEqual([
    "Hello {{Name}}",
    "Hello River, Lee",
    'Hello Kim "K"',
  ]);
  expect(new Set(data.pages.map((v: any) => v.json.objects[0].uid)).size).toBe(
    3,
  );
  await click(p, "Download");
  await p.getByLabel("Page range", { exact: true }).fill("2-7");
  await expect(p.locator("dialog button.primary")).toBeDisabled();
  await p.getByLabel("Page range", { exact: true }).fill("2-3");
  const files = unzipSync(await download(p, "Download ZIP"));
  expect(Object.keys(files)).toHaveLength(2);
  for (const [key, b] of Object.entries(files)) {
    expect(key).toMatch(/^00[23].*\.png$/);
    expect(Buffer.from(b).readUInt32BE(16)).toBe(1600);
  }
  await click(p, "Undo (⌘Z)");
  await ready(p);
  await expect(p.locator(".sheet")).toHaveCount(1);
});
test("Paste spreadsheet cells, edit a table after reopening, and undo the update", async ({
  page: p,
}) => {
  await click(p, "Elements");
  await click(p, "Tables");
  await p.getByLabel("Row 1 column 1").evaluate((el) => {
    const data = new DataTransfer();
    data.setData("text/plain", "Year\tScore\n2025\t14\n2026\t27");
    el.dispatchEvent(
      new ClipboardEvent("paste", {
        bubbles: true,
        cancelable: true,
        clipboardData: data,
      }),
    );
  });
  await expect(p.getByLabel("Row 3 column 2")).toHaveValue("27");
  await click(p, "Indigo");
  await click(p, "Insert table");
  await ready(p);
  const saved = await save(p),
    original = saved.pages[0].json.objects[0];
  expect(original.tableData.colors.headerBg).toBe("#4c35b5");
  await open(p, saved);
  await click(p, "Collapse panel");
  await p.locator(".upper-canvas").click();
  await click(p, "Edit table");
  await click(p, "Add row");
  await p.getByLabel("Row 4 column 1").fill("2027");
  await click(p, "Update table");
  await ready(p);
  const after = (await save(p)).pages[0].json.objects;
  expect(after).toHaveLength(1);
  expect(after[0].uid).toBe(original.uid);
  expect(after[0].tableData.rows[3]).toEqual(["2027", ""]);
  await click(p, "Undo (⌘Z)");
  await ready(p);
  expect((await save(p)).pages[0].json.objects[0].tableData.rows).toHaveLength(
    3,
  );
});
test("Batch template maps headers and downloads just generated pages", async ({
  page: p,
}) => {
  await click(p, "Home");
  await click(p, "Batch");
  await click(p, "Create Assembly pass");
  await click(p, "Bulk create");
  await click(p, "Example");
  await click(p, "Generate 4 pages");
  await ready(p);
  await click(p, "Download batch (4)");
  await expect(p.getByLabel("Page range", { exact: true })).toHaveValue(
    "2,3,4,5",
  );
  await click(p, "SVG");
  const files = Object.values(unzipSync(await download(p, "Download ZIP")));
  expect(files).toHaveLength(4);
  const text = await p.evaluate(
    (xml) =>
      Array.from(
        new DOMParser()
          .parseFromString(xml, "image/svg+xml")
          .querySelectorAll("text"),
        (t) => t.textContent,
      ),
    Buffer.from(files[0]).toString("utf8"),
  );
  expect(text).toContain("Maya Lin");
  expect(text).not.toContain("Elena Reyes");
  const data = await save(p);
  expect(
    data.pages[0].json.objects.some((o: any) => o.text === "Elena Reyes"),
  ).toBe(true);
});
test("Style painter changes the clicked shape and alignment targets the selection", async ({
  page: p,
}) => {
  await click(p, "Rectangle (R)");
  await click(p, "Brand");
  await click(p, "Apply Highlight");
  await click(p, "Collapse panel");
  const canvas = p.locator(".upper-canvas"),
    b = (await canvas.boundingBox())!;
  const cx = b.x + b.width / 2,
    cy = b.y + b.height / 2;
  await p.mouse.move(cx, cy);
  await p.mouse.down();
  await p.mouse.move(cx - 200, cy - 90, { steps: 7 });
  await p.mouse.up();
  await p.keyboard.press("o");
  await p.mouse.click(cx - 200, cy - 90);
  await click(p, "Copy style");
  await p.mouse.click(cx, cy);
  const before = (await save(p)).pages[0].json.objects;
  expect(before[1].fill).toBe("#20ca89");
  await p.keyboard.press("Control+a");
  await click(p, "Position");
  await click(p, "Middle");
  await p.keyboard.press("Escape");
  const after = (await save(p)).pages[0].json.objects;
  expect(after[0].top).toBeCloseTo(after[1].top);
  expect(after[0].top).toBeLessThan(449);
  expect(after[1].left).toBeCloseTo(before[1].left);
});
test("File drop targets a masked photo frame without creating an extra image", async ({
  page: p,
}) => {
  await click(p, "Frames");
  await click(p, "Add Star frame");
  const image = (await readFile("preview.png")).toString("base64");
  await p.locator(".upper-canvas").evaluate((canvas, base64) => {
    const b = canvas.getBoundingClientRect();
    const dt = new DataTransfer();
    dt.items.add(
      new File(
        [Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))],
        "test.png",
        { type: "image/png" },
      ),
    );
    canvas.dispatchEvent(
      new DragEvent("drop", {
        clientX: b.x + b.width / 2,
        clientY: b.y + b.height / 2,
        dataTransfer: dt,
        bubbles: true,
        cancelable: true,
      }),
    );
  }, image);
  await ready(p);
  const objects = (await save(p)).pages[0].json.objects;
  expect(objects).toHaveLength(1);
  expect(objects[0].photoFrame.state).toBe("filled");
});
test("Effects keep text editable, copy cleanly and reopen", async ({
  page: p,
}) => {
  await click(p, "Add text (T)");
  await p.keyboard.type("Hello");
  await p.keyboard.press("Escape");
  await click(p, "Text effects");
  const bounds = await p.locator(".popup").boundingBox();
  for (const name of ["Outline", "Highlight", "Shadow", "Glow"]) {
    await click(p, name);
    expect(await p.locator(".popup").boundingBox()).toEqual(bounds);
  }
  await p.getByLabel("Effect size").fill("76");
  await p.keyboard.press("Escape");
  await p.keyboard.press("Control+Alt+c");
  await p.keyboard.press("t");
  await p.keyboard.type("World");
  await p.keyboard.press("Escape");
  await p.keyboard.press("Control+Alt+v");
  await ready(p);
  const d = await save(p);
  expect(d.pages[0].json.objects.map((o: any) => o.text)).toEqual([
    "Hello",
    "World",
  ]);
  expect(d.pages[0].json.objects[1].typeEffect).toMatchObject({
    name: "Glow",
    amount: 76,
  });
  await open(p, d);
  await p.locator(".upper-canvas").click();
  await click(p, "Text effects");
  await expect(button(p, "Glow")).toHaveAttribute("aria-pressed", "true");
  await click(p, "None");
  await p.keyboard.press("Escape");
  expect((await save(p)).pages[0].json.objects[1].shadow).toBeFalsy();
});
test("Photo filters survive crop and adjustments without flattening the original", async ({
  page: p,
}) => {
  await p.locator("input[type=file]").first().setInputFiles("preview.png");
  await ready(p);
  await click(p, "Adjust image");
  await click(p, "Mono filter");
  await p.getByLabel("Filter strength").fill("48");
  await p.getByLabel("Brightness").fill("13");
  await p.keyboard.press("Escape");
  const d = await save(p);
  expect(d.pages[0].json.objects[0].filters.at(-1).type).toBe("ColorMatrix");
  await open(p, d);
  await p.locator(".upper-canvas").click();
  await click(p, "Adjust image");
  await expect(p.getByLabel("Filter strength")).toHaveValue("48");
  await click(p, "Original filter");
  await p.keyboard.press("Escape");
  const after = await save(p);
  expect(after.assets).toEqual(d.assets);
  expect(after.pages[0].json.objects[0].filters[0].brightness).toBeCloseTo(
    0.13,
  );
  expect(after.pages[0].json.objects[0].filters).toHaveLength(4);
});
test("Mobile sidebar actions are usable and keep the page width fixed", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 375, height: 740 });
  await click(p, "Light mode");
  for (const tab of ["Frames", "Brand", "Elements", "Bulk create"]) {
    if (tab === "Bulk create") await click(p, "File");
    await click(p, tab);
    if (tab === "Elements") await click(p, "Tables");
    const sidebar = p.locator("aside .panel");
    expect(
      await sidebar.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBe(0);
    await click(p, "Collapse panel");
  }
  await click(p, "Frames");
  await click(p, "Add Circle frame");
  await expect(button(p, "Edit frame")).toBeInViewport();
  await click(p, "Edit frame");
  await expect(p.getByText("Place a photo")).toBeInViewport();
});

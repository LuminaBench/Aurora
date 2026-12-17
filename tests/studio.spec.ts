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
  d.suite.notes = [{ title: "Original notes", content: "My work" }];
  d.mode = "Notebook";
  d.pages[0].speaker = "Notes";
  await reopen(p, d);
  const copy = await save(p);
  expect(copy.suite.notes).toEqual(d.suite.notes);
  expect(copy.pages[0].speaker).toBe("Notes");
  expect(copy.mode).toBe("Design");
});
test("Hollow shapes have transparent centres and editable outlines after reopen", async ({
  page: p,
}) => {
  await click(p, "X post");
  await click(p, "Elements");
  await click(p, "Hollow");
  await p.getByLabel(/Outline width/).fill("7");
  await p.getByTitle("Heart", { exact: true }).click();
  await click(p, "Outline colour");
  await click(p.locator(".popup"), "Dash");
  await p.keyboard.press("Escape");
  const d = await save(p);
  expect(d.pages[0].json.objects[0]).toMatchObject({
    fill: null,
    stroke: "#9274ff",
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
  expect(o.fill).toEqual("#9274ff");
  expect(o.strokeWidth).toBe(0);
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
  const points = (await save(p)).pages[0].json.objects[0].ink.points;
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
  await expect(cards).toHaveCount(19);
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
  await click(p, "Hollow");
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

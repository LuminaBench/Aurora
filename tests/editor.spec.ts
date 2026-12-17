import { test, expect, Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
const errors = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  errors.set(page, []);
  page.on("pageerror", (err) => errors.get(page)!.push(err.message));
  await page.goto("./");
  await expect(page.locator(".thumb img").first()).toBeVisible({
    timeout: 12000,
  });
  await click(page, "Create Afterglow");
  await page.locator(".upper-canvas").waitFor();
  await click(page, "Templates");
  await expect(page.locator(".busy")).toHaveCount(0);
});
test.afterEach(async ({ page }) => expect(errors.get(page)).toEqual([]));
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const click = (p: Page, name: string) => button(p, name).click();
async function blank(p: Page) {
  await click(p, "File");
  await click(p, "New design");
  await click(p, "Create design");
  await expect(p.locator(".busy")).toHaveCount(0);
}
async function save(p: Page) {
  const download = p.waitForEvent("download", { timeout: 5000 });
  await click(p, "File");
  await click(p, "Save project");
  const path = await (await download).path();
  return { path, data: JSON.parse(await readFile(path, "utf8")) };
}
async function open(p: Page, path: string) {
  await p
    .locator("input[accept*=aurora]")
    .last()
    .setInputFiles({
      name: "project.aurora",
      mimeType: "application/json",
      buffer: await readFile(path),
    });
  await expect(p.locator(".busy")).toHaveCount(0);
}
test("create and edit, layer grouping, undo, redo, save and reopen", async ({
  page: p,
}) => {
  await blank(p);
  await click(p, "Text");
  await click(p, "Add a heading");
  await p.keyboard.type("Hello Aurora");
  await p.keyboard.press("Escape");
  await click(p, "Elements");
  await p.getByTitle("Heart", { exact: true }).click();
  await p.keyboard.press("Control+a");
  await click(p, "Group");
  await click(p, "Duplicate");
  await click(p, "Undo (⌘Z)");
  await expect(p.locator(".busy")).toHaveCount(0);
  await click(p, "Redo (⇧⌘Z)");
  const saved = await save(p);
  const objects = saved.data.pages[0].json.objects;
  expect(objects.length).toBe(2);
  expect(objects[0].objects[0].text).toBe("Hello Aurora");
  expect(objects[0].left).toBeCloseTo(800);
  await blank(p);
  await open(p, saved.path);
  await click(p, "Layers");
  await expect(p.locator(".layer")).toHaveCount(2);
  await p.locator(".layer button.grow").first().click();
  await click(p, "Ungroup");
  await expect(p.locator(".layer")).toHaveCount(3);
});
test("clipboard PNG, download all formats and exact dimensions", async ({
  page: p,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await click(p, "Copy image");
  await expect(p.getByRole("status")).toContainText("Image copied");
  expect(
    await p.evaluate(async () => {
      const item = (await navigator.clipboard.read())[0];
      const bitmap = await createImageBitmap(await item.getType("image/png"));
      return [bitmap.width, bitmap.height];
    }),
  ).toEqual([1600, 900]);
  for (const fmt of ["PNG", "SVG", "JPG", "PDF"]) {
    await click(p, "Download");
    await click(p, fmt);
    if (fmt === "PNG") await click(p, "2×");
    const dl = p.waitForEvent("download", { timeout: 9000 });
    await click(p, "Download " + fmt);
    const file = await dl,
      bytes = await readFile(await file.path());
    expect(bytes.length).toBeGreaterThan(20000);
    expect(file.suggestedFilename()).toBe("Afterglow." + fmt.toLowerCase());
    if (fmt === "PNG")
      expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([
        3200, 1800,
      ]);
  }
});
test("template, page resize, switch, draw, erase and edit chart", async ({
  page: p,
}) => {
  await click(p, "Apply Flux to this page");
  await click(p, "Resize");
  await p.getByText("Square post").click();
  await click(p, "Resize page");
  await expect(p.getByText("1080 × 1080 px")).toBeVisible();
  await click(p, "Add page");
  await click(p, "Draw");
  const b = (await p.locator(".upper-canvas").boundingBox())!;
  const draw = async () => {
    await p.mouse.move(b.x + 50, b.y + 40);
    await p.mouse.down();
    await p.mouse.move(b.x + 220, b.y + 150, { steps: 14 });
    await p.mouse.up();
  };
  await draw();
  await click(p, "Eraser");
  await draw();
  await click(p, "Layers");
  await expect(p.locator(".layer")).toHaveCount(0);
  await click(p, "Charts");
  await click(p, "Bar");
  await p.getByLabel("Chart type").selectOption("Donut");
  await click(p, "Update chart");
  await click(p, "Previous page");
  await click(p, "Next page");
  const { data } = await save(p);
  expect(data.pages[1].json.objects[0].chart.kind).toBe("Donut");
  expect(data.pages[0].w).toBe(1080);
});
test("image import, filter, crop and reopen including backdrop", async ({
  page: p,
}) => {
  const buf = await p.locator(".paper").screenshot();
  await p
    .locator("input[type=file]")
    .first()
    .setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: buf });
  await click(p, "Adjust image");
  await p.getByLabel("Brightness").fill("20");
  await p.getByLabel("Left", { exact: false }).last().fill("28");
  await p.keyboard.press("Escape");
  const saved = await save(p);
  expect(saved.data.pages[0].json.objects.at(-1).cropX).toBe(28);
  await blank(p);
  await open(p, saved.path);
  await click(p, "Layers");
  await expect(p.locator(".layer")).toHaveCount(7);
});
test("style, copy, paste and project roundtrip", async ({
  page: p,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await blank(p);
  await click(p, "Circle (O)");
  await click(p, "Fill colour");
  await click(p, "Apply gradient");
  await p.keyboard.press("Escape");
  await p.keyboard.press("ControlOrMeta+c");
  await p.keyboard.press("ControlOrMeta+v");
  await click(p, "Layers");
  await expect(p.locator(".layer")).toHaveCount(2);
  await click(p, "Light mode");
  await p.screenshot({ path: "/tmp/aurora-light.png" });
});
test("local MCP creates a real file with editable layers", async ({
  page: p,
}, info) => {
  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
  const { StdioClientTransport } =
    await import("@modelcontextprotocol/sdk/client/stdio.js");
  const client = new Client({ name: "Aurora-test", version: "1" });
  try {
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: ["mcp/server.mjs"],
        env: { HOME: info.outputDir, USERPROFILE: info.outputDir },
      }),
    );
    const response = await client.callTool({
      name: "create_design",
      arguments: {
        title: "Aurora MCP",
        layers: [
          {
            kind: "rectangle",
            color: "#8562ff",
            width: 900,
            height: 390,
            x: 800,
            y: 450,
          },
          {
            kind: "text",
            text: "MCP test",
            font: "DM Sans",
            color: "#ffffff",
            width: 700,
            x: 800,
            y: 450,
          },
        ],
      },
    });
    expect(response.isError).toBeFalsy();
    const path = (response.content as any)[0].text.split("project: ")[1];
    expect(path).toContain(info.outputDir);
    await open(p, path);
    await click(p, "Layers");
    await expect(p.locator(".layer")).toHaveCount(2);
    await p.getByText("MCP test").click();
    await expect(button(p, "Font")).toContainText("DM Sans");
  } finally {
    await client.close();
  }
});
test("icon search, colour, text effects, resize and transparent output", async ({
  page: p,
}) => {
  await blank(p);
  await click(p, "Elements");
  await click(p, "Icons");
  await p.getByPlaceholder(/Search .*icons/).fill("camera");
  await p.getByTitle("camera", { exact: true }).click();
  await click(p, "Icon colour");
  await p.getByTitle("#ff455e").click();
  await p.keyboard.press("Escape");
  await click(p, "Text");
  await click(p, "Add text box");
  await p.keyboard.type("Curved type");
  await p.keyboard.press("Escape");
  await click(p, "Typography");
  await click(p, "Curve text");
  await p.keyboard.press("Escape");
  await click(p, "Resize");
  await p.getByText("Portrait post").click();
  await click(p, "Resize page");
  const { data, path } = await save(p);
  expect(data.pages[0].json.objects[0].stroke).toBe("#ff455e");
  expect(data.pages[0].json.objects[1].path.type).toBe("Path");
  await blank(p);
  await open(p, path);
  await click(p, "Layers");
  await expect(p.locator(".layer")).toHaveCount(2);
  await click(p, "Download");
  await p.getByText("Transparent background").click();
  const dl = p.waitForEvent("download");
  await click(p, "Download PNG");
  const png = await readFile(await (await dl).path());
  expect(png.readUInt32BE(16)).toBe(1080);
  expect(png.readUInt32BE(20)).toBe(1350);
  const alpha = await p.evaluate(
    async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const canvas = document.createElement("canvas"),
        ctx = canvas.getContext("2d")!;
      ctx.drawImage(img, 0, 0);
      return ctx.getImageData(0, 0, 1, 1).data[3];
    },
    "data:image/png;base64," + png.toString("base64"),
  );
  expect(alpha).toBe(0);
});
test("shadows, gradient and font edits survive reopen", async ({ page: p }) => {
  await blank(p);
  await click(p, "Text");
  await click(p, "Add a heading");
  await p.keyboard.type("New design");
  await p.keyboard.press("Escape");
  await click(p, "Font");
  await p.locator(".popup input").fill("Bodoni Moda");
  await p.locator(".popup").getByText("Bodoni Moda", { exact: true }).click();
  await click(p, "Opacity and effects");
  await click(p, "Add shadow");
  await p.keyboard.press("Escape");
  await click(p, "Fill colour");
  await click(p, "Apply gradient");
  await p.keyboard.press("Escape");
  const { path } = await save(p);
  await blank(p);
  await open(p, path);
  await click(p, "Layers");
  await p.getByText("New design", { exact: true }).click();
  await expect(button(p, "Font")).toContainText("Bodoni Moda");
  await click(p, "Opacity and effects");
  await expect(button(p, "Remove shadow")).toBeVisible();
});

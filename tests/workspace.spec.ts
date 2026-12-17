import { test, expect, Page } from "@playwright/test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { readFile } from "node:fs/promises";
import { unzipSync, strFromU8 } from "fflate";
import { jsPDF } from "jspdf";

const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).first();
const click = (p: Page, name: string) => button(p, name).click();
async function select(p: Page, mode: string) {
  await click(p, "Switch workspace");
  await p
    .locator(".switchList button")
    .filter({ hasText: mode })
    .first()
    .click();
}
async function start(p: Page) {
  await p.goto("./");
  await p.locator(".thumb img").first().waitFor();
}
async function file(p: Page, name: string) {
  const download = p.waitForEvent("download", { timeout: 10000 });
  await click(p, name);
  return readFile(await (await download).path());
}
const errors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const list: string[] = [];
  errors.set(page, list);
  page.on("pageerror", (e) => list.push(e.message));
});
test.afterEach(({ page }) => {
  expect(errors.get(page)).toEqual([]);
});
test("Study, review linked board edits, present and reopen a mixed project", async ({
  page: p,
}) => {
  await start(p);
  await select(p, "Notebook");
  await click(p, "Explore Waves & sound");
  await click(p, "Create from section");
  await click(p, "Make cards");
  await click(p, "Show answer");
  await click(p, "1 day");
  await p.keyboard.press("Escape");
  await click(p, "Create from section");
  await click(p, "Map concepts");
  await expect(p.locator(".sticky.Note")).toHaveCount(3);
  await select(p, "Notebook");
  await p.getByLabel("Page title").fill("A revised explanation");
  await select(p, "Board");
  await p.locator(".sticky.Note textarea").first().click();
  await click(p, "Review");
  await click(p, "Update from note");
  await expect(p.locator(".sticky.Note input").first()).toHaveValue(
    "A revised explanation",
  );
  await p.keyboard.press("Escape");
  await click(p, "Build slides");
  await expect(p.locator(".slideList button")).toHaveCount(3);
  await p.getByPlaceholder("Private speaker notes").fill("private-test-313");
  await click(p, "Present");
  await p.keyboard.press("ArrowRight");
  await expect(p.getByAltText("Slide 2")).toBeVisible();
  await p.keyboard.press("Escape");
  await click(p, "PowerPoint");
  const pptx = unzipSync(await file(p, "Export PowerPoint"));
  expect(strFromU8(pptx["ppt/slides/slide1.xml"])).toContain(
    "A revised explanation",
  );
  expect(
    Object.values(pptx).some((b) => strFromU8(b).includes("private-test-313")),
  ).toBe(false);
  await click(p, "HTML");
  const html = (await file(p, "Export HTML")).toString();
  expect(html).not.toContain("private-test-313");
  await select(p, "Notebook");
  p.once("dialog", (d) => d.accept());
  await click(p, "Create from section");
  await click(p, "Create website");
  const web = (await file(p, "Export HTML")).toString();
  expect(web).toContain("A revised explanation");
  expect(web).not.toContain("private-test-313");
  const project = await file(p, "Save project"),
    data = JSON.parse(project.toString());
  expect(data.version).toBe(2);
  expect(data.suite.cards).toHaveLength(3);
  expect(data.suite.notes).toHaveLength(3);
  expect(data.suite.nodes).toHaveLength(4);
  await p.getByLabel("Design name").fill("Temporary title");
  await p
    .locator("input[accept*=aurora]")
    .setInputFiles({
      name: "Study.aurora",
      mimeType: "application/json",
      buffer: project,
    });
  await expect(p.getByLabel("Design name")).toHaveValue(data.title);
  await select(p, "Slides");
  await expect(p.locator(".slideList button")).toHaveCount(3);
});
test("Import a lecture PDF and annotate it with a pen", async ({ page: p }) => {
  await start(p);
  await select(p, "Notebook");
  const pdf = new jsPDF();
  pdf.text("Aurora physics lecture", 20, 20);
  await p
    .locator('input[accept="application/pdf"]')
    .setInputFiles({
      name: "Lecture.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(pdf.output("arraybuffer")),
    });
  await expect(p.getByLabel("Page title")).toHaveValue(
    "Aurora physics lecture",
  );
  const svg = p.locator(".inkSheet svg");
  await svg.waitFor();
  await click(p, "Highlight with pen");
  const b = (await svg.boundingBox())!;
  await p.mouse.move(b.x + 30, b.y + 30);
  await p.mouse.down();
  await p.mouse.move(b.x + 100, b.y + 30, { steps: 8 });
  await p.mouse.up();
  await expect(svg.locator("path")).toHaveCount(1);
  await click(p, "Create from section");
  await click(p, "Map concepts");
  await expect(p.locator(".sticky.Note img")).toBeVisible();
  const buffer = await file(p, "Save project");
  const data = JSON.parse(buffer.toString());
  expect(data.suite.notes[0].drawing.length).toBe(1);
  expect(data.suite.notes[0].composite).toBeDefined();
  await p.getByLabel("Design name").fill("Temporary title");
  await p
    .locator("input[accept*=aurora]")
    .setInputFiles({
      name: "Physics.aurora",
      mimeType: "application/json",
      buffer,
    });
  await expect(p.getByLabel("Design name")).toHaveValue(data.title);
  await select(p, "Notebook");
  await expect(svg.locator("path")).toHaveCount(1);
});
test("Watermark is editable, removable and undoable", async ({ page: p }) => {
  await start(p);
  await click(p, "Skills");
  await p
    .locator(".skillItems button")
    .filter({ hasText: "Watermark" })
    .click();
  await p.getByLabel("Watermark text").fill("Proof mark");
  await click(p, "Add watermark");
  await click(p, "Remove from current page");
  await click(p, "Undo (⌘Z)");
  await click(p, "File");
  const data = JSON.parse((await file(p, "Save project")).toString());
  expect(
    data.pages[0].json.objects.some(
      (o: any) => o.role === "watermark" && o.text === "Proof mark",
    ),
  ).toBeTruthy();
});
test("Motion renders, records video and exports timed markers", async ({
  page: p,
}) => {
  await start(p);
  await select(p, "Motion");
  await p.getByLabel("Duration", { exact: true }).fill("1");
  await click(p, "Caption");
  await click(p, "Cue");
  const cues = JSON.parse(
    (await file(p, "Download sound cue sheet")).toString(),
  );
  expect(cues.events.length).toBe(1);
  const movie = await file(p, "Export video");
  expect(movie.length).toBeGreaterThan(1000);
});
test("Live MCP is opt-in, staged, reversible and page scoped", async ({
  page: p,
}) => {
  const client = new Client({ name: "Aurora integration test", version: "2" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ["mcp/server.mjs"],
    }),
  );
  const tool = async (name: string, args = {}) =>
    (await client.callTool({ name, arguments: args })) as {
      content: { type: string; text: string }[];
      isError: boolean;
    };
  try {
    const link = (await tool("open_workspace")).content[0].text;
    expect(link).toMatch(/^http:\/\/127.0.0.1:/);
    await p.goto(link);
    expect((await tool("read_workspace")).isError).toBe(true);
    await click(p, "Pair with Codex");
    await click(p, "Pair Design");
    await button(p, "Disconnect Codex").waitFor();
    const inspect = async () =>
      JSON.parse((await tool("read_workspace")).content[0].text);
    const { revision } = await inspect();
    expect(
      (await tool("search_icons", { query: "sparkles" })).content[0].text,
    ).toContain("sparkles");
    const res = await tool("propose_edits", {
      revision,
      steps: [
        { action: "icon", icon: "sparkles", x: 230, y: 240 },
        { action: "skill", skill: "Watermark", text: "Proposed stamp" },
        { action: "text", text: "Review this" },
      ],
    });
    expect(res.content[1]?.type, res.content[0].text).toBe("image");
    expect(JSON.stringify(await inspect())).not.toContain("Proposed stamp");
    await click(p, "Apply as one change");
    await expect
      .poll(async () => JSON.stringify(await inspect()))
      .toContain("Proposed stamp");
    expect(
      (
        await tool("propose_edits", {
          revision,
          steps: [{ action: "text", text: "Outdated" }],
        })
      ).isError,
    ).toBe(true);
    await click(p, "Undo (⌘Z)");
    await expect
      .poll(async () => JSON.stringify(await inspect()))
      .not.toContain("Proposed stamp");
    await select(p, "Board");
    await expect
      .poll(async () => (await tool("read_workspace")).isError)
      .toBe(true);
    const second = (await tool("open_workspace")).content[0].text;
    await p.goto(second);
    await select(p, "Notebook");
    await click(p, "Explore Waves & sound");
    await click(p, "Pair with Codex");
    await click(p, "Pair Notebook");
    await button(p, "Disconnect Codex").waitFor();
    const info = await inspect();
    expect(info.content).toContain("cycles");
    expect(JSON.stringify(info)).not.toContain("Amplitude and loudness");
    const cards = await tool("propose_edits", {
      revision: info.revision,
      steps: [
        {
          action: "flashcard",
          title: "What is frequency?",
          text: "Cycles per second.",
        },
      ],
    });
    expect(cards.isError).toBe(false);
    await click(p, "Discard");
    await expect(button(p, "Study cards · 0")).toBeVisible();
    await click(p, "Amplitude and loudness");
    await expect
      .poll(async () => (await tool("read_workspace")).isError)
      .toBe(true);
  } finally {
    await client.close();
  }
});

test("Erase the middle of a stroke and keep two editable pieces", async ({
  page: p,
}) => {
  await start(p);
  await click(p, "Add page");
  await click(p, "Draw");
  const box = (await p.locator(".upper-canvas").boundingBox())!,
    y = box.y + box.height / 2;
  await p.mouse.move(box.x + 80, y);
  await p.mouse.down();
  await p.mouse.move(box.x + box.width - 80, y, { steps: 15 });
  await p.mouse.up();
  await click(p, "Eraser");
  await click(p, "Partial");
  await p.mouse.click(box.x + box.width / 2, y);
  await click(p, "Layers");
  await expect(p.locator(".layer")).toHaveCount(2);
  await click(p, "Undo (⌘Z)");
  await expect(p.locator(".layer")).toHaveCount(1);
});
test("Custom recipes require review and reject unknown commands", async ({
  page: p,
}) => {
  await start(p);
  await click(p, "Skills");
  await p
    .locator(".skillItems button")
    .filter({ hasText: "Custom skills" })
    .click();
  const upload = async (steps: string[]) =>
    p
      .locator('input[accept=".md,.json"]')
      .setInputFiles({
        name: "sample.json",
        mimeType: "application/json",
        buffer: Buffer.from(
          JSON.stringify({ steps, name: "Proofing", version: 1 }),
        ),
      });
  await upload(["Run script"]);
  await expect(p.getByRole("status")).toContainText("Unsupported recipe");
  await expect(p.locator("dialog")).toHaveCount(0);
  await upload(["Watermark"]);
  await click(p, "Add to project");
  await click(p, "Proofing");
  await click(p, "Preview");
  await p.getByAltText("Preview").waitFor();
  await click(p, "Run");
  await click(p, "File");
  const data = JSON.parse((await file(p, "Save project")).toString());
  expect(data.suite.recipes.length).toBe(1);
  expect(data.pages[0].json.objects.at(-1).role).toBe("watermark");
});
test("Local checkpoint can be restored and deleted", async ({ page: p }) => {
  await start(p);
  await click(p, "File");
  await click(p, "Local recovery");
  await p.getByRole("checkbox").check();
  await p.keyboard.press("Escape");
  await p.getByLabel("Design name").fill("Recovery check");
  await expect
    .poll(async () =>
      p.evaluate(
        async () =>
          await new Promise<boolean>((ok) => {
            const open = indexedDB.open("aurora-local-v2");
            open.onsuccess = () => {
              const req = open.result
                .transaction("recovery")
                .objectStore("recovery")
                .get("latest");
              req.onsuccess = () => {
                ok(!!req.result?.includes("Recovery check"));
                open.result.close();
              };
            };
          }),
      ),
    )
    .toBe(true);
  await p.reload();
  await p.locator(".thumb img").first().waitFor();
  await click(p, "File");
  await click(p, "Local recovery");
  await click(p, "Restore copy");
  await expect(p.getByLabel("Design name")).toHaveValue("Recovery check");
  await click(p, "File");
  await click(p, "Local recovery");
  await click(p, "Disable and delete recovery copy");
  await expect(p.getByText("Recovery copy deleted")).toBeVisible();
});
test("Touch sized menus, note controls and video export stay accessible", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto("./");
  await p.locator(".upper-canvas").waitFor();
  await select(p, "Notebook");
  await click(p, "Explore Waves & sound");
  await expect(button(p, "Create from section")).toBeInViewport();
  await select(p, "Motion");
  await expect(button(p, "Export video")).toBeInViewport();
  await select(p, "Board");
  await expect(button(p, "Build slides")).toBeInViewport();
});

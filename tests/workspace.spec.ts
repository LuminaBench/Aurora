import { test, expect, Page } from "@playwright/test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { readFile } from "node:fs/promises";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).first();
const click = (p: Page, name: string) => button(p, name).click();
async function start(p: Page) {
  await p.goto("./");
  await click(p, "Create Afterglow");
  await p.locator(".upper-canvas").waitFor();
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
    await click(p, "X post");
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
        {
          action: "chart",
          chartKind: "Donut",
          chartData: "One,18\nTwo,30",
          x: 1200,
          y: 400,
          width: 540,
        },
        {
          action: "ellipse",
          width: 200,
          height: 180,
          hollow: true,
          lineWidth: 9,
        },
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
    expect(JSON.stringify(await inspect())).toContain("Donut chart");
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
    const again = await inspect();
    await tool("propose_edits", {
      revision: again.revision,
      steps: [{ action: "text", text: "Rejected" }],
    });
    await click(p, "Discard");
    expect(JSON.stringify(await inspect())).not.toContain("Rejected");
    await click(p, "Add page");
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
    p.locator('input[accept=".md,.json"]').setInputFiles({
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
  await click(p, "Create Afterglow");
  await p.locator(".upper-canvas").waitFor();
  await click(p, "File");
  await click(p, "Local recovery");
  await click(p, "Restore copy");
  await expect(p.getByLabel("Design name")).toHaveValue("Recovery check");
  await click(p, "File");
  await click(p, "Local recovery");
  await click(p, "Disable and delete recovery copy");
  await expect(p.getByText("Recovery copy deleted")).toBeVisible();
});

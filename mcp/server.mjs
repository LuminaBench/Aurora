import { registerLive } from "./live.mjs";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

const fonts = Object.keys(
  JSON.parse(
    await readFile(new URL("../src/fonts.json", import.meta.url), "utf8"),
  ),
);
const root = join(homedir(), "Downloads", "Aurora");
const server = new McpServer({ name: "aurora", version: "3.2.0" });
const result = (text) => ({ content: [{ type: "text", text }] });
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const px = z.number().min(1).max(8192);
const layer = z.object({
  kind: z.enum(["text", "rectangle", "ellipse", "triangle"]),
  x: z.number().min(-8192).max(16384).describe("Horizontal centre in pixels"),
  y: z.number().min(-8192).max(16384).describe("Vertical centre in pixels"),
  width: px,
  height: px
    .optional()
    .describe("Ignored for text. Defaults to width for shapes."),
  color: color.default("#000000"),
  opacity: z.number().min(0).max(1).default(1),
  rotation: z.number().min(-360).max(360).default(0),
  hollow: z.boolean().optional().describe("Draw just the outline of a shape"),
  lineWidth: px.optional(),
  cornerRadius: z.number().min(0).max(4096).default(0),
  text: z.string().max(4000).optional(),
  font: z.string().default("Inter"),
  fontSize: z.number().min(1).max(1200).default(64),
  bold: z.boolean().default(false),
  align: z.enum(["left", "center", "right"]).default("center"),
});
server.registerTool(
  "list_fonts",
  {
    description: "List all bundled Aurora font family names.",
    inputSchema: {},
  },
  async () => result(fonts.join(", ")),
);
server.registerTool(
  "create_design",
  {
    description:
      "Create a new editable .aurora project in Downloads/Aurora. Coordinates are centre positions measured from page top left. Layers stack from back to front. Use six-digit hex colours. No existing file is modified.",
    inputSchema: {
      title: z.string().trim().min(1).max(80),
      width: z.number().int().min(16).max(8192).default(1600),
      height: z.number().int().min(16).max(8192).default(900),
      background: color.default("#ffffff"),
      layers: z.array(layer).min(1).max(160),
    },
  },
  async ({ title, width: w, height: h, background, layers }) => {
    const objects = layers.map((l) => {
      const props = {
        left: l.x,
        top: l.y,
        originX: "center",
        originY: "center",
        opacity: l.opacity,
        angle: l.rotation,
        ...(l.hollow && l.kind !== "text"
          ? { fill: null, stroke: l.color, strokeWidth: l.lineWidth || 4 }
          : { fill: l.color, strokeWidth: 0 }),
        width: l.width,
        height: l.height ?? l.width,
      };
      switch (l.kind) {
        case "text":
          if (!l.text || !fonts.includes(l.font))
            throw Error(
              "Text requires content and a bundled font. Use list_fonts.",
            );
          return {
            ...props,
            type: "Textbox",
            text: l.text,
            fontFamily: l.font,
            fontSize: l.fontSize,
            fontWeight: l.bold ? 750 : 400,
            textAlign: l.align,
            styles: [],
          };
        case "ellipse":
          return {
            ...props,
            type: "Ellipse",
            rx: props.width / 2,
            ry: props.height / 2,
          };
        case "rectangle":
          return {
            ...props,
            type: "Rect",
            rx: l.cornerRadius,
            ry: l.cornerRadius,
          };
        case "triangle":
          return { ...props, type: "Triangle" };
      }
    });
    const project = {
      version: 1,
      title,
      index: 0,
      pages: [{ w, h, json: { objects, background } }],
    };
    const name = title.replace(/[^a-z0-9_-]+/gi, "-").slice(0, 48);
    await mkdir(root, { recursive: true });
    const path = join(root, name + "-" + randomUUID().slice(0, 8) + ".aurora");
    await writeFile(path, JSON.stringify(project), { flag: "wx", mode: 0o600 });
    return result(
      "Open this project in Aurora using File → Open project: " + path,
    );
  },
);
registerLive(server);
await server.connect(new StdioServerTransport());

# Aurora

[Open Aurora](https://luminabench.github.io/Aurora/) · [AI access](#ai-access) · [Run locally](#run-locally)

A free design studio that runs in your browser. Make a post, annotate a screenshot or build several pages, then copy the image straight into another app. No account, paid tiers, watermarks or cloud drive.

![Aurora editor showing the Afterglow template](preview.png)

## Make a design

- Start with **Blank design** or edit the sample. Double-click text to type. Applying another template replaces the current page and can be undone.
- Choose from 236 bundled font families, 68 shapes and 2,198 searchable vector icons. Change spacing, apply gradients and shadows, or curve a line of text.
- Paste an image, drop a file, draw over it or add a chart. Charts accept label and value pairs pasted from two spreadsheet columns. The eraser removes whole drawn strokes.
- Shift-click to select multiple objects. Group, align, lock, hide or reorder them in Layers. Hold Alt while moving to skip snapping.
- Use **Resize** to fit the layout to another format, fill and crop, or change only the canvas. Each page can have its own size.
- **Copy image** places the current page on the clipboard as a PNG in compatible browsers. Paste it into a post or message. Use **Download** for PNG, JPG, SVG or a rasterised PDF. PNG and SVG support transparent backgrounds. SVG embeds the fonts used, but text rendering varies across SVG viewers.
- Use the sun or moon button to switch themes. Open Help for shortcuts.

**Save before closing.** File → Save project downloads an editable `.aurora` file with all pages and images. Reopen it with File → Open project, or drop it into the editor. Aurora keeps the working design in memory. There is no automatic project storage or recovery after a reload.

## Offline use

Open the site once online and let the app files and fonts finish downloading. A browser with service worker support can then reopen it offline. You can install the app from a browser that offers installation. Browser cache eviction or clearing site data means the next visit needs a connection. The cache contains app assets only. There is no analytics script or upload endpoint.

The editor works best on desktop. The bundled fonts use Latin subsets. Complex SVGs with embedded resources, scripts, CSS or text are unsupported. Export a PNG or convert text to paths before importing those files. Very large designs and high-resolution exports depend on available browser memory.

## Run locally

Use Node.js 22.13 or later.

```sh
git clone https://github.com/LuminaBench/Aurora.git
cd Aurora
npm ci
npm run dev
```

For the offline-capable version, run `npm run build` and `npm run preview`. Any static host can serve the resulting `dist/` directory over HTTPS. Use localhost for development. The public GitHub Pages deployment serves the built files from the `gh-pages` branch.

## AI access

The optional Model Context Protocol server lets a desktop AI client create editable files. It runs locally over stdio. It has two tools, `list_fonts` and `create_design`. It does not inspect your browser, read existing designs, run a model or require an Aurora API key. Any charges from your chosen AI provider are separate.

1. Follow the local setup above through `npm ci`. The web development server does not need to be running.
2. From the Aurora directory, run `npm run --silent mcp-config`. Add the resulting Aurora entry to your client's MCP configuration. If you use the Codex CLI on macOS or Linux, you can register it with the following command instead.

   ```sh
   codex mcp add aurora -- "$(command -v node)" "$PWD/mcp/server.mjs"
   ```

3. Start a new session in the client. Try asking it to *use Aurora to make a 1600 × 900 post with a dark navy background, a peach circle, and the words “Night Swim” in Instrument Serif*.
4. Open the new file from `Downloads/Aurora` in the editor. Each call creates a separate file with a unique name. The assistant can place text, rectangles, triangles and ellipses. All remain editable. This integration does not control the live canvas.

## Development

```sh
npx playwright install chromium
npm test
npm run build
```

To use installed Chrome, run `BROWSER_CHANNEL=chrome npm test`. The tests use temporary output folders for downloads and MCP files.

Aurora uses React, TypeScript, Fabric.js, Lucide and jsPDF. Templates use original seeded canvas artwork with editable text and accents. The background artwork is a single layer. The icon data can be regenerated with `node scripts/icons.mjs`.

## Licence

Aurora's own code and template artwork are [MIT licensed](LICENSE). Bundled assets and libraries retain their respective licences. See [font notices](public/fonts/LICENSES.txt), [Lucide and Feather notices](public/ICON-LICENSE.txt) and [third-party software notices](public/NOTICES.txt).

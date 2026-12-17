# Aurora

[Open Aurora](https://luminabench.github.io/Aurora/) · [Connect Codex](#ai-access) · [Run locally](#run-locally) · [Roadmap](docs/aurora-roadmap.md)

A free, local-first creative studio. Design a post, turn a lecture into slides, publish a static page on your own host or animate an illustration. Aurora runs in your browser. There are no accounts, paid tiers, compulsory watermarks or cloud project uploads.

![Aurora editor with the Afterglow project](preview.png)

## Get started

Open the **Design** menu beside the Aurora logo to switch workspaces. On a phone, tap the workspace icon. Press **⌘K** or **Ctrl+K** to search commands, pin favourites and find recent actions. Use the sun or moon to switch themes. File also offers a high-contrast option.

**Try a study project in a minute.** Switch to Notebook and choose **Explore Waves & sound**. Change the frequency in the diagram. Use **From section → Map concepts**, then **Build slides**. Return to Notebook, correct a heading and open the linked board item to review the change. Use **From section → Make cards** to practise recall. These actions work offline without a model.

| Workspace | What you can do |
| --- | --- |
| Design | Start blank or edit a template. Paste a screenshot, import a photo or local font, add text, draw, make charts and organise layers. Copy the finished image directly into another app. |
| Notebook | Organise subjects, sections and pages. Search notes and tags. Write rich text, equations, links and tables, sketch, annotate PDFs, attach files and record audio. Print a page, download Markdown or export study cards as TSV. |
| Board | Connect sticky notes, tasks and frames. Drag the background to pan. Shift-select items to move together or build slides from a selection. Press Escape to clear it. |
| Slides | Reorder and edit pages, choose a theme, add private speaker notes, rehearse with a timer and present with the arrow keys. Export a deck as PDF, offline HTML or PowerPoint. |
| Website | Choose Journal, Studio or Exhibit. Reorder sections, adjust typography and image layouts, add links and preview different widths. Export a self-contained HTML file with local images. |
| Motion | Animate the current page with presets, easing and keyframes. Add media, trims, captions, fades and cue markers. Record a video or export a JSON cue sheet for a separate sound workflow. |

**Keep the editable file.** File → Save project downloads a version 2 `.aurora` file. It includes all workspaces, attachments, private notes, embedded assets and recipes. Open it with File → Open project. Aurora also reads version 1 projects. Export a finished image, website, deck or video to share just that output.

By default, work stays in memory until you save. File → Local recovery opts this session into a single browser checkpoint that can be restored or deleted. It is shared across tabs on the same origin and can be overwritten. Keep your own project backups.

## Canvas and skills

- Use 236 bundled font families, 224 shapes, 2,198 vector icons and 11 starter templates. Most bundled fonts cover Latin text. Apply image masks, adjust colour, crop edges or remove a solid colour.
- Double-click text to edit. Shift-click to select multiple objects. Hold Alt while dragging to bypass snapping. Draw with the pen, pencil, marker, highlighter or calligraphy brush. Partial erase splits new pen strokes. Earlier strokes can be erased as a whole.
- Resize any page or choose **Skills → Size variants** for editable copies or a batch of PNGs. Copy image puts a PNG on a compatible clipboard. Download PNG, JPG, SVG or rasterised PDF. PNG and SVG support transparency.
- **Skills** includes Watermark, Screenshot studio, Design review, Size variants and Motion graphics. For sensitive screenshots, check the flattened PNG. A cover on an editable layer leaves the original image in the project.
- **Custom skills** records supported actions from its action list. Preview on a copy and save to the project or download a recipe. Try [Screenshot on ice](examples/screenshot.json) or [Monochrome proof](examples/monochrome-proof.json) on a selected image. Review imported steps before adding them. Imported SKILL.md text can be inspected and copied for your AI client. Aurora never executes imported scripts.

## Offline use and limits

Allow the first online visit to finish caching the application and fonts. A browser with service workers can then reopen Aurora offline. Clearing browser data or cache eviction can remove offline access and recovery. The static cache holds application files only.

Desktop browsers offer the most room for editing. PDF import supports up to 100 pages per file, rendered page images and existing text. Image-only scans need manual notes. PowerPoint keeps basic text and rectangles editable and renders complex content as pictures. Check fonts on the receiving machine. Video export records in real time at up to 30 fps, with a 1920 px longest side, and uses WebM or MP4 depending on browser support. Keep the tab visible. Large media files and exports depend on device memory. Website export produces a static file. Hosting, form delivery and domain registration are separate.

## Run locally

Use Node.js 22.13 or later.

```sh
git clone https://github.com/LuminaBench/Aurora.git
cd Aurora
npm ci
npm run dev
```

For a production build run `npm run build` followed by `npm run preview`. Serve the generated `dist/` folder over HTTPS or localhost. GitHub Pages serves the built files from the gh-pages branch.

## AI access

Aurora works independently of AI. The optional Model Context Protocol server runs locally over stdio. It requires no Aurora API key. Your chosen AI client may send the content you share to its provider and may charge for model use.

1. Keep the checkout in a stable location. Run `npm ci` and `npm run build` there.
2. For Codex CLI on macOS or Linux, register the server once from the repository folder.

   ```sh
   codex mcp add aurora -- "$(command -v node)" "$PWD/mcp/server.mjs"
   codex mcp get aurora
   ```

   Other clients can use the output of `npm run --silent mcp-config`. The optional [Aurora Studio skill](skills/aurora-studio/SKILL.md) can be installed by copying its folder into your Codex skills directory.
3. Start a fresh client session. Ask it to **use Aurora to make an editable 1600 × 900 Night Swim poster**. The file tools list fonts and create a new project in Downloads/Aurora. Open that file in either editor.
4. For live work, ask it to **open a local Aurora workspace**. Open the one-use link within five minutes. Choose your page or load a saved project, then click **Pair with Codex**. This local tab is separate from the public site. A running client hosts the local editor. Save before closing the session.
5. Ask for an edit. The client can inspect the paired workspace and request a draft. Review it in Aurora, then discard or apply as one undoable change. Pairing ends on disconnect, page or workspace change, or after 30 minutes. To pair again in the same tab, paste a new link from the same running server into its address bar.

Live proposals support canvas text, shapes, icons, layer edits and recipes, new slide decks, notebook additions and cards, board notes, website sections and layer animation presets. Recheck drafts for accuracy. The server has no automatic approval or publishing command. Rebuild after updating the checkout. Remove the Codex entry with `codex mcp remove aurora`.

## Development

```sh
npx playwright install chromium
npm test
```

Tests build the app and exercise browser workflows, exports, project round trips and the MCP server. To use installed Chrome, run `BROWSER_CHANNEL=chrome npm test`. Test downloads and MCP files use temporary folders.

Aurora uses React, TypeScript, Fabric.js, TipTap, PDF.js, KaTeX, Perfect Freehand, Lucide, jsPDF and PptxGenJS. The original template artwork uses seeded canvas drawings with editable text and accents. Regenerate the icon data with `node scripts/icons.mjs`.

## Licence

Aurora's own code and template artwork use the [MIT licence](LICENSE). Third-party assets and libraries retain their own licences. See [font notices](public/fonts/LICENSES.txt), [Lucide and Feather notices](public/ICON-LICENSE.txt), [software notices](public/NOTICES.txt) and the [generated distribution notices](https://luminabench.github.io/Aurora/THIRD-PARTY.md).

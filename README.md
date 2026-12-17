# Aurora

[Open Aurora](https://luminabench.github.io/Aurora/) · [Connect Codex](#ai-access) · [Run locally](#run-locally)

A free, browser-based canvas for posts, diagrams and print designs. Start with a size or a template, edit the layers, then copy an image or download the finished design. All tools are included. No account, subscription, compulsory watermark or project upload.

![Aurora Home with format shortcuts and editable templates](preview.png)

## Start a design

Choose a format on Home or use **Custom size** for any dimensions from 16 to 8,192 pixels per side. **All sizes** shows 22 presets including X posts, Instagram posts and stories, presentations, A3, A4, A5 and CVs. Use **Rotate** to swap orientation.

All sizes and templates start with a white page. Search 30 editable templates, including decision trees, process maps, planners, posters and a CV. Choosing a template on Home starts a new project at its original size. Inside the editor, a template replaces the current page and fits its dimensions. Undo restores the previous design.

- **Pages** are stacked vertically. Use the controls above each page to name, move, lock, duplicate, insert or delete it. The eye excludes a page from multi-page PDFs. Open **Pages** at the bottom to jump between thumbnails or drag them into order.
- **Elements** includes 300 shapes and 2,198 vector icons. Choose **Solid** or **Hollow**, then use the slider beside them for outline width. Browse icons by topic or search the full collection. Adjust the stroke weight before inserting. Shapes and icons start in black.
- **Text** has 236 bundled font families, mostly for Latin scripts. Double-click to edit text. **Images** supports local files, clipboard paste, cropping, masks and adjustments.
- **Draw** starts with black ink. Choose a pen, pencil, marker, highlighter or calligraphy brush. Hold **Shift** for a line from the start of the stroke. Use partial erase to split a new stroke or lasso to select several objects.
- **Charts** includes 33 chart types with white backgrounds. Choose a preview or **Start with data**. Paste up to 32 rows into a table cell to replace the table. Use a label column and up to three numeric series, with an optional header. Scatter and bubble plots use numeric coordinates. Radar and rose charts take 3–16 rows and radial bars take up to 14. Use **Update chart** to apply changes.
- **Resize** scales a page to fit, fills the new dimensions or changes only the canvas.
- **Watermark** accepts text or a local PNG, JPEG or WebP logo. Choose **Single** to place one mark at any of nine positions. Choose **Repeat** for a diagonal pattern, then adjust spacing, angle and staggered rows. Check the preview and apply the mark as an editable layer. **All pages** skips hidden and locked pages. **Export only** downloads a marked PNG or a ZIP of PNGs and leaves the project untouched.

## Save, copy and export

Click **Copy image** to put a PNG on a compatible clipboard. **Download** offers PNG, JPG, SVG and rasterised PDF. PNG and SVG can have transparent backgrounds. Paper presets use their physical page sizes in PDF. Hide pages to leave them out of a multi-page PDF. Current-page exports still include the selected page.

**File → Save project** downloads an editable `.aurora` file. Open it from Home or the File menu. The Aurora logo returns to Home, where **Resume** goes back to the current design. Save before closing the tab or starting another project.

Work stays in memory by default. **Local recovery** opts the session into a single browser checkpoint shared across tabs on the same origin. It can be overwritten or deleted. A separate cache holds the app and fonts for offline use after the first complete online visit. Clearing browser data can remove both.

Aurora 3 has one canvas editor. Presentation is a 16∶9 size. Older version 1 and 2 files can open their design pages. Earlier recipes are preserved as inactive data. Data from retired workspaces can remain embedded when resaving, including private notes and attachments. Keep original backups and share a flattened export when you only want someone to see the finished artwork. Covering sensitive content with an editable layer keeps the original pixels in the project.

## Run locally

Use Node.js 22.13 or later.

```sh
git clone https://github.com/LuminaBench/Aurora.git
cd Aurora
npm ci
npm run dev
```

For a production build, run `npm run build` and `npm run preview`. The generated `dist/` can be served by a static host over HTTPS. No backend or API key is required.

## AI access

The optional MCP server runs locally. The public website works independently. Your AI client and model provider may have separate usage costs.

1. In a local checkout, install dependencies and build the app. Register the server once with Codex.

   ```sh
   npm ci
   npm run build
   codex mcp add aurora -- "$(command -v node)" "$PWD/mcp/server.mjs"
   codex mcp get aurora
   ```

   Other MCP clients can use `npm run --silent mcp-config`. The optional [Aurora Studio skill](skills/aurora-studio/SKILL.md) can be installed by copying its folder into the Codex skills directory.
2. Start a fresh client session. Ask Codex to create an editable Aurora poster. File tools can list fonts and create a new file in `Downloads/Aurora`. Open it in either editor.
3. For live edits, ask Codex to open a local Aurora workspace. Open its one-use link within five minutes. Choose a size or open a saved project, then select **Pair with Codex**. The client can read visible layer details, an image of the page and skill names. It may send this information to its model provider.
4. Review each proposed edit in Aurora. Discard it or apply it as one undoable change. Proposals support text, editable charts, icons, shapes, layer edits and single or repeated text watermarks. Switching pages, returning Home, locking the page or disconnecting ends access. Pairing also expires after 30 minutes.

The local editor needs the server to stay running. Save your work before closing it. Rebuild after updating the checkout and restart the client to load new tools. Remove the Codex registration with `codex mcp remove aurora`.

## Development

```sh
npx playwright install chromium
npm test
```

Use `BROWSER_CHANNEL=chrome npm test` with installed Chrome. Tests cover the browser editor, project round trips, exports, icon geometry and MCP. Regenerate the icon library with `node scripts/icons.mjs`.

Aurora uses React, TypeScript, Fabric.js, Perfect Freehand, Lucide and jsPDF. The templates use original vector layouts and procedural artwork.

## Licence

Aurora's own code and template artwork use the [MIT licence](LICENSE). Third-party assets and libraries retain their own licences. See [font notices](public/fonts/LICENSES.txt), [Lucide and Feather notices](public/ICON-LICENSE.txt), [software notices](public/NOTICES.txt) and [distribution notices](https://luminabench.github.io/Aurora/THIRD-PARTY.md).

# Aurora

[Open Aurora](https://luminabench.github.io/Aurora/) · [Connect Codex](#ai-access) · [Run locally](#run-locally)

A free, browser-based editor for graphics, print designs and short videos. Start with a size or a template, edit the layers, then copy an image or download the finished design. All tools are included. No account, subscription, compulsory watermark or project upload.

![Aurora Home with format shortcuts and editable templates](preview.png)

## Make a video

Choose **Video** on Home, drop a clip into Aurora, or open **File → Video editor** inside a design. Try one of eight animated scenes or open the [editable Afterglow example](https://raw.githubusercontent.com/LuminaBench/Aurora/main/examples/Afterglow.aurora) with **Open project**. It contains three original designs and a 30-second instrumental soundtrack.

![Aurora video editor showing a vertical promo with three scenes and a soundtrack](docs/video.png)

1. **Media** accepts local photos, clips and audio. Try H.264 MP4, VP8 WebM or WAV first. Click a thumbnail to reuse a clip or use its plus button for a picture-in-picture overlay. Add pages from your project as linked scenes.
2. **Timeline** keeps the main shots together. Drag the edges to trim, drag a clip to move it, or use **S** to split at the playhead. Hold Shift to reverse snapping. Space plays or pauses, the arrow keys move one frame and **M** toggles a marker. Times show minutes, seconds and frames at 30 fps.
3. **Clip** adjusts timing, speed, source offset, transitions, fades, masks and filters. Drag the selected clip in the preview to position it. Use **Add key**, move the playhead and change the transform to animate it. Each linked page can time and animate individual layers. Return to **Design** to change the underlying artwork.
4. **Sound** controls include volume, mute, solo, fades and audio detachment. Add a level at one point and adjust volume later to change it over time. Speed changes also affect pitch. **Captions** accepts typed cues, SRT and WebVTT files. Style a cue in Clip. Subtitles render into the picture and can also be saved separately. The Voiceover tab lets you record, listen and insert a take after granting microphone access.
5. **Export** renders MP4 with H.264 and AAC or WebM with VP8 and Opus where supported. Choose the current aspect ratio or download a ZIP with landscape, vertical and square versions. Check each crop before exporting. **Save project** keeps editable timelines, including imported media and unused items still in the project library.

Video projects currently allow five minutes, 96 MB of imported timeline media, 200 files and 600 clips. The highest preset uses a 1920 px long edge. Codec support varies by browser and device. The editor checks encoding locally. Longer projects and high resolutions can use significant memory. Keep an editable backup before rendering.

## Start a design

Choose a format on Home or use **Custom size** for any dimensions from 16 to 8,192 pixels per side. **All sizes** shows 22 presets including X posts, Instagram posts and stories, presentations, A3, A4, A5 and CVs. Use **Rotate** to swap orientation.

All sizes and templates start with a white page. Search 52 editable templates, including a studio invoice, a podcast cover, a wedding invitation, a timetable, a storyboard and a business card. Select an illustration directly on the canvas to move, resize or delete it. Choosing a template on Home starts a new project at its original size. Inside the editor, a template replaces the current page and fits its dimensions. Undo restores the previous design.

- **Pages** are stacked vertically. Use the controls above each page to name, move, lock, duplicate, insert or delete it. The eye excludes a page from multi-page downloads. Open **Pages** at the bottom to jump between thumbnails or drag them into order.
- **Elements** includes 300 shapes and 2,198 vector icons. Choose **Solid** or **Hollow**, then use the slider beside them for outline width. Browse icons by topic or search the full collection. Adjust the stroke weight before inserting. Shapes and icons start in black.
- **Text** has 236 bundled font families, mostly for Latin scripts. Double-click to edit text. Select some words to apply bold, italic or underline with the toolbar or Ctrl/Command + B, I or U. Typography also includes bulleted and numbered lists and right-to-left direction. **Images** supports local files, clipboard paste, cropping, masks and adjustments.
- **Draw** starts with black ink. Choose a pen, pencil, marker, highlighter or calligraphy brush. Each brush remembers its width. In **Freehand**, hold **Shift** to preview a straight line and release it before lifting the pen to recover the curve. Choose **Free**, **15°** or **45°** for line angles. In **Line**, hold **Shift** to temporarily draw without snapping. **Alt** bypasses snapping in either mode. Use partial erase to split a stroke or lasso to select several objects.
- **Snap to guides** in the footer aligns moving layers and line endpoints to nearby edges and centres. Hold **Shift** during a drag to reverse the setting or **Alt** to bypass guides. Hover over controls for a short explanation or keyboard shortcut.
- **Charts** includes 33 chart types with white backgrounds. Choose a preview or **Start with data**. Paste up to 32 rows into a table cell to replace the table. Use a label column and up to three numeric series, with an optional header. Scatter and bubble plots use numeric coordinates. Radar and rose charts take 3–16 rows and radial bars take up to 14. Use **Update chart** to apply changes.
- **Resize** lets you search presets, lock the aspect ratio, swap dimensions and preview the result. Choose **Fit** to keep everything visible, **Fill** to cover the page or **Canvas only** to leave layer sizes unchanged.
- **Watermark** accepts text or a local PNG, JPEG or WebP logo. Choose **Single** to place one mark at any of nine positions. Choose **Repeat** for a diagonal pattern, then adjust spacing, angle and staggered rows. Check the preview and apply the mark as an editable layer. **All pages** skips hidden and locked pages. **Export only** downloads a marked PNG or a ZIP of PNGs and leaves the project untouched.

## More design tools

- **File → Layout guides** sets columns, rows, margins and gutters. Press **Shift + R** to show or hide the rulers. Drag from a ruler to place a guide. Move it by its handle or drag outside the paper to remove it.
- **Right-click** an overlapping layer and choose **Select behind** to reach the next one. Use **Position** to align multiple layers and distribute spacing. **Copy style** in the toolbar applies formatting to the next layer clicked. The keyboard shortcuts are **⌥⌘C** and **⌥⌘V**, or **Ctrl + Alt + C** and **Ctrl + Alt + V**.
- **Brand** saves colours, heading, subheading and body styles, and logos in the project. Use **Save brand kit** and **Import brand kit** to move them between designs.
- **Frames** has 12 shapes and eight collage layouts. Drop a photo onto a frame, or choose several files to fill empty cells together. Adjust the crop, focus and filter strength. **Edit image** also offers filters on regular images. Select a text box and open **Effects** for outlines, lift, shadow, glow or highlights.
- **Elements → Tables** accepts pasted spreadsheet cells up to 24 rows by 12 columns. Use **Edit table** to change the values and colours after insertion.
- **Layers** provides search by name, type or text. Double-click a layer name to rename it.
- **File → Resize copies** creates multiple editable versions at preset or custom sizes. Preview padding, anchor and fit for every copy before committing.
- **File → Print setup** previews the physical trim size. Enable crop marks and optional 3 mm bleed. Bleed zooms the artwork beyond the trim, which can cut off edge details. Download rasterised PDF sheets or print the current page through the browser using SVG. Check actual size and disable printer margins and headers where available.

## Create a batch

Choose **Batch → Assembly pass** on Home, then **Bulk create → Example → Generate 4 pages**. Use **Download batch (4)** to export only the new pages. The original stays editable. One undo removes the batch.

On any page, open **File → Bulk create**. Paste CSV or TSV, or choose a local file. Map a whole text layer to a column, or type a placeholder such as `Hello {{Name}}` in the design and use a matching column header. Check the preview before generating. Batches can use up to 200 rows and 40 columns, with a maximum of 500 pages per project.

To match images, place photo frames on the original page. Choose the files under **Map photos by filename** and select a spreadsheet column containing filenames for each frame. Missing names and duplicates are flagged before generation. Use up to 64 MB of matched photos, 15 MB per photo. [Open an editable batch example](https://raw.githubusercontent.com/LuminaBench/Aurora/main/examples/Assembly-passes.aurora).

## Save, copy and export

Click **Copy image** to put a PNG on a compatible clipboard. **Download** offers PNG, JPG, SVG and rasterised PDF. PNG and SVG can have transparent backgrounds. Paper presets use their physical page sizes in PDF. Choose the current page, all visible pages or a range such as `1, 3-5`. Multiple PNG, JPG or SVG pages download together as a ZIP. Ranges skip hidden pages. A current-page export includes the selected page even when hidden.

**File → Save project** downloads an editable `.aurora` file. Open it from Home or the File menu. The Aurora logo returns to Home, where **Resume** goes back to the current design. Save before closing the tab or starting another project.

**My projects** stores manual snapshots in this browser. Save a named project, organise folders, append versions, restore an earlier version or recover a project from Trash. Snapshots are independent of the downloadable file. Clearing site data also removes this library.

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

See the [design editor research and scope](docs/design-editor.md) for current workflows and limitations. The [design and video roadmap](docs/editor-roadmap.md) tracks delivered features, open work and verification.

```sh
npx playwright install chromium
npm test
```

Use `BROWSER_CHANNEL=chrome npm test` with installed Chrome. Tests cover design and video editing, project round trips, media timing, downloads, icon geometry and MCP. The full media tests require an environment with H.264, AAC, VP8 and Opus encoders. Voiceover tests use synthetic input and simulated permission denial. Regenerate the icon library with `node scripts/icons.mjs`.

Aurora uses React, TypeScript, Fabric.js, Perfect Freehand, Lucide, jsPDF and [Mediabunny](https://github.com/Vanilagy/mediabunny/tree/4a470008c6ec73c0ae614d7446e84374f78770ac). The templates use original vector layouts and procedural artwork.

## Licence

Aurora's own code and template artwork use the [MIT licence](LICENSE). Third-party assets and libraries retain their own licences. See [font notices](public/fonts/LICENSES.txt), [Lucide and Feather notices](public/ICON-LICENSE.txt), [software notices](public/NOTICES.txt) and [distribution notices](https://luminabench.github.io/Aurora/THIRD-PARTY.md).

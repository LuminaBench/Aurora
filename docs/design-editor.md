# Design editor research and scope

This comparison records the static editor before the video release. See the [current feature guide](../README.md) for updates including photo columns, print preparation and local projects.

Aurora focuses on creating, editing and exporting static designs on the user's device. The benchmark for this pass was an end-to-end task. Can someone turn a list of attendees into individual badges, keep the source design editable, and download only the new badges?

The review covered the open Canva editor's File menu, guide options, Elements, Text, drawing tools, page controls and navigation. The linked public help pages below cover workflows that would have required changing a live design or using a paid feature to try in full. The artwork, template layouts and implementation in Aurora are independent. The review covers the graphic editor and makes no claim of full feature parity.

## What the comparison changed

| Workflow | Reference behaviour | Aurora implementation | Remaining differences |
| --- | --- | --- | --- |
| Page layout | [Canva guides](https://www.canva.com/help/adding-and-removing-guides/) support presets, individually placed guides and locking. | **File → Layout guides** offers thirds, columns, 12-column editorial grids, exact divisions, margins, gutters and draggable ruler guides. Visible lines are snap targets for layers and drawing. | Pixel units. Guides are local to the page and scale when resized. No print bleed or crop marks. |
| Overlapping objects | [Layer and align](https://www.canva.com/help/layer-group-align/) and [copy formatting](https://www.canva.com/help/copy-style/) support precise editing without rebuilding elements. | Right-click a layer for **Select behind**, ordering, duplicate, copy style and paste style. Use **Position** for alignment to the page or the selection. The paint roller applies a style to the next layer you click. | Whole-layer formatting. Copying a text selection's individual character styles isn't included. |
| Photos | [Frames](https://www.canva.com/help/using-frames/) and [grids](https://www.canva.com/help/using-grids/) separate the media from its position in a design. | **Frames** offers 12 shapes and eight grid layouts. Drop photos, adjust cover or contain, zoom and focal point. Replacing a photo keeps the frame. | Local still images. Grid cells become independent layers, so resizing one doesn't redistribute its neighbours. |
| Effects | [Photo filtering](https://www.canva.com/help/filters/) and [text effects](https://www.canva.com/help/text-effects/) keep creative changes adjustable. | Preview seven filters on the original image. Set intensity on a loose photo or inside a frame. Apply outline, shadow, lift, glow or highlight to editable type. | The presets and rendering are Aurora's own. |
| Reusable styles | [Brand kits](https://www.canva.com/help/brand-kit/) collect colours, typography and logos. | **Brand** stores a palette, three type styles and local logos with the project. Export the kit as a separate JSON file to use it elsewhere. | One active kit per project. Kit files contain font names and embedded logos. They don't include custom font binaries or team permissions. |
| Tables | [Table editing](https://www.canva.com/help/adding-and-deleting-tables/) and [formatting](https://www.canva.com/help/formatting-tables/) combine data with styled cells. | **Elements → Tables** supports typed cells, pasted spreadsheet ranges, header rows, striped rows, colour presets and editable table groups. | Up to 24 rows and 12 columns. No merged cells, formulas or live data sources. |
| Personalisation | [Bulk Create](https://www.canva.com/help/bulk-create/) connects a design to rows and columns of data. | **File → Bulk create** reads local or pasted CSV and TSV. Map text boxes or use double braces around column names. Four templates have fields ready for sample data. One undo removes the generated group of pages. | Up to 200 rows per batch and 40 columns, subject to the project limit of 500 pages. One source page, text fields only. No XLSX reader or remote sheet sync. |
| Delivery | [Multi-page image downloads](https://www.canva.com/help/download-filenames/) bundle files in a ZIP. | Download the current page, visible pages, a range or the most recent batch. Multiple PNG, JPG or SVG files use a ZIP. PDF combines pages. | PDFs are rasterised. Large exports still need browser memory. |

## Verify a complete workflow

1. On Home choose **Batch → Assembly pass**. The source badge has a name, role and city.
2. Click **Bulk create → Example**. Check the preview and three matching fields. Choose **Name** as the page title to identify each file.
3. Generate four pages. Open **Download batch (4)** and select JPG. The archive should contain four numbered files. Page 1 is the original.
4. Save the project, reopen it and edit one badge. In a fresh run, undo immediately after generation to restore the single page.
5. Try the same sequence after the production service worker has finished caching and the browser is offline.

## Priorities identified in the review

- **Photos in bulk designs.** Match a local folder of images to frame fields by filename. Preview missing and duplicate filenames before making pages.
- **Print handoff.** Add a bleed preview, trim marks and vector-aware PDF output. Verify page boxes and font handling against print fixtures.
- **Text editing.** Add paragraph lists, mixed character formatting and overflow warnings on generated designs. Include long names, right-to-left text and missing fonts in the fixtures.
- **Local projects.** An opt-in library would let people manage several drafts. It needs storage usage, export, deletion and recovery controls before it can replace the single checkpoint.

Separate office, video and website applications, hosted collaboration, stock subscriptions and generative AI are outside this pass. No new paid service, hosted data store or API key is needed.

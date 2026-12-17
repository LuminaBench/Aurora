# Aurora 2.0 · Product and build plan

**Roadmap and acceptance criteria** · The [README](../README.md) describes the features available in the current build. This document also covers future work.

Aurora 2 introduces the six workspaces, a linked study workflow, portable projects, reviewed AI drafts and custom recipes. Further work includes OCR for scans, advanced vector and group editing, automatic subject isolation, variable font controls, slide masters, independent presenter displays, site hosting integrations and more complete audio and video editing.

Make it possible to start with a rough thought, develop it with sources and sketches, then turn it into something worth sharing. Keep each result editable. A student should be able to correct a single diagram in their notes and review the corresponding changes to their slides, flashcards and website.

## What comes first

**Keep the instant canvas.** The editor should still open straight into a design with Copy image and Download one click away. A small project switcher opens a notebook, board, deck, website or timeline. Show the tools that suit the current activity. A student writing notes should see their subject, section, page and pen tools.

**Make the first complete workflow a study project.** Import a lecture PDF, highlight a passage, annotate a diagram, write an explanation, then select that section and choose Map concepts. Arrange the result on a board. Turn three frames into a presentation and quiz yourself on the same material. Jump from any generated claim back to its source. The author controls which changes propagate.

**Stay free and local by default.** No accounts, cloud drive, paid export, usage credits or watermark requirement. Keep a memory-only session. Make saving to a user-chosen file explicit. Offer optional local recovery for long projects with a clear location, size and delete control. Work without AI, with an existing AI client or with a compatible local model. Show what content would leave the device before enabling an external provider.

## Starting point

Version 1 included 236 bundled font families, 68 shapes, 2,198 icons, 11 templates, multi-page editing and eight browser tests. The initial MCP server listed fonts and created single-page designs. The sections below describe the goals for extending that baseline.

## Release 1 · Editor and shared project format

1. **Menus.** Keep File, Resize, Undo, Redo, Copy image and Download in familiar positions. Put tools and assets on the left, an optional properties inspector on the right and frequent actions by the selection. Use one searchable command list for menus, right-click, keyboard shortcuts and ⌘K. Add recent and pinned actions. Keep menus in bounds, restore focus on close, support Escape and arrow keys, and show why an action is unavailable.
2. **Working area.** Add named artboards, spacebar pan, pointer-centred zoom, rulers, guides, spacing distances, multi-object distribution, nested layers, renaming and isolation of a group. Add image and selection copy, paste in place, quick duplication, transparent copy and a repeat-last-export shortcut. Retain light and dark modes. Add high contrast, comfortable sizing, reduced motion and touch-friendly bottom sheets.
3. **Drawing.** Add pressure-aware pen strokes, smoothing, taper, brush preview, lasso, partial erasing, shape correction and editable paths. Preserve original stroke geometry for later editing. Handle mouse, touch and compatible stylus input. Ship a pencil, ink pen, highlighter, marker and calligraphy brush before adding textured packs.
4. **Type and assets.** Preview fonts on the selected text, import local fonts, support weight axes where available, improve inline formatting, and expand script coverage. Search shapes, arrows, editable illustrations, frames, textures, charts, diagrams and mockups by description. Include source, licence and attribution details per pack. Keep optional packs off the first-load path.
5. **Image editing and output.** Add crop handles, clipping masks, reusable filters, background cutout where a downloadable local model works, vector operations and export presets. Let users pick multiple sizes, preview reflow and fix individual outputs before batch export. Keep a manual masking fallback.
6. **Engine.** Add stable IDs to project items, blocks, layers, media and references. Store a versioned manifest with deduplicated media. Use structured commands, undoable batches, checkpoints and deferred thumbnails. Keep existing Fabric pages as one supported content type. Use a rich text editor for notes, browser layout for websites and a timeline for motion.

**Release check.** Open a copy of a v1 project and compare its rendered pages and exports with the original. Test paste → annotate → copy, keyboard-only menus, enlarged mobile text, partial erasing, save and reopen, and offline operation. Profile a 500-object page and a 100-page sample notebook on a named test Mac. Record input latency and memory before setting performance budgets.

## Release 2 · Skills and Codex

**A skill is a reusable workflow.** It can contain a form, defaults, examples, AI instructions and a sequence of supported Aurora commands. The same workflow should work from the selected object's menu, the Skills drawer and Codex. Simple tasks should run without a model.

| First skills | User selects | Editable result |
| --- | --- | --- |
| Watermark | Text or logo and one or more pages | Named layers with corner, tiling, margin, size and opacity controls. Offer an export-only option. |
| Screenshot studio | A screenshot | Frame, background, redaction, arrows, callouts and export sizes. Flatten redacted pixels in shared output. |
| Design review | A page or selection | Highlighted overflow, contrast and spacing issues with individual proposed fixes. |
| Study cards | Notes or selected PDF pages | Question and answer pairs with source links, editing and review dates. |
| Map concepts | Selected note blocks | A board with linked nodes and labelled connections. |
| Slide builder | A section or board frames | A 3–8 slide draft with editable charts, source notes and speaker cues. |
| Motion graphics | A title, logo or chart | Keyframes, timing, easing, editable layers and optional sound markers. |

**Make skills available to everyone.** Let a user select Record actions, perform a routine, replace fixed values with inputs, test on a duplicate and export the recipe. Offer imports of versioned recipes and a supported subset of instruction-only SKILL.md files. Show author, required tools, requested access, AI dependency and compatibility before enabling. A script-dependent skill needs a separately installed connector. Unsupported steps must be visible.

**Limit imported skills.** Treat untrusted instructions and project content as data. No arbitrary scripts in the browser, silent downloads, network access or permission changes. Start at selection scope. Ask separately for broader document access, external transfers and publishing. Show the actual edits and allow cancellation, undo, disabling and removal.

**Connect Codex once per machine.** Provide a setup check and a persistent local MCP command with a stable installation path. Retain today's file workflow. For live use, build an optional local companion that serves the editor on loopback and connects it to the MCP process. Require explicit tab pairing, an origin check, a short-lived document capability and a visible disconnect control. The public site can keep operating independently. Avoid making direct access from a public page to local services a dependency.

**AI editing loop.** Read the selected items and revision, inspect a preview, search available fonts and assets, plan changes, apply to a draft, render at target sizes, inspect the result and show a before/after comparison. Accept as a single undo step. Reject stale changes after a manual edit and regenerate against the current state. An assistant can propose copy and composition. Deterministic code handles positioning, constraints, export and file validation.

**Release check.** Use a fresh Codex session after setup. Create and edit a paired design, verify a second document stays private, disconnect during an edit and undo an accepted batch. Test a malformed recipe and a note containing instructions to publish private material. Verify Watermark works offline with no AI installed.

## Release 3 · Notebooks, boards and presentations

### Notebook

- Organise by subject → section → page. Provide quick capture, headings, lists, collapsible sections, equations, code, tables, file attachments, page links, backlinks, tags and full-text search.
- Combine flowing text with handwriting, sketches, diagrams and expandable freeform areas. Support ruled, dotted, graph and plain paper. Provide side-by-side reading and note taking, especially on tablets.
- Annotate PDFs without changing the original. Link a highlight to a source page and region. Add optional local OCR for scans, with editable results. Anchor any later recording and transcript to timestamps.
- Build revision into the page. Hide answers, practise recall, generate editable cards, review missed items and schedule spaced repetition locally. Ground AI answers in selected materials, link supporting passages and flag gaps. Keep personal drafts distinct from generated suggestions.
- Export to Markdown, PDF and portable study cards. Save media once in the project. Keep graded work and personal notes out of published outputs by default.

### Whiteboard

- Infinite pan and zoom, sticky notes, freehand drawing, anchored connectors, frames, minimap, grouping and tidy-up. Make every frame usable as a slide or export region.
- Let AI cluster a selection, propose labels and mark potential duplicates. Preserve original notes and permit manual correction. Offer project planning views with tasks, owners and dates when provided.

### Presentations

- Give slides master layouts, theme styles, keyboard presenting, speaker notes, rehearsal timer, presenter view and restrained transitions. Support editable text and charts, flexible image crops and per-slide source links.
- Start with presentation mode, PDF and offline HTML. Add editable PPTX export for supported objects and flag fallbacks before export. Reopen test decks in presentation software and check for font substitution, overflow and unexpected flattened objects.

**The linking rule.** Each reused item can be linked or copied. A source change marks linked uses for review. Show a diff for each destination and offer Update, Keep current or Detach. Preserve local styling. A deleted source leaves a readable snapshot and a repair option. Publishing only includes selected content.

**Release check.** Complete the study workflow from a real sample PDF, correct a source diagram, update selected uses, preserve a detached copy and reopen the project offline. Test reading, writing and presenting with the keyboard and touch. Verify no hidden notes, answers or original attachments leak into a public export.

## Release 4 · Websites with Lumina Taste

Use Lumina Taste to guide Aurora's own menus, toolbars and mobile sheets. For user websites, start with three genuinely different compositions from the same content. Let the user pick a direction, lock in colours and typography, and regenerate only a selected section. Use responsive HTML structure, semantic headings, component variants, grid and flex layout, navigation and a real browser preview.

Start with portfolio, editorial and product sites. Check small phones, tablets, desktop, enlarged text, keyboard navigation and reduced motion. Export a portable static site with local assets. Add a separate user-confirmed publishing action. Identify features such as form delivery that require an external service.

Keep upstream design tools separate from the distributed public skill catalogue.

## Release 5 · Motion, video and sound

Begin with a five-second title animation and an animated data chart. Add reusable motion presets, editable keyframes, easing, per-layer timing, safe areas, still previews and reduced-motion versions. Extend into trimming, multiple video and audio tracks, captions, fades, waveforms and synchronised markers. Offer output formats based on the codecs available on the device. Test timing and export fidelity before promising format parity.

Provide an optional sound integration point through event markers, frame rate, cue times and a separate imported audio stem. Audition variations, mute cues and preserve approved timings. **Leave Lumina SFX unchanged.** Its own improvements and any packaged library distribution are outside this plan.

## Demonstration workflows

Start the interface refresh and shared project commands together. Ship one focused demonstration that combines a pasted screenshot, partial erasing, a removable watermark, resize variants, an editable saved project and one-click image copy. Expose those same actions to Codex, with preview and undo. Prototype linked notebook blocks at the same time so the document model supports student work from the start.

The next complete demonstration is a notebook section becoming a whiteboard, a short talk and revision cards. Each output must remain useful with the assistant disconnected.

# Aurora design and video roadmap

**Scope.** Make Aurora a free, local editor for finished designs and short videos. Keep the same canvas, layers, templates, brand kit and shortcuts across both workflows. Aim for comparable everyday results with Canva, using original assets and interfaces. No account, compulsory watermark, paid API, generative AI or separate suite of apps.

**First finished video.** Take two phone clips and an existing Aurora poster. Make a 30-second vertical event promo with a title, a timed logo, music, captions and a closing card. Save it, reopen it offline, change the date and export a 1080 × 1920 MP4. Export a matching poster without having to rebuild it.

## What shipped in 3.2

The [user guide](../README.md) covers the current controls. Try the [Afterglow project](../examples/Afterglow.aurora) to verify the complete scene and sound workflow.

| Area | Available now | Still to do |
| --- | --- | --- |
| Local projects | Named snapshots, folders, version history, trash, portable files, optional single recovery checkpoint | Linked media, relinking and per-project automatic saves |
| Timeline | Multitrack import, reorder, split, trim, slip, snap, lock, overlays, thumbnails, waveforms, markers and keyboard controls | Linked groups of clips, per-track controls and smoother large-project scrubbing |
| Motion | Eight animated starting scenes, per-layer timing, masks, filters, freeze frames, transform keyframes and transitions | Editable motion paths, separate entry and exit animations, easing controls and retiming of existing keys |
| Sound and text | Voice takes, detach, solo, fades, level automation, subtitle editing, SRT and WebVTT | Mix meter, clipping warnings, audio relinking and pitch-preserving stretch |
| Output | MP4 and WebM export up to 1920 pixels on the long edge, three-size ZIP, cancellation, offline rendering | Render queue with retries, animated GIF, broader codec support, device testing |
| Static designs | Resize copies, mixed inline emphasis, lists, layer search, frame matching by filename, crop marks, bleed and browser SVG printing | Direct vector PDF, automatic overflow checks, nested isolation and manual brush masks |

**Verified examples.** With the browser offline after caching, the demo rendered 30 seconds of portrait MP4 at 1080 × 1920. A five-minute 960 × 540 test completed with a separate audio track. A short timing fixture checks a flash and an audio cue against a one-frame tolerance. Browser encoding can add a fraction of a second of silent padding at the end. Physical printing, real microphones and mobile hardware still need testing.

## Starting point at the planning review

| Area | What exists | What to do next |
| --- | --- | --- |
| Public release at review | GitHub main at `0e4d1ea`. Pages commit `34b403e` was built from that revision. | Review and release the local static editor separately from experimental video work. Check a fresh visit and an upgrade from the previous offline cache. |
| Local editor | 52 templates, editable layers, guides, frames, tables, brand kits and bulk text. PNG, JPG, SVG and raster PDF output. | Preserve the [current design workflows](design-editor.md) and their tests. A storyboard or thumbnail is a static design today. |
| Historical Motion prototype | [Revision 96bf0a2](https://github.com/LuminaBench/Aurora/blob/96bf0a2/src/motion.tsx) animated layers on one page, played media and recorded the canvas in real time. Removed in `cef7024`. | Port the interpolation, easing, gain envelopes and cue concepts with tests. Replace the recorder, fixed drawing order and media embedded as data URLs. Keep the older unrelated workspaces out of the editor. |

## Build order

The original acceptance criteria follow. A box stays open when a part remains unverified or unfinished. The status table above covers partial delivery.

### 1. Prove that export works before building the timeline

- [x] Import a local clip with audio, inspect its actual codecs, orientation and duration, and trim a ten-second section. Show which inputs and outputs work on this device. Keep the source file unchanged.
- [x] Composite one editable Aurora title over the middle three seconds. Use the same timing and drawing code for seeking, preview and output.
- [x] Start with 720p at 30 fps. Encode H.264 and AAC into MP4 where supported. Offer a clearly labelled VP8/Opus WebM alternative when available. Explain unsupported combinations before export. Show progress and allow cancellation.
- [ ] Test a clip with a simultaneous flash and click. Reopen the exported file in a separate player, check its streams and duration, and measure sync at the start and end within one frame. Check title visibility on both sides of each cut. Repeat at 1080p before advertising it.

**Decision point.** If a device cannot produce a reliable file, keep editing and project saving available. Narrow the advertised export matrix until the failing path is fixed. Never silently omit sound or rename a WebM file to MP4.

### 2. Make projects safe to reopen

- [x] Add an opt-in local project library with thumbnails, rename, duplicate, trash, restore and clear storage controls. Show file sizes. Preserve the existing memory-only workflow.
- [ ] Store each source once. Reference it by ID across clips, undo history and duplicates. Keep thumbnail strips, waveforms and lower-resolution preview copies disposable. Use originals for final output.
- [ ] Offer a portable project with bundled media and a smaller linked project with an explicit relink flow. List missing files, offer replacements and retain cuts. Warn before closing with unsaved media or running out of local space.
- [ ] Open a current version 2 design unchanged. Round-trip a video project in a clean browser offline. Unplug a linked source, relink it, then compare frame positions. Test interrupted saves and a full storage quota.

### 3. Make the everyday cut fast

Use Canva’s [multitrack editing workflow](https://www.canva.com/help/creating-and-editing-videos/) and [element timing](https://www.canva.com/help/element-timing-video/) as the comparison.

- [ ] Start with **Video** on Home, drop footage into a blank project or use **Make a video** on an existing design. Copy selected pages into editable scenes and preserve the original design.
- [ ] Add a resizable timeline below the canvas with thumbnails, a time ruler, zoom under the pointer, playhead, frame stepping, play/pause and a fit button. Keep its height stable when a clip is selected. Collapse it for ordinary design work.
- [x] Keep primary clips together by default. Trim either edge, split at the playhead, reorder, duplicate, replace and close a deleted gap. Allow deliberate gaps on overlay and audio tracks. Add slip to change the source segment without moving its place in the edit.
- [ ] Time text, photos, shapes, chart layers and picture-in-picture clips independently. Support lock, hide and mute. Snap to cuts, markers and the playhead with a consistent screen-space threshold. Shift temporarily reverses snapping, including while the pointer is still.
- [ ] Test three clips and two overlapping graphics. Split, reorder and undo without drift or lost audio. Confirm a single drag is one undo step. Space plays, S splits and arrows step frames only when the timeline has focus. Verify keyboard, touch and pointer paths.

### 4. Finish the sound and captions

Compare [audio edits and fades](https://www.canva.com/help/trim-audio-and-adjust-volume/), [audio extraction](https://www.canva.com/help/extract-audio-from-videos/) and [caption editing](https://www.canva.com/en_gb/help/edit-manage-video-captions/).

- [ ] Display waveforms, mute, solo, gain, fades, trim and detach/relink sound. Mix clip audio, a music bed and narration. Add a level meter, peak warning, manual beat markers and volume keyframes.
- [ ] Add an explicit record button for local voiceover, a countdown, input meter, retake and discard. Keep editing available when microphone access is declined.
- [x] Type timed captions or import SRT/WebVTT. Split, merge, adjust edges and apply reusable caption styles with safe margins. Export a separate subtitle file or burn captions into the video.
- [ ] Verify the 30-second promo with narration over music. Check a muted clip, a fade across a cut, overlapping caption warnings and subtitle round-trip. Measure sync again after a five-minute export.

### 5. Bring the design tools into motion

Compare [animation controls](https://www.canva.com/help/animate-designs/) and [playback speed](https://www.canva.com/help/adjust-video-playback/).

- [ ] Start with fade, slide, rise, pop, pan and zoom. Set entry and exit durations separately from layer visibility. Add cross-dissolve, wipe and dip-to-colour transitions with explicit overlap duration.
- [ ] Add editable position, scale, opacity and rotation keyframes, easing, motion paths, speed changes, freeze frames, video masks, fit/fill and focal-point crop. Make the audio behaviour of speed changes explicit.
- [x] Offer original, editable openers, lower thirds, end cards, vertical promos, tutorials and product demos. Replace placeholders without losing crop or timing. Include simple projects with no third-party footage required.
- [ ] Finish the event promo at 1080p. Compare the preview and exported frames at every transition. Reopen the project, edit the date and export the matching static poster.

### 6. Make repeat work quicker

- [ ] Turn one project into 9:16, 1:1 and 16:9 variations. Preserve title safe areas, manual focal points and per-format overrides. Preview all versions side by side.
- [ ] Extend Bulk create to match local images and clips by filename. Flag duplicate names, short footage, missing media and overflowing text before generating anything. Preserve the original.
- [ ] Add an export queue for selected cuts, thumbnails, captions and sizes. Give each output a meaningful filename and allow retries without rerendering successes. Add short looping GIFs after video timing is reliable.
- [ ] Build a real comparison project. Produce three aspect ratios for three events, fix one guest name once and regenerate only the affected files. Record time, number of manual corrections and any output differences.

## Design improvements alongside video

| Priority | Work | Completion check |
| --- | --- | --- |
| First | [Rich text](https://www.canva.com/help/format-text/), mixed styles, bullets, numbering, paragraph spacing, links and overflow warnings | Paste a styled event schedule, change one word, undo, reopen and check all line breaks. Include long names and right-to-left text. |
| First | Layer search, nested groups, isolation, consistent lock behaviour, equal spacing, numeric transforms and keyboard navigation | Edit a deeply nested logo without moving its frame. Reach every action without a mouse. Changing options never shifts the primary action. |
| Next | [Print preparation](https://www.canva.com/help/margins-bleed-crop-marks/), physical units, bleed preview, crop marks and PDF with selectable text and vector shapes where supported | Check a two-sided A5 flyer at actual size. Inspect PDF page boxes, fonts and transparency. Flag any flattened elements. |
| Next | Nondestructive masks, brush selection, feathering, curves, colour controls and reusable adjustments | Mask a product by hand, replace the source and reopen without losing the original pixels. |
| Next | [Resize variants](https://www.canva.com/help/resize/), local templates and reusable brand components | Generate a post, story and flyer together. Keep an intentional manual crop in one version after a shared edit. |
| Later | Review copies with anchored comments and importable feedback, plus version snapshots with restore | Exchange review files without sending original media or exposing private drafts. Defer hosted multiplayer and its service costs. |

## Initial engineering plan

1. **Time and identity.** Store integer timestamps and rational frame rates. Track source in/out, timeline start, playback rate, layer ID and asset ID independently. Define clip ends as exclusive. Test fractional rates and variable-frame-rate phone clips. Maintain one clock for preview audio and visuals.
2. **Rendering.** Reuse Fabric layer IDs from [the editor](../src/editor.ts) and the layout logic in [the renderer](../src/render.ts). Load each scene once, then evaluate it at the requested time. Interleave video and graphics in their visible order. Keep the editor selection handles out of output.
3. **Files.** Extend [project parsing](../src/project.ts) and [recovery](../src/recovery.ts) with a versioned manifest and separate media files. Keep still designs compatible. Check [browser storage limits and eviction](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria) and offer a portable backup.
4. **Encoding.** Evaluate [WebCodecs](https://developer.mozilla.org/en-US/docs/Web/API/WebCodecs_API/Using_the_WebCodecs_API) with [Mediabunny](https://mediabunny.dev/guide/introduction) for reading and writing containers. Review dependency licences before adoption. Load video code on demand. Bound queued frames and close unused frames. Keep heavy work off the interaction thread.
5. **Pre-implementation evidence.** A local six-frame 720p test in Chrome 159 and Playwright WebKit 27.2 produced encoded H.264 and VP8 chunks. Both also encoded short silent AAC and Opus samples. These were isolated encoder tests. File assembly, real footage, playback, audio sync, device performance and Safari on actual hardware were follow-up checks.

## Release checks

- Keep all existing design tests green. Run video fixtures in Chromium, WebKit and Firefox and verify real Safari and touch devices before claiming support. Document unsupported formats and conversions.
- Include portrait rotation, variable frame rates, silent clips, clipped audio, very short cuts, corrupt inputs, missing files and cancelled exports. Compare selected output frames and decoded audio against known fixtures.
- Test with the network disabled after the first visit. Verify no project media leaves the device. Check that cached app updates preserve local projects and that storage cleanup only removes the selected files.
- Publish a capability table by browser and device. Offer the supported free outputs without a forced watermark or sign-in. Keep advanced settings optional and basic actions visible.

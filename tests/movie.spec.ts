import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { Input, BufferSource, ALL_FORMATS } from "mediabunny";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const click = (p: Page, name: string) => button(p, name).click();
const ready = (p: Page) => expect(p.locator(".busy, .mvBusy")).toHaveCount(0);
const errors = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page: p }) => {
  errors.set(p, []);
  p.on("pageerror", (e) => errors.get(p)!.push(e.message));
  await p.goto("./");
  await expect(button(p, "Create video")).toBeVisible();
});
test.afterEach(({ page: p }) => expect(errors.get(p)).toEqual([]));
async function download(p: Page, action: string) {
  const pending = p.waitForEvent("download", { timeout: 17000 });
  await click(p, action);
  return readFile(await (await pending).path());
}
async function saved(p: Page) {
  return JSON.parse((await download(p, "Save video project")).toString()).suite
    .movie;
}
const media = (p: Page) =>
  p.locator('.movie input[aria-label="Video media files"]');
function tone() {
  const sampleRate = 48000;
  const b = Buffer.alloc(44 + sampleRate * 4);
  b.write("RIFF");
  b.writeUInt32LE(b.length - 8, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sampleRate, 24);
  b.writeUInt32LE(sampleRate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(b.length - 44, 40);
  for (let i = 24000; i < 28800; i++)
    b.writeInt16LE(Math.round(14000 * Math.sin(i * 0.055)), 44 + i * 2);
  return { name: "tick.wav", mimeType: "audio/wav", buffer: b };
}
async function inspect(b: Buffer) {
  const f = new Input({ source: new BufferSource(b), formats: ALL_FORMATS });
  try {
    const v = (await f.getPrimaryVideoTrack())!,
      a = (await f.getPrimaryAudioTrack())!;
    return [
      await v.getDisplayWidth(),
      await v.getDisplayHeight(),
      await v.getCodec(),
      await a.getCodec(),
      Math.round((await v.computeDuration()) * 30),
    ];
  } finally {
    f.dispose();
  }
}
test("A timed flash and click survive MP4, import, WebM and portable project reload", async ({
  page: p,
}) => {
  test.setTimeout(65000);
  await click(p, "Create video");
  await media(p).setInputFiles(tone());
  await ready(p);
  await expect(p.locator(".tl-tc-total")).toHaveText("00:02:00");
  await click(p, "Add title");
  await p.getByLabel("Clip text").fill("FLASH");
  await p
    .getByRole("combobox", { name: "Animation", exact: true })
    .selectOption("Still");
  const seconds = async (label: string, value: string) => {
    await p.getByLabel(label, { exact: true }).fill(value);
    await p.getByLabel(label, { exact: true }).press("Enter");
  };
  await seconds("Start (s)", "0.5");
  await seconds("Duration (s)", "0.1");
  await click(p, "Export video");
  const mp4 = await download(p, "Download MP4");
  expect(await inspect(mp4)).toEqual([1920, 1080, "avc", "aac", 60]);
  await p.reload();
  await click(p, "Create video");
  await media(p).setInputFiles({
    name: "timed.mp4",
    mimeType: "video/mp4",
    buffer: mp4,
  });
  await ready(p);
  await expect(p.locator(".tl-tc-total")).toHaveText("00:02:00");
  const project = await download(p, "Save video project");
  await p.reload();
  await p.locator("input[accept*=aurora]").last().setInputFiles({
    name: "timing.aurora",
    mimeType: "application/json",
    buffer: project,
  });
  await expect(p.locator(".movie")).toBeVisible();
  await click(p, "Play video");
  await expect(p.locator(".tl-tc-now")).not.toHaveText("00:00:00");
  await click(p, "Pause video");
  await click(p, "Export video");
  await click(p, "WebM");
  await click(p, "720p");
  const webm = await download(p, "Download WebM");
  expect(await inspect(webm)).toEqual([1280, 720, "vp8", "opus", 60]);
  const stats = await p.evaluate(async (code) => {
    const bytes = Uint8Array.from(atob(code), (x) => x.charCodeAt(0));
    const v = document.createElement("video");
    v.muted = true;
    const url = URL.createObjectURL(new Blob([bytes], { type: "video/mp4" }));
    v.src = url;
    await new Promise<void>((r, j) => {
      v.onloadedmetadata = () => r();
      v.onerror = () => j(Error("playback"));
    });
    const canvas = document.createElement("canvas"),
      ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    const result: boolean[] = [];
    for (const t of [14, 15, 17, 18]) {
      await new Promise<void>((r) => {
        v.onseeked = () => r();
        v.currentTime = (t + 0.3) / 30;
      });
      ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
      result.push(
        ctx
          .getImageData(0, 0, canvas.width, canvas.height)
          .data.some((n, i) => i % 4 === 0 && n > 180),
      );
    }
    URL.revokeObjectURL(url);
    const audio = new AudioContext();
    const buffer = await audio.decodeAudioData(bytes.buffer);
    await audio.close();
    return [
      result,
      buffer.getChannelData(0).findIndex((v) => Math.abs(v) > 0.04) /
        buffer.sampleRate,
    ] as const;
  }, mp4.toString("base64"));
  expect(stats[0]).toEqual([false, true, true, false]);
  expect(Math.abs(stats[1] - 0.5)).toBeLessThan(1 / 30);
  await click(p, "Clip");
  await click(p, "Freeze on current frame");
  await p.getByRole("combobox", { name: "Clip mask" }).selectOption("Circle");
  const frozen = await saved(p);
  expect(frozen.clips[0]).toMatchObject({ frozen: true, mask: "Circle" });
  await click(p, "Export video");
  await click(p, "540p");
  const still = await download(p, "Download MP4");
  const output = new Input({
    source: new BufferSource(still),
    formats: ALL_FORMATS,
  });
  expect(await output.getPrimaryAudioTrack()).toBeNull();
  expect(
    Math.round(
      (await (await output.getPrimaryVideoTrack())!.computeDuration()) * 30,
    ),
  ).toBe(60);
  output.dispose();
  await click(p, "Clip");
  await click(p, "Resume motion from frame");
  const resumed = await saved(p);
  expect(resumed.clips[0]).toMatchObject({
    offset: 0,
    length: 60,
    frozen: false,
  });
});
test("Scene split, keyframes, shift stepping, locks, undo and redo", async ({
  page: p,
}) => {
  await click(p, "Create Afterglow");
  await click(p, "Video");
  await expect(p.locator(".tl-tc-total")).toHaveText("00:04:00");
  await click(p, "Clip");
  await click(p, "Add key");
  await click(p, "Next frame");
  await p.keyboard.press("Shift+ArrowRight");
  await expect(p.locator(".tl-tc-now")).toHaveText("00:01:01");
  await click(p, "Add key");
  await click(p, "Split at playhead (S)");
  const m = await saved(p);
  expect(m.clips.map((c: any) => c.length)).toEqual([31, 89]);
  await click(p, "Lock clip");
  await expect(button(p, "Delete clip")).toBeDisabled();
  await click(p, "Undo video edit");
  await click(p, "Undo video edit");
  expect((await saved(p)).clips[0].keys).toHaveLength(2);
  await click(p, "Redo video edit");
  expect((await saved(p)).clips).toHaveLength(2);
  await click(p, "Back to design");
  await expect(p.locator(".sheet")).toHaveCount(1);
});
test("Import SRT, split and merge a cue, export VTT and keep captions editable", async ({
  page: p,
}) => {
  await click(p, "Create Afterglow");
  await click(p, "Video");
  await click(p, "Captions");
  await p
    .locator(".mvPanel input[type=file]")
    .first()
    .setInputFiles({
      name: "a.srt",
      mimeType: "text/plain",
      buffer: Buffer.from(
        "1\n00:00:00,120 --> 00:00:02,000\nMeet us at sunrise\n\n2\n00:00:02,010 --> 00:00:03,000\nIn the courtyard\n",
      ),
    });
  await expect(p.getByLabel("Cue 1 text")).toHaveValue("Meet us at sunrise");
  await click(p, "Split cue 1");
  await expect(p.getByLabel("Cue 3 text")).toBeVisible();
  await click(p, "Merge cue 1 with next");
  await p.getByLabel("Cue 1 text").fill("Meet at nine");
  await p.getByLabel("Cue 1 text").blur();
  const file = await download(p, "Download captions as VTT");
  expect(file.toString()).toContain("WEBVTT");
  expect(file.toString()).toContain("Meet at nine");
  expect(
    (await saved(p)).clips.filter((c: any) => c.kind === "caption"),
  ).toHaveLength(2);
});
test("Audio editing and invalid files leave the source intact", async ({
  page: p,
}) => {
  await click(p, "Create video");
  await media(p).setInputFiles(tone());
  await ready(p);
  await click(p, "Clip");
  await click(p, "Mute");
  await p
    .getByRole("combobox", { name: "Speed", exact: true })
    .selectOption("2");
  const first = await saved(p);
  expect(first.clips[0]).toMatchObject({ muted: true, length: 30, rate: 2 });
  await media(p).setInputFiles({
    name: "oops.mp4",
    mimeType: "video/mp4",
    buffer: Buffer.from("broken"),
  });
  await ready(p);
  await expect(p.locator(".toast")).toBeVisible();
  expect(await saved(p)).toEqual(first);
});
test("Resize copies retains editable layers and undoes the whole batch", async ({
  page: p,
}) => {
  await click(p, "Create Afterglow");
  await click(p, "File");
  await click(p, "Resize copies");
  await p.getByRole("checkbox", { name: /Instagram post/ }).click();
  await p.getByRole("checkbox", { name: /^A4 2480/ }).click();
  await click(p, "Create 2 copies");
  await ready(p);
  await expect(p.locator(".sheet")).toHaveCount(3);
  await click(p, "File");
  const data = JSON.parse((await download(p, "Save project")).toString());
  expect(new Set(data.pages.map((v: any) => v.json.objects[0].uid)).size).toBe(
    3,
  );
  await p.keyboard.press("Control+z");
  await ready(p);
  await expect(p.locator(".sheet")).toHaveCount(1);
});
test("Local project snapshot, duplicate and trash recovery survive reload", async ({
  page: p,
}) => {
  await click(p, "Create Afterglow");
  await click(p, "File");
  await click(p, "My projects");
  await click(p, "Save first snapshot");
  await p.getByLabel("Project name", { exact: true }).fill("Solstice");
  await click(p, "Save project");
  await click(p, "Duplicate Solstice");
  await expect(p.getByLabel(/^Duplicate Solstice/)).toHaveCount(2);
  await click(p, "Move Solstice to Trash");
  await expect(p.getByRole("button", { name: /^Trash 1/ })).toBeVisible();
  await p.reload();
  await click(p, "My projects");
  await p.getByRole("button", { name: /^Trash/ }).click();
  await click(p, "Restore");
  await p.getByRole("button", { name: /^All projects/ }).click();
  await expect(p.getByLabel(/^Duplicate Solstice/)).toHaveCount(2);
});
test("Phone can edit a vertical title and get back to design", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 375, height: 740 });
  await click(p, "Create video");
  await click(p, "Add title");
  await p.getByLabel("Clip text").fill("Open air");
  await click(p, "Close video panel");
  await click(p, "9:16");
  const v = await saved(p);
  expect(v.width).toBeLessThan(v.height);
  expect(v.clips[0].text).toBe("Open air");
  const c = (await p.locator(".mvStage canvas").boundingBox())!;
  expect(Math.abs(c.width / c.height - 9 / 16)).toBeLessThan(0.01);
  await click(p, "Back to design");
  await expect(button(p, "Download")).toBeVisible();
});
test("Photo columns validate local filenames and keep frame replacements editable", async ({
  page: p,
}) => {
  await click(p, "X post");
  await click(p, "Frames");
  await click(p, "Add 2 Columns collage (2 frames)");
  await click(p, "File");
  await click(p, "Bulk create");
  await p
    .getByLabel("CSV or TSV data")
    .fill("Photo,Artist\npreview.png,Sam\npreview.png,Tom");
  await p.getByLabel("Photo column for frame 1").selectOption("0");
  await expect(button(p, "Generate 2 pages")).toBeDisabled();
  await p.getByLabel("Batch photos").setInputFiles("preview.png");
  await click(p, "Generate 2 pages");
  await ready(p);
  await click(p, "File");
  const data = JSON.parse((await download(p, "Save project")).toString());
  expect(
    data.pages.map((v: any) =>
      v.json.objects.map((o: any) => o.photoFrame.state),
    ),
  ).toEqual([
    ["empty", "empty"],
    ["filled", "empty"],
    ["filled", "empty"],
  ]);
  expect(data.assets).toHaveLength(1);
});
test("Selected words keep inline formatting and layers can be found by text", async ({
  page: p,
}) => {
  await click(p, "X post");
  await click(p, "Add text (T)");
  await p.keyboard.type("Winter light");
  for (let i = 0; i < 5; i++) await p.keyboard.press("Shift+ArrowLeft");
  await p.keyboard.press("Control+i");
  await p.keyboard.press("Escape");
  await click(p, "File");
  const doc = JSON.parse((await download(p, "Save project")).toString());
  expect(doc.pages[0].json.objects[0].styles).toContainEqual(
    expect.objectContaining({
      start: 7,
      end: 12,
      style: expect.objectContaining({ fontStyle: "italic" }),
    }),
  );
  await click(p, "Layers");
  await p.getByPlaceholder("Search layers or text").fill("summer");
  await expect(p.locator(".layerList .layer")).toHaveCount(0);
  await p.getByPlaceholder("Search layers or text").fill("Winter");
  await expect(p.locator(".layerList .layer")).toHaveCount(1);
  await click(p, "Typography");
  await click(p, "Numbered list");
  await click(p, "File");
  const second = JSON.parse((await download(p, "Save project")).toString());
  expect(second.pages[0].json.objects[0].text).toBe("1. Winter light");
});
test("Animated scenes stay editable and a drag in the preview updates the selected clip", async ({
  page: p,
}) => {
  await click(p, "Create video");
  await click(p, "Animate Night shift");
  await expect(p.locator(".tl-tc-total")).toHaveText("00:05:00");
  await click(p, "Add title");
  const b = (await p.locator(".mvStage canvas").boundingBox())!;
  await p.mouse.move(b.x + b.width * 0.5, b.y + b.height * 0.5);
  await p.mouse.down();
  await p.mouse.move(b.x + b.width * 0.6, b.y + b.height * 0.57, { steps: 4 });
  await p.mouse.up();
  const project = JSON.parse(
    (await download(p, "Save video project")).toString(),
  );
  const m = project.suite.movie;
  expect(m.height).toBeGreaterThan(m.width);
  expect(m.clips[1].x).toBeCloseTo(0.1, 1);
  expect(Object.keys(m.clips[0].layers).length).toBeGreaterThan(0);
  expect(
    project.pages.find((v: any) => v.id === m.clips[0].page).json.objects
      .length,
  ).toBeGreaterThan(3);
  await click(p, "Back to design");
  await expect(p.locator(".sheet")).toHaveCount(2);
  await click(p, "Video");
  await expect(p.locator(".tl-tc-total")).toHaveText("00:05:00");
});
test("Print setup produces crop marks, exact sheet size and a sanitised SVG with live type", async ({
  page: p,
}) => {
  await click(p, "Create Afterglow");
  await click(p, "File");
  await click(p, "Print setup");
  await p.getByLabel("3 mm bleed").check();
  const pdf = await download(p, "Download print PDF");
  const box = pdf
    .toString("latin1")
    .match(/\/MediaBox\s*\[0\.? 0\.? ([\d.]+) ([\d.]+)/);
  expect(box).toBeTruthy();
  expect(Number(box![1])).toBeCloseTo(1200 + (18 * 72) / 25.4, 1);
  expect(Number(box![2])).toBeCloseTo(675 + (18 * 72) / 25.4, 1);
  await p.evaluate(() => {
    window.print = () => {
      const target = document.querySelector("#printSheet")!;
      document.body.dataset.printout = JSON.stringify({
        title: target.querySelector("svg")?.textContent,
        images: target.querySelectorAll("svg image").length,
        script: !!target.querySelector("script"),
      });
    };
  });
  await click(p, "File");
  await click(p, "Print setup");
  await click(p, "Print current page as SVG");
  await ready(p);
  const output = JSON.parse(
    (await p.locator("body").getAttribute("data-printout")) ?? "null",
  );
  expect(output.title).toMatch(/Afterglow/);
  expect(output.images).toBe(1);
  expect(output.script).toBe(false);
  await expect(p.locator("#printSheet")).toHaveCount(0);
});
test("Voiceover failure keeps the caption and clip editors available", async ({
  page: p,
}) => {
  await p.addInitScript(() =>
    Object.defineProperty(navigator, "mediaDevices", {
      value: {
        getUserMedia: async () => {
          throw new DOMException("Denied", "NotAllowedError");
        },
      },
    }),
  );
  await click(p, "Create video");
  await click(p, "Voiceover");
  await expect(p.getByRole("tab", { name: "Voiceover" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await p
    .getByRole("button", {
      name: /allow microphone|enable microphone|connect microphone|request microphone/i,
    })
    .click();
  await expect(p.getByText(/microphone access was denied/i)).toBeVisible();
  await click(p, "Media");
  await click(p, "Add title");
  await expect(p.getByLabel("Clip text")).toBeVisible();
});
test("Batch video ZIP contains distinct landscape, portrait and square video files", async ({
  page: p,
}) => {
  const { unzipSync } = await import("fflate");
  await click(p, "Create video");
  await click(p, "Add title");
  const len = p.getByLabel("Duration (s)", { exact: true });
  await len.fill("0.4");
  await len.press("Enter");
  await click(p, "Export video");
  await click(p, "540p");
  await p.getByLabel("Export three sizes as a ZIP").check();
  const zip = unzipSync(await download(p, "Download video ZIP"));
  expect(Object.keys(zip)).toEqual([
    "960x540.mp4",
    "540x960.mp4",
    "960x960.mp4",
  ]);
  for (const [name, bytes] of Object.entries(zip)) {
    const file = new Input({
      formats: ALL_FORMATS,
      source: new BufferSource(bytes),
    });
    const track = (await file.getPrimaryVideoTrack())!;
    expect(
      (await track.getDisplayWidth()) +
        "x" +
        (await track.getDisplayHeight()) +
        ".mp4",
    ).toBe(name);
    expect(Math.round((await track.computeDuration()) * 30)).toBe(12);
    file.dispose();
  }
});
test("Volume keys, solo and cancellation keep a video project editable", async ({
  page: p,
}) => {
  await click(p, "Create video");
  await media(p).setInputFiles(tone());
  await ready(p);
  await click(p, "Clip");
  await click(p, "Add level");
  await click(p, "Next frame");
  await p.getByRole("slider", { name: /Volume/ }).press("ArrowLeft");
  await click(p, "Solo");
  const project = await saved(p);
  expect(project.clips[0].levels).toHaveLength(2);
  expect(project.clips[0].solo).toBe(true);
  await click(p, "Media");
  await click(p, "Animate Afterglow");
  await click(p, "Export video");
  await click(p, "Download MP4");
  await click(p, "Cancel export");
  await expect(p.locator(".toast")).toHaveText("Export cancelled");
  await ready(p);
  const after = await saved(p);
  expect(after.clips).toHaveLength(2);
});
test("A synthetic voice take can be reviewed, inserted and released without a real microphone", async ({
  page: p,
}) => {
  await p.addInitScript(() =>
    Object.defineProperty(navigator, "mediaDevices", {
      value: {
        getUserMedia: async () => {
          const ac = new AudioContext();
          await ac.resume();
          const osc = ac.createOscillator(),
            dest = ac.createMediaStreamDestination();
          osc.connect(dest);
          osc.start();
          (window as any).testTrack = dest.stream.getAudioTracks()[0];
          return dest.stream;
        },
      },
    }),
  );
  await p.reload();
  await click(p, "Create video");
  await click(p, "Voiceover");
  await click(p, "Enable microphone");
  await click(p, "Off");
  await click(p, "Record");
  await expect(button(p, "Stop recording")).toBeVisible();
  await p.waitForTimeout(820);
  await click(p, "Stop recording");
  await click(p, "Insert on timeline");
  await expect(p.locator(".tl-clip").first()).toBeVisible();
  await click(p, "Close video panel");
  await expect
    .poll(() => p.evaluate(() => (window as any).testTrack.readyState))
    .toBe("ended");
  const m = await saved(p);
  expect(m.clips[0].kind).toBe("audio");
  expect(m.clips[0].length).toBeGreaterThan(5);
});
test("Dragging a trim handle and moving the playhead changes only the intended range", async ({
  page: p,
}) => {
  await click(p, "Create Afterglow");
  await click(p, "Video");
  await click(p, "Add page 1 to video");
  await expect(p.locator(".tl-tc-total")).toHaveText("00:08:00");
  const handle = p.locator(".tl-trim-right").last();
  const rect = (await handle.boundingBox())!;
  await p.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await p.mouse.down();
  await p.mouse.move(rect.x - 120, rect.y + rect.height / 2, { steps: 7 });
  await p.mouse.up();
  const movie = await saved(p);
  expect(movie.clips[0].length).toBe(120);
  expect(movie.clips[1].start).toBe(120);
  expect(movie.clips[1].length).toBeLessThan(118);
  await expect(button(p, "Clip")).toHaveAttribute("aria-pressed", "true");
  await p
    .getByRole("combobox", { name: "Transition" })
    .selectOption("Dissolve");
  expect((await saved(p)).clips[1].start).toBe(108);
});

import { useState, useRef, useMemo } from "react";
import {
  Monitor,
  Tablet,
  Smartphone,
  ArrowUp,
  ArrowDown,
  Plus,
  Trash2,
  ImagePlus,
  Download,
  PanelLeft,
  Copy,
} from "lucide-react";
import { Editor, dataURL, saveBlob } from "./editor";
import { esc, Site, WebBlock, uid, imageSrc, linkTo } from "./project";
import { Source, notePicture, summary } from "./links";
import { Icon, Options, Swatch } from "./controls";
import { artwork } from "./art";
const examples: Record<string, string> = {};
function pic(name: string) {
  return (examples[name] ??= artwork(name));
}
const url = (s: string) =>
  /^((https?:\/\/)|mailto:|tel:|#)/i.test(s) ? esc(s) : "#";
export function siteHTML(site: Site) {
  const { sections, style, dark, accent } = site;
  const img = (b: WebBlock, i: number) =>
    b.image === undefined && b.id.startsWith("example")
      ? pic(i % 2 ? "Alpine" : "Afterglow")
      : b.image;
  const title = esc(site.brand);
  const html = sections
    .map((b, i) => {
      const photo = img(b, i),
        tag = i ? "h2" : "h1";
      return (
        '<section id="section-' +
        (i + 1) +
        '" class="' +
        (i ? "story" : "hero") +
        (photo ? " hasPic" : "") +
        " layout" +
        (b.layout || "Auto") +
        '"><div class="copy"><small>' +
        String(i + 1).padStart(2, "0") +
        " / " +
        String(sections.length).padStart(2, "0") +
        "</small><" +
        tag +
        ">" +
        esc(b.title) +
        "</" +
        tag +
        "><p>" +
        esc(b.body) +
        "</p>" +
        (b.action
          ? '<a class="link" href="' +
            url(b.href || "") +
            '">' +
            esc(b.action) +
            " &nbsp; ↗</a>"
          : "") +
        "</div>" +
        (photo
          ? '<img alt="' + esc(b.alt ?? b.title) + '" src="' + photo + '">'
          : "") +
        "</section>"
      );
    })
    .join("");
  return (
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    title +
    '</title><meta name="description" content="' +
    esc(site.description) +
    '"><style>' +
    `*{box-sizing:border-box}html{scroll-behavior:smooth}body{--paper:${dark ? "#19191c" : "#f7f5ef"};--ink:${dark ? "#f7f5ef" : "#242025"};--accent:${accent};background:var(--paper);color:var(--ink);margin:0;font:1rem/1.55 system-ui,sans-serif;overflow-wrap:anywhere}header,footer{display:flex;gap:20px;align-items:center;justify-content:space-between;padding:22px 6%;flex-wrap:wrap}header strong{font:600 1.5rem Georgia;letter-spacing:-1px}header strong:before{content:'';display:inline-block;width:.54em;height:.54em;border-radius:50%;margin-right:.4em;background:var(--accent)}nav{display:flex;gap:1.4em;flex-wrap:wrap;font-size:.8125rem}a{color:inherit;text-decoration:none}a:hover{text-decoration:underline}section{padding:6%;border-top:1px solid color-mix(in srgb,var(--ink) 18%,transparent)}.hasPic{display:grid;grid-template-columns:1fr 1fr;align-items:center;gap:6vw}.story:nth-child(even) img{order:-1}img{width:100%;aspect-ratio:1.25;display:block;object-fit:cover}h1,h2{font:normal clamp(3.0rem,8.2vw,9.25rem)/.98 Georgia;letter-spacing:-.064em;text-wrap:balance;margin:22px 0}h2{font-size:clamp(2.125rem,5vw,5.0rem)}p{max-width:52ch;line-height:1.7;white-space:pre-line}small{font:.75rem monospace;letter-spacing:.11em}.link{border-bottom:2px solid var(--accent);display:inline-block;font-size:.875rem;font-weight:600;padding:8px 0;margin-top:18px}footer{border-top:1px solid currentColor;font-size:.875rem}
 .Journal .hero img{aspect-ratio:1/1.12;border-radius:46vw 46vw 0 0}.Journal .story:not(.hasPic){padding-left:33%}
 .Studio{--paper:${dark ? "#121314" : "#fafafa"}}.Studio h1,.Studio h2,.Studio header strong{font-family:Arial,sans-serif;font-weight:750}.Studio .hero{display:block}.Studio .hero h1{font-size:clamp(3.25rem,11vw,13.125rem)}.Studio .hero img{margin-top:40px;aspect-ratio:2.6}.Studio .story{display:block}.Studio .story img{margin-top:1.5rem}.Studio main{display:grid;grid-template-columns:1fr 1fr;padding:0 6%;gap:3vw}.Studio section{padding:4vw 0}.Studio .hero{grid-column:1/-1}
 .Exhibit .hero{display:grid;place-items:center;text-align:center;min-height:68vh;position:relative;isolation:isolate}.Exhibit .hero.hasPic{color:white;grid-template-columns:1fr}.Exhibit .hero img,.Exhibit .hasPic.hero:before{position:absolute;inset:0;width:100%;height:100%;z-index:-2}.Exhibit .hasPic.hero:before{content:"";background:#130f28a8;z-index:-1}.Exhibit .hero h1{font-style:italic;font-size:clamp(3.125rem,10vw,10.625rem)}.Exhibit p{margin-inline:auto}.Exhibit .story{text-align:center}
 body main .layoutLeft.hasPic,body main .layoutRight.hasPic{display:grid;grid-template-columns:1fr 1fr;gap:5vw}main .layoutLeft img{order:-1}main .layoutRight img{order:2}body main .layoutFull{display:block;grid-column:1/-1}body main .layoutFull img{margin-top:2rem;aspect-ratio:2.6;border-radius:0}body main .layoutInset{display:block;grid-column:1/-1;text-align:center;padding-inline:15%}body main .layoutInset img{margin-top:2rem;aspect-ratio:1.65;border-radius:1.5rem}.layoutInset p{margin-inline:auto}
 ${site.heading && site.heading !== "Theme" ? "body main h1,body main h2,body header strong{font-family:" + { Serif: "Georgia,serif", Sans: "system-ui,sans-serif", Mono: "ui-monospace,monospace" }[site.heading] + "}" : ""}
 @media(max-width:640px){body main section.hasPic.layoutLeft,body main section.hasPic.layoutRight{display:block}body main section.hasPic.layoutInset{padding-inline:6%}}
 @media(max-width:640px){.hasPic,.Studio main{display:block}section{padding-block:48px}.story img,.Journal .hero img{margin-top:32px;aspect-ratio:1.35}.Journal .story:not(.hasPic){padding-left:6%}nav{gap:14px}.Studio section{padding:28px 0}}@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}` +
    '</style></head><body id="top" class="' +
    style +
    '"><header><strong>' +
    title +
    "</strong><nav>" +
    sections
      .slice(1, 4)
      .map(
        (b, i) =>
          '<a href="#section-' +
          (i + 2) +
          '">' +
          esc(b.title.slice(0, 30)) +
          "</a>",
      )
      .join("") +
    "</nav></header><main>" +
    html +
    "</main><footer><span>" +
    title +
    '</span><a href="#top">Back to top ↑</a></footer></body></html>'
  );
}
export function Website({ ed }: { ed: Editor }) {
  const site = ed.suite.site,
    sections = site.sections;
  const [idx, I] = useState(0),
    [width, W] = useState(0),
    [show, S] = useState(innerWidth > 750);
  const i = Math.min(idx, sections.length - 1),
    b = sections[i];
  const file = useRef<HTMLInputElement>(null);
  const html = useMemo(() => siteHTML(site), [site]);
  const patch = (v: Partial<Site>, key = "") =>
    ed.patch({ site: { ...site, ...v } }, key);
  function update(obj: Partial<WebBlock>) {
    patch(
      { sections: sections.map((o) => (o.id === b.id ? { ...o, ...obj } : o)) },
      "web" + i + Object.keys(obj).join(),
    );
  }
  function move(d: number) {
    const list = [...sections];
    list.splice(i, 1);
    list.splice(i + d, 0, b);
    I(i + d);
    patch({ sections: list });
  }
  return (
    <div className="modeBody">
      {show && (
        <div className="libraryPane scrollable">
          <div className="row">
            <h2>Website</h2>
            <span className="grow" />
            <Icon
              title="Hide settings"
              icon={PanelLeft}
              onClick={() => S(false)}
            />
          </div>
          <Options
            items={["Journal", "Studio", "Exhibit"]}
            value={site.style}
            set={(s) => patch({ style: s as Site["style"] })}
          />
          <div className="row">
            <input
              aria-label="Website name"
              className="grow"
              value={site.brand}
              onChange={(e) => patch({ brand: e.target.value }, "webname")}
            />
            <Swatch color={site.accent} set={(accent) => patch({ accent })} />
          </div>
          <div className="row">
            <label>
              <input
                type="checkbox"
                checked={site.dark}
                onChange={() => patch({ dark: !site.dark })}
              />{" "}
              Dark background
            </label>
          </div>
          <details>
            <summary>Typography &amp; search</summary>
            <Options
              items={["Theme", "Serif", "Sans", "Mono"]}
              value={site.heading || "Theme"}
              set={(heading) => patch({ heading: heading as Site["heading"] })}
            />
            <h3>Search description</h3>
            <textarea
              aria-label="Website description"
              rows={3}
              value={site.description}
              onChange={(e) => patch({ description: e.target.value }, "desc")}
            />
          </details>
          <div className="row">
            <h3>Sections</h3>
            <span className="grow" />
            <Icon
              icon={Plus}
              title="Add section"
              onClick={() => {
                I(sections.length);
                patch({
                  sections: [
                    ...sections,
                    { id: uid(), title: "New section", body: "" },
                  ],
                });
              }}
            />
          </div>
          <div className="sectionList">
            {sections.map((s, k) => (
              <button
                className={i === k ? "chosen" : ""}
                key={s.id}
                onClick={() => I(k)}
              >
                {k + 1} <span>{s.title || "Untitled"}</span>
              </button>
            ))}
          </div>
          <div className="row">
            <Icon
              title="Move up"
              icon={ArrowUp}
              disabled={!i}
              onClick={() => move(-1)}
            />
            <Icon
              title="Move down"
              icon={ArrowDown}
              disabled={i === sections.length - 1}
              onClick={() => move(1)}
            />
            <Icon
              title="Duplicate section"
              icon={Copy}
              onClick={() => {
                const list = sections.slice();
                list.splice(i + 1, 0, { ...b, id: uid() });
                patch({ sections: list });
                I(i + 1);
              }}
            />
            <Icon
              title="Remove section"
              icon={Trash2}
              disabled={sections.length === 1}
              onClick={() =>
                patch({ sections: sections.filter((x) => x !== b) })
              }
            />
          </div>
          <Source
            ed={ed}
            link={b.link}
            local={b.title + " · " + b.body}
            change={(p, keep) =>
              update({
                link: p ? linkTo(p) : undefined,
                ...(p && !keep
                  ? { title: p.title, body: summary(p), image: notePicture(p) }
                  : {}),
              })
            }
          />
          <label className="row">
            Layout{" "}
            <select
              className="grow"
              aria-label="Section layout"
              value={b.layout || "Auto"}
              onChange={(e) =>
                update({ layout: e.target.value as WebBlock["layout"] })
              }
            >
              {["Auto", "Left", "Right", "Full", "Inset"].map((v, i) => (
                <option key={v} value={v}>
                  {
                    [
                      "Follow theme",
                      "Image left",
                      "Image right",
                      "Full width",
                      "Centred feature",
                    ][i]
                  }
                </option>
              ))}
            </select>
          </label>
          <input
            aria-label="Heading"
            value={b.title}
            placeholder="Heading"
            onChange={(e) => update({ title: e.target.value })}
          />
          <textarea
            aria-label="Section text"
            value={b.body}
            rows={4}
            placeholder="Section text"
            onChange={(e) => update({ body: e.target.value })}
          />
          <input
            aria-label="Button label"
            value={b.action || ""}
            placeholder="Optional button label"
            onChange={(e) => update({ action: e.target.value })}
          />
          {b.action && (
            <input
              aria-label="Link"
              value={b.href || ""}
              placeholder="https:// or #section-2"
              onChange={(e) => update({ href: e.target.value })}
            />
          )}
          {(b.image || b.id.startsWith("example")) && (
            <input
              aria-label="Image description"
              placeholder="Image description"
              value={b.alt || ""}
              onChange={(e) => update({ alt: e.target.value })}
            />
          )}
          <input
            type="file"
            ref={file}
            hidden
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file)
                ed.run(async () =>
                  update({ image: imageSrc.parse(await dataURL(file)) }),
                );
              e.target.value = "";
            }}
          />
          <div className="row">
            <button
              className="outline grow"
              onClick={() => file.current?.click()}
            >
              <ImagePlus size={16} />
              Picture
            </button>
            <button
              className="outline grow"
              onClick={() =>
                update({
                  image: ed.bitmap(Math.min(1, 1600 / ed.w)).toDataURL(),
                })
              }
            >
              Use canvas
            </button>
            <Icon
              title="Remove picture"
              icon={Trash2}
              onClick={() => update({ image: undefined, id: uid() })}
            />
          </div>
        </div>
      )}
      <div className="desk">
        <div className="toolRow">
          <Icon
            icon={PanelLeft}
            title="Site settings"
            onClick={() => S(!show)}
          />
          <span className="grow" />
          {[Monitor, Tablet, Smartphone].map((Ic, i) => (
            <Icon
              key={i}
              icon={Ic}
              title={["Desktop", "Tablet", "Phone"][i]}
              active={width === i}
              onClick={() => W(i)}
            />
          ))}
          <span className="grow" />
          <button
            className="primary"
            onClick={() =>
              saveBlob(new Blob([html], { type: "text/html" }), "index.html")
            }
          >
            <Download size={16} />
            Export HTML
          </button>
        </div>
        <div className="sitePreview">
          <iframe
            title="Website preview"
            style={{ width: ["100%", "768px", "390px"][width] }}
            sandbox=""
            srcDoc={html}
          />
        </div>
      </div>
    </div>
  );
}

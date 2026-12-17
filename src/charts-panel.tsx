import { useState, useEffect, useRef } from "react";
import { ArrowLeft, Table2, Plus, X, Check } from "lucide-react";
import { Editor } from "./editor";
import { Icon, SearchBox, Options, Swatch } from "./controls";
import {
  Chart,
  categories,
  chartCard,
  parseRows,
  multi,
  circular,
  palettes,
  sample,
  xy,
} from "./charts";
export function Charts({ ed }: { ed: Editor }) {
  const current = ed.active?.chart;
  const [draft, set] = useState<Chart | undefined>(current),
    [q, search] = useState(""),
    [tab, T] = useState("Data");
  const anchor = useRef<HTMLDivElement>(null);
  useEffect(() => {
    set(current);
  }, [current]);
  useEffect(() => T("Data"), [ed.active?.uid]);
  useEffect(() => {
    const panel = anchor.current?.closest(".panel");
    if (panel) panel.scrollTop = 0;
  }, [!!draft, current]);
  const top = <div className="chartAnchor" ref={anchor} />;
  function insert(spec: Chart) {
    try {
      ed.putChart(spec);
    } catch (e) {
      ed.toast((e as Error).message);
    }
  }
  if (!draft) {
    const groups = Object.entries(categories)
      .map(([name, items]) => ({
        name,
        items: items.filter((s) =>
          (s + " " + name).toLowerCase().includes(q.trim().toLowerCase()),
        ),
      }))
      .filter((g) => g.items.length);
    return (
      <>
        {top}
        <SearchBox q={q} set={search} placeholder="Search charts" />
        <button
          className="wide outline"
          onClick={() => {
            ed.select([]);
            set({
              ...sample("Bar"),
              data: "\t\n\t\n\t\n\t",
              names: ["Label", "Value"],
            });
          }}
        >
          <Table2 size={17} />
          Start with data
        </button>
        {!groups.length && <p>No charts match that search.</p>}
        {groups.map(({ name, items }) => (
          <section className="chartSection" key={name}>
            <h3>{name}</h3>
            <div className="chartGrid">
              {items.map((id) => (
                <button
                  key={id}
                  className="chartCard"
                  onClick={() => {
                    ed.select([]);
                    insert(sample(id));
                  }}
                >
                  <img alt="" src={chartCard(id)} />
                  <span>{id}</span>
                </button>
              ))}
            </div>
          </section>
        ))}
      </>
    );
  }
  function update(patch: Partial<Chart>) {
    set({ ...draft!, ...patch });
  }
  const { kind: k } = draft,
    isMulti = multi(k),
    isXY = xy(k);
  const rows = parseRows(draft.data);
  const count = isMulti
    ? Math.max(2, ...rows.map((r) => r.length))
    : k === "Bubble"
      ? 3
      : 2;
  const headers = Array.from(
    { length: count },
    (_, i) =>
      draft.names?.[i] ||
      (isXY ? ["X", "Y", "Size"][i] : i ? "Series " + i : "Label"),
  );
  function store(grid: string[][], extra?: Partial<Chart>) {
    update({ data: grid.map((r) => r.join("\t")).join("\n"), ...extra });
  }
  function paste(e: React.ClipboardEvent) {
    const source = e.clipboardData.getData("text/plain").trim();
    if (!/[,;\t\n]/.test(source)) return;
    e.preventDefault();
    const grid = parseRows(source);
    const header =
      grid.length > 1 && grid[0][1] && !Number.isFinite(Number(grid[0][1]))
        ? grid.shift()
        : undefined;
    const convert = grid.some((r) => r.length > 2) && !isMulti && !isXY;
    store(grid, {
      names: header || draft?.names,
      ...(convert ? { kind: "Grouped" } : {}),
    });
  }
  const toggle = (
    field: "values" | "labels" | "grid" | "legend",
    text: string,
  ) => (
    <label className="chartCheck">
      <input
        type="checkbox"
        checked={draft[field] ?? field !== "values"}
        onChange={(e) => update({ [field]: e.target.checked })}
      />
      {text}
    </label>
  );
  return (
    <>
      {top}
      <div className="row">
        <Icon
          title="Browse charts"
          icon={ArrowLeft}
          onClick={() => {
            ed.select([]);
            set(undefined);
            search("");
          }}
        />
        <select
          aria-label="Chart type"
          className="grow"
          value={draft.kind}
          onChange={(e) => {
            const kind = e.target.value;
            update({ kind });
          }}
        >
          {Object.entries(categories).map(([name, items]) => (
            <optgroup key={name} label={name}>
              {items.map((key) => (
                <option key={key}>{key}</option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>
      <Options items={["Data", "Customise"]} value={tab} set={T} />
      {tab === "Data" ? (
        <>
          <div className="chartTable" onPaste={paste}>
            <table>
              <thead>
                <tr>
                  {headers.map((s, j) => (
                    <th key={j}>
                      <input
                        aria-label={"Column " + (j + 1)}
                        value={s}
                        maxLength={32}
                        onChange={(e) => {
                          headers[j] = e.target.value;
                          update({ names: headers });
                        }}
                      />
                    </th>
                  ))}
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    {headers.map((s, j) => (
                      <td key={j}>
                        <input
                          value={r[j] || ""}
                          maxLength={j ? 18 : 48}
                          aria-label={s + " " + (i + 1)}
                          inputMode={j || isXY ? "decimal" : "text"}
                          onChange={(e) => {
                            r[j] = e.target.value;
                            store(rows);
                          }}
                        />
                      </td>
                    ))}
                    <td>
                      <Icon
                        icon={X}
                        title={"Delete row " + (i + 1)}
                        onClick={() => {
                          rows.splice(i, 1);
                          store(rows);
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="row">
            <button
              className="outline grow"
              disabled={rows.length >= 32}
              onClick={() => store([...rows, ["", ""]])}
            >
              <Plus size={15} />
              Row
            </button>
            {isMulti && (
              <>
                <button
                  className="outline grow"
                  disabled={count >= 4}
                  onClick={() =>
                    store(
                      rows.map((r) => [
                        ...headers.map((_, i) => r[i] || ""),
                        "",
                      ]),
                    )
                  }
                >
                  <Plus size={15} />
                  Series
                </button>
                {count > 2 && (
                  <Icon
                    title="Remove last series"
                    icon={X}
                    onClick={() =>
                      store(
                        rows.map((r) => r.slice(0, count - 1)),
                        { names: headers.slice(0, -1) },
                      )
                    }
                  />
                )}
              </>
            )}
          </div>
          <p>
            Paste up to 32 rows from a spreadsheet into any cell to replace the
            table.
            {k === "Radar" || k === "Rose"
              ? " Use 3 to 16 rows."
              : k === "Waterfall"
                ? " Use negative numbers for decreases."
                : k === "Bar & line"
                  ? " The first series draws bars and the rest draw lines."
                  : k === "Radial bars"
                    ? " Use up to 14 rows."
                    : isXY
                      ? " Use numeric X and Y coordinates."
                      : isMulti
                        ? " Compare up to three series."
                        : ""}
          </p>
        </>
      ) : (
        <>
          <input
            aria-label="Chart title"
            placeholder="Chart title"
            maxLength={72}
            value={draft.title || ""}
            onChange={(e) => update({ title: e.target.value })}
          />
          <div className="row">
            <b>First colour</b>
            <span className="grow" />
            <Swatch color={draft.color} set={(color) => update({ color })} />
          </div>
          <div className="chartPalettes">
            {palettes.map((colors, i) => (
              <button
                key={i}
                aria-label={"Palette " + (i + 1)}
                onClick={() => update({ palette: i, color: colors[0] })}
              >
                {colors.slice(0, 5).map((c) => (
                  <span key={c} style={{ background: c }} />
                ))}
                {(draft.palette || 0) === i && <Check size={15} />}
              </button>
            ))}
          </div>
          <b>Background</b>
          <Options
            items={["White", "Dark", "Transparent"]}
            value={draft.background || "White"}
            set={(background) => update({ background })}
          />
          {!circular(k) && k !== "Treemap" && (
            <>
              {toggle("labels", "Axis labels")}
              {!["Rose", "Funnel"].includes(k) && toggle("grid", "Grid lines")}
            </>
          )}
          {(circular(k) || isMulti) && toggle("legend", "Legend")}
          {toggle("values", "Show values")}
        </>
      )}
      <button className="primary wide saveChart" onClick={() => insert(draft)}>
        {current ? "Update chart" : "Add chart"}
      </button>
    </>
  );
}

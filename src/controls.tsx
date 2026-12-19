import {
  useState,
  useEffect,
  ReactNode,
  CSSProperties,
  InputHTMLAttributes,
  ButtonHTMLAttributes,
  useRef,
} from "react";
import { Search, X, Check, LucideIcon, Pipette } from "lucide-react";
import { families, loadFont, palette } from "./library";
export function Icon({
  icon: Icon,
  title,
  active,
  children,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: LucideIcon;
  active?: boolean;
  title: string;
}) {
  return (
    <button
      className={"icon " + (active ? "chosen " : "") + className}
      aria-label={title}
      {...props}
    >
      <Icon size={18} />
      {children}
    </button>
  );
}
export function SearchBox({
  q,
  set,
  placeholder,
}: {
  q: string;
  set: (s: string) => void;
  placeholder: string;
}) {
  return (
    <div className="search">
      <Search size={17} />
      <input
        placeholder={placeholder}
        value={q}
        onChange={(e) => set(e.target.value)}
      />
      {q && <Icon icon={X} title="Clear search" onClick={() => set("")} />}
    </div>
  );
}
export function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <section>
        <div className="row">
          <h2>{title}</h2>
          <span className="grow" />
          <Icon icon={X} title="Close" onClick={close} />
        </div>
        {children}
      </section>
    </dialog>
  );
}
export function Range({
  min,
  max,
  value,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  min: number;
  max: number;
  value: number;
}) {
  const percent = max === min ? 0 : (100 * (value - min)) / (max - min);
  return (
    <input
      {...props}
      type="range"
      min={min}
      max={max}
      value={value}
      style={
        {
          "--progress": Math.max(0, Math.min(100, percent)) + "%",
        } as CSSProperties
      }
    />
  );
}
export function Slider({
  title,
  value,
  min = 0,
  max = 100,
  step = 1,
  set,
  suffix = "",
  disabled = false,
}: {
  disabled?: boolean;
  title: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  set: (v: number) => void;
  suffix?: string;
}) {
  return (
    <label className="slider">
      <span className="row">
        {title}
        <span className="grow" />
        {Number(value.toFixed(2))}
        {suffix}
      </span>
      <Range
        disabled={disabled}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => set(+e.target.value)}
      />
    </label>
  );
}
export function Swatch({
  color,
  set,
  title = "Colour",
}: {
  color: string;
  set: (s: string) => void;
  title?: string;
}) {
  return (
    <label className="swatch" title={title} style={{ background: color }}>
      <input
        type="color"
        aria-label={title}
        value={/^#[0-9a-f]{6}$/i.test(color) ? color : "#ffffff"}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
}
export function Colors({
  color,
  set,
}: {
  color: string;
  set: (s: string) => void;
}) {
  return (
    <>
      <div className="row">
        <Swatch {...{ color, set }} />
        <input
          className="grow"
          key={color}
          defaultValue={color}
          aria-label="Hex colour"
          onBlur={(e) => {
            if (/^#?[0-9a-f]{6}$/i.test(e.target.value))
              set("#" + e.target.value.replace("#", ""));
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
        />
        {"EyeDropper" in window && (
          <Icon
            title="Pick screen colour"
            icon={Pipette}
            onClick={async () => {
              try {
                set((await new (window as any).EyeDropper().open()).sRGBHex);
              } catch {}
            }}
          />
        )}
      </div>
      <div className="palette">
        {palette.map((p) => (
          <button
            key={p}
            style={{ background: p }}
            aria-label={p}
            title={p}
            onClick={() => set(p)}
          >
            {color === p && (
              <Check size={15} color={p === "#ffffff" ? "black" : "white"} />
            )}
          </button>
        ))}
      </div>
    </>
  );
}
export function Fonts({
  pick,
  current,
}: {
  pick: (name: string) => void;
  current?: string;
}) {
  const [q, set] = useState(""),
    list = families.filter((f) => f.toLowerCase().includes(q.toLowerCase()));
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting)
            void loadFont(e.target.getAttribute("data-font")!);
        }),
      { rootMargin: "120px" },
    );
    scroller.current
      ?.querySelectorAll("button")
      .forEach((b) => observer.observe(b));
    if (scroller.current) scroller.current.scrollTop = 0;
    return () => observer.disconnect();
  }, [q]);
  return (
    <>
      <SearchBox
        {...{ q, set }}
        placeholder={"Search " + families.length + " fonts"}
      />
      <div ref={scroller} className="fontlist">
        {list.map((f) => (
          <button
            key={f}
            data-font={f}
            className={f === current ? "chosen" : ""}
            style={{ fontFamily: f }}
            onClick={async () => {
              await loadFont(f);
              pick(f);
            }}
          >
            {f}
          </button>
        ))}
        {!list.length && <p>No fonts match that search.</p>}
      </div>
    </>
  );
}
export function Options({
  items,
  value,
  set,
  disabled = false,
}: {
  disabled?: boolean;
  items: string[];
  value: string;
  set: (s: string) => void;
}) {
  return (
    <div className="options">
      {items.map((k) => (
        <button
          key={k}
          disabled={disabled}
          aria-pressed={k === value}
          className={k === value ? "picked" : ""}
          onClick={() => set(k)}
        >
          {k}
        </button>
      ))}
    </div>
  );
}

import { IText } from "fabric";
import type { Editor } from "./editor";
export function selectedStyle(t: IText) {
  if (!t.isEditing || t.selectionStart === t.selectionEnd) return t;
  return (
    t.getSelectionStyles(t.selectionStart, t.selectionStart + 1, true)[0] ?? t
  );
}
export function formatText(
  ed: Editor,
  t: IText,
  style: Record<string, unknown>,
) {
  if (ed.page.locked || (!t.selectable && !t.isEditing)) return;
  if (t.isEditing && t.selectionEnd > t.selectionStart) {
    t.setSelectionStyles(style, t.selectionStart, t.selectionEnd);
    t.initDimensions();
    t.setCoords();
    ed.commit();
  } else {
    for (const key of Object.keys(style))
      t.removeStyle(
        key as keyof ReturnType<IText["getSelectionStyles"]>[number],
      );
    ed.update(style, t);
  }
}
export function toggleType(ed: Editor, t: IText, key: string) {
  const current = selectedStyle(t);
  const bold =
    Number(current.fontWeight) >= 600 || current.fontWeight === "bold";
  const style =
    key === "b"
      ? { fontWeight: bold ? 400 : 750 }
      : key === "i"
        ? { fontStyle: current.fontStyle === "italic" ? "normal" : "italic" }
        : key === "u"
          ? { underline: !current.underline }
          : { linethrough: !current.linethrough };
  formatText(ed, t, style);
}

// Reindex styles by grapheme when changing list prefixes.
export function paragraphList(ed: Editor, t: IText, ordered: boolean) {
  if (t.isEditing) t.exitEditing();
  const lines = t.text.split("\n");
  const strip = /^(?:• |\d+\. )/;
  const toggleOff = lines
    .filter(Boolean)
    .every((s) => (ordered ? /^\d+\. /.test(s) : s.startsWith("• ")));
  let n = 0;
  const styles: typeof t.styles = {};
  const text = lines
    .map((line, i) => {
      if (!line) return line;
      const value = line.replace(strip, ""),
        removed = line.length - value.length;
      const prefix = toggleOff ? "" : ordered ? String(++n) + ". " : "• ";
      if (t.styles[i]) {
        const row = (styles[i] = {} as (typeof t.styles)[number]);
        for (const [col, style] of Object.entries(t.styles[i]))
          if (Number(col) >= removed)
            row[Number(col) - removed + prefix.length] = style;
      }
      return prefix + value;
    })
    .join("\n");
  ed.update({ text, styles, textAlign: "left" }, t);
}

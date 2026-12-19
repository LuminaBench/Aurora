import { z } from "zod";
import type { Page } from "./editor";

// Store positions relative to the paper so they survive resizing and duplication.
const positions = z.array(z.number().gt(0).lt(1)).max(64);
const divisions = z.int().min(1).max(24);
const schema = z.object({
  x: positions,
  y: positions,
  locked: z.boolean(),
  columns: divisions,
  rows: divisions,
  margin: z.number().min(0).max(0.45),
  gap: z.number().min(0).max(0.5),
});
export type Layout = z.infer<typeof schema>;
export const emptyLayout: Layout = {
  x: [],
  y: [],
  locked: false,
  columns: 1,
  rows: 1,
  margin: 0,
  gap: 0,
};
export function readLayout(data: unknown) {
  return schema.safeParse(data).data;
}

export function gridLines({
  w,
  h,
  layout = emptyLayout,
}: Pick<Page, "w" | "h" | "layout">) {
  const unit = Math.min(w, h);
  const margin = unit * layout.margin,
    gap = unit * layout.gap;
  function lines(size: number, count: number) {
    const width = (size - 2 * margin - (count - 1) * gap) / count;
    if (width < 1) return null;
    const result = margin ? [margin, size - margin] : [];
    for (let i = 1; i < count; i++) {
      const edge = margin + i * (width + gap);
      if (gap) result.push(edge - gap);
      result.push(edge);
    }
    return result;
  }
  const x = lines(w, layout.columns),
    y = lines(h, layout.rows);
  return { x: x ?? [], y: y ?? [], valid: !!x && !!y };
}

export function rulerStep(zoom: number) {
  const min = 60 / zoom;
  const base = 10 ** Math.floor(Math.log10(min));
  return Math.max(1, [1, 2, 5, 10].find((n) => n * base >= min)! * base);
}

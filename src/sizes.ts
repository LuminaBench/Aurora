export const presets: [string, number, number, string][] = [
  ["Presentation", 1920, 1080, "deck"],
  ["Instagram post", 1080, 1350, "ig"],
  ["X post", 1600, 900, "x"],
  ["Story", 1080, 1920, "story"],
  ["A4", 2480, 3508, "A4"],
  ["A3", 3508, 4961, "A3"],
  ["A5", 1748, 2480, "A5"],
  ["CV", 2480, 3508, "cv"],
  ["Landscape", 1920, 1080, "land"],
  ["Flowchart", 1600, 900, "flow"],
  ["Square post", 1080, 1080, "ig"],
  ["X header", 1500, 500, "x"],
  ["Thumbnail", 1280, 720, "deck"],
  ["A4 landscape", 3508, 2480, "land"],
  ["Flyer", 1748, 2480, "A5"],
  ["Poster", 3508, 4961, "A3"],
  ["Letter", 2550, 3300, "cv"],
  ["LinkedIn post", 1200, 1200, "flow"],
  ["Phone wallpaper", 1290, 2796, "story"],
  ["Business card", 1050, 600, "land"],
  ["Logo", 1024, 1024, "ig"],
  ["Portrait post", 1080, 1350, "story"],
];
// Match paper presets by pixel dimensions so old projects print at the
// same physical size. Other canvases keep their original 96 dpi mapping.
export function pdfSize(w: number, h: number): [number, number] {
  const paper = [
    [3508, 4961, 297, 420],
    [2480, 3508, 210, 297],
    [1748, 2480, 148, 210],
    [2550, 3300, 215.9, 279.4],
    [1050, 600, 88.9, 50.8],
    [1240, 1754, 210, 297],
  ].find(([x, y]) => x === Math.min(w, h) && y === Math.max(w, h));
  if (!paper) return [w * 0.75, h * 0.75];
  const a = (paper[2] * 72) / 25.4,
    b = (paper[3] * 72) / 25.4;
  return w < h ? [a, b] : [b, a];
}

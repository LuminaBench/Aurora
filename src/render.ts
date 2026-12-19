import { StaticCanvas } from "fabric";
import { Page, preload } from "./editor";
export async function stage(p: Page, ratio = 1) {
  const sc = new StaticCanvas(undefined, {
    width: Math.round(p.w * ratio),
    height: Math.round(p.h * ratio),
    enableRetinaScaling: false,
    renderOnAddRemove: false,
  });
  try {
    await preload(p.json);
    await sc.loadFromJSON(p.json);
    sc.setZoom(ratio);
    sc.renderAll();
    return sc;
  } catch (e) {
    await sc.dispose();
    throw e;
  }
}
export async function renderPage(p: Page, width = 1600) {
  const sc = await stage(p, width / Math.max(p.w, p.h));
  try {
    return sc.toDataURL({
      multiplier: 1,
      format: "png",
    });
  } finally {
    await sc.dispose();
  }
}

import { FabricImage, Group, IText, Shadow, Gradient, util } from "fabric";
import type { Layer } from "./editor";

// Snapshot only appearance. Geometry, contents, frame masks and layer IDs belong
// to the destination, even when the source has since been edited or deleted.
export function appearance(source: Layer) {
  const {
    opacity,
    fill,
    stroke,
    strokeWidth,
    strokeDashArray,
    strokeLineCap,
    strokeLineJoin,
    strokeUniform,
  } = source;
  const shadow = source.shadow?.toObject();
  const text =
    source instanceof IText
      ? {
          fontFamily: source.fontFamily,
          fontSize: source.fontSize,
          fontWeight: source.fontWeight,
          fontStyle: source.fontStyle,
          underline: source.underline,
          linethrough: source.linethrough,
          textAlign: source.textAlign,
          charSpacing: source.charSpacing,
          lineHeight: source.lineHeight,
          textBackgroundColor: source.textBackgroundColor,
          typeEffect: (source as Layer).typeEffect,
          stroke,
          strokeWidth,
          strokeLineJoin,
          paintFirst: source.paintFirst,
        }
      : undefined;
  const photoLook = source.photoLook;
  const filters =
    source instanceof FabricImage
      ? source.filters.map((f) => f.toObject())
      : undefined;
  const shape =
    !filters &&
    !text &&
    !(source instanceof Group) &&
    !source.symbol &&
    !source.brushStroke;
  const color = fill || stroke;
  return async (o: Layer) => {
    const paint = (value: Layer["fill"]) => {
      if (!(value instanceof Gradient)) return value;
      const copy = new Gradient(value.toObject());
      if (copy.gradientUnits === "pixels" && copy.type === "linear") {
        copy.coords.x2 = o.width;
        copy.coords.y2 = o.height;
      }
      return copy;
    };
    if (o instanceof FabricImage && filters) {
      o.filters =
        await util.enlivenObjects<(typeof o.filters)[number]>(filters);
      o.set({ photoLook });
      o.applyFilters();
    } else if (!(o instanceof FabricImage || o instanceof Group)) {
      if (text && o instanceof IText) o.set(text);
      if (shape && !(o instanceof IText) && !o.symbol && !o.brushStroke) {
        o.set({
          fill: paint(fill),
          stroke: paint(stroke),
          strokeWidth,
          strokeLineJoin,
          strokeLineCap,
          strokeUniform,
          strokeDashArray: strokeDashArray?.slice() ?? null,
        });
      } else if (color) {
        o.set(
          o.symbol || (o.brushStroke && !o.ink) || (!o.fill && o.stroke)
            ? "stroke"
            : "fill",
          paint(color),
        );
      }
    }
    o.set({ opacity, shadow: shadow ? new Shadow(shadow) : null });
    o.setCoords();
  };
}

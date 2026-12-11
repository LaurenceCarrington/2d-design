// Builds the same native SVG gradient for the canvas, live swatches and standalone exports.
import type { FillGradient } from '../document/fill-gradient';
import type { RectangleBounds } from '../document/rectangle';
import { gradientFrame } from '../geometry/gradient-frame';

/** A gradient's two validated colours and local frame. */
type GradientPaint = { color: string; gradient: FillGradient };
type GradientBounds = Pick<RectangleBounds, 'x' | 'y' | 'width' | 'height'>;

/** Defines the normalized SVG paint and its shared millimetre transform. */
function definition(id: string, paint: GradientPaint, bounds: GradientBounds) {
  const { origin, xAxis, yAxis } = gradientFrame(bounds, paint.gradient);
  const linear = paint.gradient.kind === 'linear';
  return {
    tag: linear ? ('linearGradient' as const) : ('radialGradient' as const),
    attributes: {
      id,
      gradientUnits: 'userSpaceOnUse',
      gradientTransform: `matrix(${xAxis.x} ${xAxis.y} ${yAxis.x} ${yAxis.y} ${origin.x} ${origin.y})`,
      ...(linear ? { x1: 0, y1: 0, x2: 1, y2: 0 } : { cx: 0, cy: 0, r: 1 }),
    },
    colors: [paint.color, paint.gradient.endColor],
  };
}

/** Creates a native paint definition for the interactive SVG renderer. */
export function createFillGradientSvg(
  id: string,
  paint: GradientPaint,
  bounds: GradientBounds,
): SVGGradientElement {
  const ns = 'http://www.w3.org/2000/svg';
  const { tag, attributes, colors } = definition(id, paint, bounds);
  const element = document.createElementNS(ns, tag);
  for (const [key, value] of Object.entries(attributes))
    element.setAttribute(key, String(value));
  colors.forEach((color, index) => {
    const stop = document.createElementNS(ns, 'stop');
    stop.setAttribute('offset', String(index));
    stop.setAttribute('stop-color', color);
    element.append(stop);
  });
  return element;
}

/** Serializes the same fixed markup and validated colours without relying on the DOM. */
export function fillGradientSvgMarkup(
  id: string,
  paint: GradientPaint,
  bounds: GradientBounds,
): string {
  const { tag, attributes, colors } = definition(id, paint, bounds);
  return `<${tag} ${Object.entries(attributes)
    .map(([key, value]) => `${key}="${value}"`)
    .join(
      ' ',
    )}>${colors.map((color, index) => `<stop offset="${index}" stop-color="${color}"/>`).join('')}</${tag}>`;
}

// Resolves native non-solid paint definitions for both committed and hover artwork.
import type { ShapeFill } from '../document/document';
import type { RectangleBounds } from '../document/rectangle';
import { createFillPatternSvg } from './fill-pattern-svg';
import { createFillGradientSvg } from './fill-gradient-svg';

/** Returns an SVG definition when the fill requires more than a plain colour. */
export function createFillPaintSvg(
  id: string,
  fill: ShapeFill,
  bounds: Pick<RectangleBounds, 'x' | 'y' | 'width' | 'height'>,
): SVGElement | undefined {
  if (fill.gradient)
    return createFillGradientSvg(
      id,
      { color: fill.color, gradient: fill.gradient },
      bounds,
    );
  if (fill.pattern)
    return createFillPatternSvg(
      id,
      fill.pattern,
      fill.color,
      bounds.x,
      bounds.y,
    );
}

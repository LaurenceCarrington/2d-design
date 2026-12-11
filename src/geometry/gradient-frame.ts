// Defines one local millimetre gradient frame shared by canvas, SVG and vector PDF.
import type { FillGradient } from '../document/fill-gradient';
import type { RectangleBounds } from '../document/rectangle';
import type { DocumentPoint } from '../document/document';

/** Maps normalized gradient coordinates to a fill's untransformed frame in millimetres. */
export interface GradientFrame {
  readonly origin: DocumentPoint;
  readonly xAxis: DocumentPoint;
  readonly yAxis: DocumentPoint;
}

/** Covers the full bounding box at a physical linear angle, or fits a radial ellipse to it. */
export function gradientFrame(
  bounds: Pick<RectangleBounds, 'x' | 'y' | 'width' | 'height'>,
  gradient: FillGradient,
): GradientFrame {
  const cx = bounds.x + bounds.width / 2,
    cy = bounds.y + bounds.height / 2;
  if (gradient.kind === 'radial')
    return {
      origin: { x: cx, y: cy },
      xAxis: { x: bounds.width / 2, y: 0 },
      yAxis: { x: 0, y: bounds.height / 2 },
    };
  const angle = (gradient.angle * Math.PI) / 180;
  const c =
    gradient.angle % 90 === 0 ? Math.round(Math.cos(angle)) : Math.cos(angle);
  const s =
    gradient.angle % 90 === 0 ? Math.round(Math.sin(angle)) : Math.sin(angle);
  const length = Math.abs(c) * bounds.width + Math.abs(s) * bounds.height;
  return {
    origin: { x: cx - (length * c) / 2, y: cy - (length * s) / 2 },
    xAxis: { x: length * c, y: length * s },
    yAxis: { x: -length * s, y: length * c },
  };
}

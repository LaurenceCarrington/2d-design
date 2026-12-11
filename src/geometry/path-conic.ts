// Converts exact rational quadratic path segments to the editor's affine arc primitive.
import type { DocumentPoint, PathNode } from '../document/document';
import type { ShapeGeometry } from './shape-geometry';

/** Evaluates an elliptic rational quadratic using its tangent intersection and middle weight. */
export function conicPoint(
  a: PathNode,
  b: DocumentPoint,
  t: number,
): DocumentPoint {
  const u = 1 - t,
    middle = 2 * u * t * a.weight!,
    sum = u * u + middle + t * t;
  return {
    x: (u * u * a.x + middle * a.out!.x + t * t * b.x) / sum,
    y: (u * u * a.y + middle * a.out!.y + t * t * b.y) / sum,
  };
}

/** Recovers the ellipse axes from the chord midpoint and tangent intersection. */
export function conicArc(
  a: DocumentPoint,
  control: DocumentPoint,
  b: DocumentPoint,
  weight: number,
): ShapeGeometry {
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const sine = Math.sqrt((1 - weight) * (1 + weight));
  const factor = weight / (sine * sine);
  const ux = (control.x - mid.x) * factor,
    uy = (control.y - mid.y) * factor;
  const vx = (b.x - a.x) / (2 * sine),
    vy = (b.y - a.y) / (2 * sine);
  const rx = Math.hypot(ux, uy),
    signedY = (ux * vy - uy * vx) / rx;
  const ry = Math.abs(signedY),
    sign = Math.sign(signedY);
  const halfAngle = (Math.acos(weight) * 180) / Math.PI;
  return {
    type: 'arc',
    x: mid.x - weight * ux - rx,
    y: mid.y - weight * uy - ry,
    width: 2 * rx,
    height: 2 * ry,
    rotation: (Math.atan2(uy, ux) * 180) / Math.PI,
    shear: (ux * vx + uy * vy) / (rx * signedY),
    arcStart: -sign * halfAngle,
    arcSweep: sign * 2 * halfAngle,
  };
}

/** Writes an SVG endpoint arc from the ellipse's principal radii and axis angle. */
export function conicCommand(arc: ShapeGeometry, end: DocumentPoint): string {
  const rx = arc.width / 2,
    ry = arc.height / 2,
    skew = ry * (arc.shear ?? 0);
  const xx = rx * rx + skew * skew,
    yy = ry * ry,
    xy = skew * ry;
  const major = Math.sqrt((xx + yy + Math.hypot(xx - yy, 2 * xy)) / 2);
  const angle = arc.rotation + (Math.atan2(2 * xy, xx - yy) * 90) / Math.PI;
  return `A ${major} ${(rx * ry) / major} ${angle} 0 ${arc.arcSweep! > 0 ? 1 : 0} ${end.x} ${end.y}`;
}

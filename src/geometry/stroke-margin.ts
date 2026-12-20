// Computes physical export padding for the stroked outline without changing the cut path.
import type { DocumentPoint, RectangleObject } from '../document/document';
import { DEFAULT_STROKE } from '../document/stroke-style';
import { editablePath } from './node-edit';
import { arcWorldEndpoints } from './arc-geometry';
import { shapeWorldPoint } from './shape-geometry';

/** Finds the projected reach of mitres between incoming and outgoing tangents, in mm. */
function joinMargin(
  shape: RectangleObject,
  radius: number,
  limit: number,
  transform: (p: DocumentPoint) => DocumentPoint,
): number {
  let margin = radius;
  /** Intersect the two offset lines. Joins beyond the format's limit are bevelled. */
  function join(a: DocumentPoint, b: DocumentPoint, c: DocumentPoint): void {
    const u = Math.hypot(a.x - b.x, a.y - b.y),
      v = Math.hypot(c.x - b.x, c.y - b.y);
    if (!u || !v) return;
    const x = (a.x - b.x) / u + (c.x - b.x) / v,
      y = (a.y - b.y) / u + (c.y - b.y) / v;
    const length = Math.hypot(x, y);
    if (length < 2 / limit) return;
    const factor = (2 * radius) / (length * length);
    const tip = transform({ x: b.x + x * factor, y: b.y + y * factor });
    const anchor = transform(b);
    margin = Math.max(
      margin,
      Math.abs(tip.x - anchor.x),
      Math.abs(tip.y - anchor.y),
    );
  }
  if (shape.type === 'arc' && shape.closed) {
    const [a, b] = arcWorldEndpoints(shape);
    /** Tangent control points in the direction of the interior of the arc. */
    function tangent(degrees: number, sign: number): DocumentPoint {
      const angle = (degrees * Math.PI) / 180;
      return shapeWorldPoint(shape, {
        x:
          shape.x +
          (shape.width * (1 + Math.cos(angle) - sign * Math.sin(angle))) / 2,
        y:
          shape.y +
          (shape.height * (1 + Math.sin(angle) + sign * Math.cos(angle))) / 2,
      });
    }
    const start = shape.arcStart!,
      sweep = shape.arcSweep!;
    join(b, a, tangent(start, Math.sign(sweep)));
    join(a, b, tangent(start + sweep, -Math.sign(sweep)));
  } else {
    const path = editablePath(shape);
    if (!path) return margin;
    const { nodes, closed } = path,
      n = nodes.length;
    for (let i = closed ? 0 : 1; i < (closed ? n : n - 1); i++) {
      const a = nodes[(i + n - 1) % n],
        b = nodes[i],
        c = nodes[(i + 1) % n];
      join(b.in ?? a.out ?? a, b, b.out ?? c.in ?? c);
    }
  }
  return margin;
}

/** Covers world-space PDF strokes and SVG strokes transformed by the object's shear. */
export function strokeMargin(shape: RectangleObject): number {
  const radius = (shape.stroke ?? DEFAULT_STROKE).width / 2;
  const shear = Math.abs(shape.shear ?? 0);
  // Largest stretch of the shear matrix. Rotation and reflection preserve lengths.
  const stretch = (Math.hypot(2, shear) + shear) / 2;
  if (radius * Math.max(10, 4 * stretch) <= 0.5) return 0.5;
  const pdf = joinMargin(shape, radius, 10, (p) => p);
  if (!shear) return pdf;
  const local = { ...shape, rotation: 0, shear: 0, mirrored: false };
  return Math.max(
    pdf,
    radius * stretch,
    joinMargin(local, radius, 4, (p) => shapeWorldPoint(shape, p)),
  );
}

// Constructs exact circular arcs from the three supported document-space gestures.
import type { DocumentPoint } from '../document/document';
import type { ShapeGeometry } from './shape-geometry';
import { shapeWorldPoint } from './shape-geometry';

/** Returns the exact endpoints of an affine arc in world-space millimetres. */
export function arcWorldEndpoints(
  shape: ShapeGeometry,
): [DocumentPoint, DocumentPoint] {
  const start = ((shape.arcStart ?? 0) * Math.PI) / 180;
  const end = start + ((shape.arcSweep ?? 0) * Math.PI) / 180;
  const point = (angle: number) =>
    shapeWorldPoint(shape, {
      x: shape.x + shape.width * (0.5 + 0.5 * Math.cos(angle)),
      y: shape.y + shape.height * (0.5 + 0.5 * Math.sin(angle)),
    });
  return [point(start), point(end)];
}

/** Creates an editable arc from a centre, radius, start angle and signed sweep. */
function circular(
  cx: number,
  cy: number,
  radius: number,
  start: number,
  sweep: number,
): ShapeGeometry | undefined {
  if (
    ![cx, cy, radius, start, sweep].every(Number.isFinite) ||
    radius <= 0 ||
    Math.abs(sweep) < 1e-10 ||
    Math.abs(sweep) >= 360
  )
    return;
  return {
    type: 'arc',
    x: cx - radius,
    y: cy - radius,
    width: 2 * radius,
    height: 2 * radius,
    rotation: 0,
    arcStart: start,
    arcSweep: sweep,
  };
}

/** Centre-drag creates the same semicircle as Vectora; Shift snaps its angle to 15°. */
export function centreArc(
  centre: DocumentPoint,
  pointer: DocumentPoint,
  shift: boolean,
): ShapeGeometry | undefined {
  const dx = pointer.x - centre.x,
    dy = pointer.y - centre.y;
  const radius = Math.hypot(dx, dy);
  let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (shift) angle = Math.round(angle / 15) * 15;
  return circular(centre.x, centre.y, radius, angle + 180, 180);
}

/** Constructs the unique circle through three points; rejects numerically collinear points. */
export function threePointArc(
  from: DocumentPoint,
  through: DocumentPoint,
  to: DocumentPoint,
): ShapeGeometry | undefined {
  const ax = through.x - from.x,
    ay = through.y - from.y;
  const bx = to.x - from.x,
    by = to.y - from.y;
  const cross = ax * by - ay * bx;
  const scale = Math.max(
    Math.hypot(ax, ay),
    Math.hypot(bx, by),
    Math.hypot(to.x - through.x, to.y - through.y),
  );
  // Relative threshold avoids unstable circumcentres for nearly collinear points.
  if (
    !scale ||
    Math.abs(cross) <= 1e-12 * scale * scale ||
    !Math.hypot(ax, ay) ||
    !Math.hypot(bx, by) ||
    !Math.hypot(to.x - through.x, to.y - through.y)
  )
    return;
  const aa = ax * ax + ay * ay,
    bb = bx * bx + by * by;
  const cx = from.x + (aa * by - bb * ay) / (2 * cross);
  const cy = from.y + (ax * bb - bx * aa) / (2 * cross);
  const angle = (p: DocumentPoint): number =>
    (Math.atan2(p.y - cy, p.x - cx) * 180) / Math.PI;
  const mod = (v: number): number => ((v % 360) + 360) % 360;
  const start = angle(from),
    end = mod(angle(to) - start),
    middle = mod(angle(through) - start);
  const sweep = middle <= end ? end : end - 360;
  return circular(cx, cy, Math.hypot(from.x - cx, from.y - cy), start, sweep);
}

/** Keeps the endpoints fixed while perpendicular pointer distance sets the curvature. */
export function endpointArc(
  from: DocumentPoint,
  to: DocumentPoint,
  pointer: DocumentPoint,
  shift: boolean,
): ShapeGeometry | undefined {
  const dx = to.x - from.x,
    dy = to.y - from.y,
    length = Math.hypot(dx, dy);
  if (!length) return;
  const nx = -dy / length,
    ny = dx / length;
  const mx = (from.x + to.x) / 2,
    my = (from.y + to.y) / 2;
  const height = (pointer.x - mx) * nx + (pointer.y - my) * ny;
  const raw = (-4 * Math.atan2(2 * height, length) * 180) / Math.PI;
  if (Math.abs(raw) < 1e-8) return;
  let sweep = shift ? Math.round(raw / 15) * 15 : raw;
  if (shift && sweep === 0) sweep = Math.sign(raw) * 15;
  sweep = Math.sign(sweep) * Math.min(359.999999, Math.abs(sweep));
  const offset = length / (2 * Math.tan((sweep * Math.PI) / 360));
  const cx = mx + nx * offset,
    cy = my + ny * offset;
  return circular(
    cx,
    cy,
    Math.hypot(from.x - cx, from.y - cy),
    (Math.atan2(from.y - cy, from.x - cx) * 180) / Math.PI,
    sweep,
  );
}

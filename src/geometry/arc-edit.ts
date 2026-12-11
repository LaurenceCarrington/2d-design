// Defines Vectora-style controls for exact circular arcs in document coordinates.
import type { RectangleObject } from '../document/document';
import type { RectangleBounds } from '../document/rectangle';
import type { WorldPoint } from '../rendering/viewport';

/** Complete editable arc frame and signed parameter angles in degrees. */
export type ArcEditGeometry = RectangleBounds & {
  readonly arcStart: number;
  readonly arcSweep: number;
};
/** World-space circular parameters, in millimetres and degrees. */
export interface CircularArc {
  readonly cx: number;
  readonly cy: number;
  readonly radius: number;
  readonly start: number;
  readonly sweep: number;
}
/** Four arc handles in their Vectora order. */
export type ArcHandle = 0 | 1 | 2 | 3;

/** Returns circular parameters only when the affine frame is exactly circular. */
export function circularArc(shape: RectangleObject): CircularArc | undefined {
  if (
    shape.type !== 'arc' ||
    shape.arcStart === undefined ||
    shape.arcSweep === undefined ||
    shape.width !== shape.height ||
    (shape.shear ?? 0) !== 0
  )
    return;
  return {
    cx: shape.x + shape.width / 2,
    cy: shape.y + shape.height / 2,
    radius: shape.width / 2,
    start:
      shape.rotation + (shape.mirrored ? 180 - shape.arcStart : shape.arcStart),
    sweep: shape.mirrored ? -shape.arcSweep : shape.arcSweep,
  };
}
/** Returns the world-space point at an angle on the circle. */
export function arcPoint(arc: CircularArc, angle: number): WorldPoint {
  const radians = (angle * Math.PI) / 180;
  return {
    x: arc.cx + arc.radius * Math.cos(radians),
    y: arc.cy + arc.radius * Math.sin(radians),
  };
}
/** Keeps handles at the centre, start, end, and midpoint as the arc rotates. */
export function arcHandles(arc: CircularArc): WorldPoint[] {
  return [
    { x: arc.cx, y: arc.cy },
    arcPoint(arc, arc.start),
    arcPoint(arc, arc.start + arc.sweep),
    arcPoint(arc, arc.start + arc.sweep / 2),
  ];
}
/** Applies Vectora's cardinal-angle magnet, or 15-degree Shift constraint. */
export function snapArcAngle(angle: number, shift: boolean): number {
  const step = shift ? 15 : 90,
    nearest = Math.round(angle / step) * step;
  return shift || Math.abs(nearest - angle) <= 4 ? nearest : angle;
}
/** Computes an edit from the original geometry and pointer displacement. */
export function dragArcHandle(
  arc: CircularArc,
  handle: ArcHandle,
  start: WorldPoint,
  point: WorldPoint,
  shift: boolean,
): CircularArc {
  const origin = arcHandles(arc)[handle];
  const target = {
    x: origin.x + point.x - start.x,
    y: origin.y + point.y - start.y,
  };
  if (handle === 0) return { ...arc, cx: target.x, cy: target.y };
  const dx = target.x - arc.cx,
    dy = target.y - arc.cy,
    distance = Math.hypot(dx, dy);
  if (distance < 0.001) return arc;
  if (handle === 3) return { ...arc, radius: Math.max(0.001, distance) };
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (handle === 1) return { ...arc, start: snapArcAngle(angle, shift) };
  const sign = Math.sign(arc.sweep);
  const span = (((sign * (angle - arc.start)) % 360) + 360) % 360;
  return {
    ...arc,
    sweep: sign * Math.max(1, Math.min(359, snapArcAngle(span, shift))),
  };
}
/** Maps circular edits back into the existing affine primitive without rounding. */
export function arcEditGeometry(
  shape: RectangleObject,
  arc: CircularArc,
): ArcEditGeometry {
  const start = shape.arcStart ?? 0;
  const delta =
    arc.start - (shape.rotation + (shape.mirrored ? 180 - start : start));
  return {
    x: arc.cx - arc.radius,
    y: arc.cy - arc.radius,
    width: arc.radius * 2,
    height: arc.radius * 2,
    rotation: shape.rotation + delta,
    shear: shape.shear,
    arcStart: start,
    arcSweep: shape.mirrored ? -arc.sweep : arc.sweep,
  };
}

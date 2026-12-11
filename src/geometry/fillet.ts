// Constructs exact circular fillets for corners formed by straight path segments.
import { validConicNodes } from '../document/document';
import type { WorldPoint } from '../rendering/viewport';
import type { EditablePath } from './node-edit';
import { canChamferNode } from './node-actions';

/** Circular arc in document millimetres, with a signed sweep in radians. */
export interface CircularFillet {
  readonly start: WorldPoint;
  readonly end: WorldPoint;
  readonly centre: WorldPoint;
  readonly radius: number;
  readonly sweep: number;
}

/** Finds the tangent arc at a straight corner, leaving both adjacent edges positive. */
export function circularFillet(
  path: EditablePath,
  index: number,
  radius: number,
): CircularFillet | undefined {
  if (!canChamferNode(path, index) || !Number.isFinite(radius) || radius <= 0)
    return;
  const count = path.nodes.length;
  const corner = path.nodes[index];
  const previous = path.nodes[(index + count - 1) % count];
  const next = path.nodes[(index + 1) % count];
  const aLength = Math.hypot(previous.x - corner.x, previous.y - corner.y);
  const bLength = Math.hypot(next.x - corner.x, next.y - corner.y);
  const a = {
    x: (previous.x - corner.x) / aLength,
    y: (previous.y - corner.y) / aLength,
  };
  const b = {
    x: (next.x - corner.x) / bLength,
    y: (next.y - corner.y) / bLength,
  };
  const cross = a.x * b.y - a.y * b.x;
  const angle = Math.atan2(Math.abs(cross), a.x * b.x + a.y * b.y);
  const setback = radius / Math.tan(angle / 2);
  // Match chamfer's one-nanometre minimum remaining segment length.
  if (!Number.isFinite(setback) || setback >= Math.min(aLength, bLength) - 1e-6)
    return;
  const bisectorLength = Math.hypot(a.x + b.x, a.y + b.y);
  const centreDistance = radius / Math.sin(angle / 2);
  const result: CircularFillet = {
    start: { x: corner.x + setback * a.x, y: corner.y + setback * a.y },
    end: { x: corner.x + setback * b.x, y: corner.y + setback * b.y },
    centre: {
      x: corner.x + (centreDistance * (a.x + b.x)) / bisectorLength,
      y: corner.y + (centreDistance * (a.y + b.y)) / bisectorLength,
    },
    radius,
    sweep: -Math.sign(cross) * (Math.PI - angle),
  };
  return Object.values(result).every((value) =>
    typeof value === 'number'
      ? Number.isFinite(value)
      : Number.isFinite(value.x) && Number.isFinite(value.y),
  )
    ? result
    : undefined;
}

/** Replaces a sharp corner with the exact rational quadratic between its tangent points. */
export function filletNode(
  path: EditablePath,
  index: number,
  radius: number,
): EditablePath | undefined {
  const arc = circularFillet(path, index, radius);
  if (!arc) return;
  const weight = Math.cos(arc.sweep / 2);
  if (weight >= 1) return;
  const corner = path.nodes[index],
    nodes = [...path.nodes];
  nodes.splice(
    index,
    1,
    { ...arc.start, out: { x: corner.x, y: corner.y }, weight },
    arc.end,
  );
  return validConicNodes(nodes, path.closed) ? { ...path, nodes } : undefined;
}

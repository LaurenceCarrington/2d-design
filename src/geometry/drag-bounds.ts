// Computes drag bounds in document millimetres without rounding.
import type { RectangleBounds } from '../document/rectangle';
import type { WorldPoint } from '../rendering/viewport';

/** Normalises opposite corners and optionally anchors a square at the start. */
export function dragBounds(
  start: WorldPoint,
  end: WorldPoint,
  square: boolean,
): RectangleBounds {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const width = square ? Math.max(Math.abs(dx), Math.abs(dy)) : Math.abs(dx);
  const height = square ? width : Math.abs(dy);
  return {
    x: dx < 0 ? start.x - width : start.x,
    y: dy < 0 ? start.y - height : start.y,
    width,
    height,
    rotation: 0,
  };
}

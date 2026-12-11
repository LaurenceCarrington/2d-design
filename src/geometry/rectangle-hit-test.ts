// Tests rectangle outlines in document coordinates without consulting SVG.
import type { RectangleObject } from '../document/document';
import type { RectangleBounds } from '../document/rectangle';
import { rectangleHandles } from './rectangle-transform';

/** A document point measured in millimetres. */
interface DocumentPoint {
  readonly x: number;
  readonly y: number;
}

/** Tests the shortest distance to each exact transformed rectangle edge. */
export function hitsRectangleOutline(
  rectangle: RectangleBounds,
  point: DocumentPoint,
  tolerance: number,
): boolean {
  const corners = [0, 2, 4, 6].map(
    (index) => rectangleHandles(rectangle, 1)[index],
  );
  const roundoff =
    Number.EPSILON *
    Math.max(
      1,
      Math.abs(point.x),
      Math.abs(point.y),
      ...corners.flatMap((corner) => [Math.abs(corner.x), Math.abs(corner.y)]),
      tolerance,
    ) *
    8;
  return corners.some((a, index) => {
    const b = corners[(index + 1) % corners.length];
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const fraction = Math.max(
      0,
      Math.min(
        1,
        ((point.x - a.x) * dx + (point.y - a.y) * dy) / (dx * dx + dy * dy),
      ),
    );
    return (
      Math.hypot(
        point.x - (a.x + fraction * dx),
        point.y - (a.y + fraction * dy),
      ) <=
      tolerance + roundoff
    );
  });
}

/** Finds the topmost hit in document paint order. */
export function findRectangleAtPoint(
  objects: readonly RectangleObject[],
  point: DocumentPoint,
  tolerance: number,
): RectangleObject | undefined {
  for (let index = objects.length - 1; index >= 0; index--) {
    if (hitsRectangleOutline(objects[index], point, tolerance))
      return objects[index];
  }
  return undefined;
}

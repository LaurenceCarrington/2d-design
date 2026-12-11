// Finds exact outline segments and preserves their remaining world-space paths.
import type { DocumentPoint, RectangleObject } from '../document/document';
import type { WorldPoint } from '../rendering/viewport';
import {
  findShapeAtPoint,
  shapeMayBeNear,
  pathLocalNodes,
  shapeVertices,
  shapeWorldPoint,
} from './shape-geometry';

/** A straight segment or an indivisible curved contour on an editable object. */
export interface LineDeleteHit {
  readonly object: RectangleObject;
  /** Null identifies a complete curved contour. */
  readonly segment: number | null;
  readonly start?: WorldPoint;
  readonly end?: WorldPoint;
}

/** Returns world-space vertices for shapes composed of straight segments. */
export function straightOutline(
  object: RectangleObject,
): { points: WorldPoint[]; closed: boolean } | undefined {
  const { x, y, width, height, type } = object;
  let points: WorldPoint[];
  let closed = false;
  if (type === 'line')
    points = [
      { x, y },
      { x: x + width, y },
    ];
  else if (type === 'rectangle') {
    points = [
      { x, y },
      { x: x + width, y },
      { x: x + width, y: y + height },
      { x, y: y + height },
    ];
    closed = true;
  } else if (type === 'polygon' || type === 'star') {
    points = shapeVertices(object);
    closed = true;
  } else if (type === 'path') {
    const nodes = pathLocalNodes(object);
    if (nodes.some((node) => node.in || node.out)) return;
    points = nodes;
    closed = !!object.closed;
  } else if (type === 'polyline' || type === 'freehand')
    points = shapeVertices(object);
  else return;
  return {
    points: points.map((point) => shapeWorldPoint(object, point)),
    closed,
  };
}

/** Returns the distance from a world point to an exact straight segment. */
function segmentDistance(
  point: WorldPoint,
  start: WorldPoint,
  end: WorldPoint,
): number {
  const dx = end.x - start.x,
    dy = end.y - start.y;
  const squared = dx * dx + dy * dy;
  const t = squared
    ? Math.max(
        0,
        Math.min(
          1,
          ((point.x - start.x) * dx + (point.y - start.y) * dy) / squared,
        ),
      )
    : 0;
  return Math.hypot(point.x - start.x - t * dx, point.y - start.y - t * dy);
}

/** Finds the nearest segment on the topmost hit object, with a world-space tolerance. */
export function findLineDeleteHit(
  objects: readonly RectangleObject[],
  point: WorldPoint,
  tolerance: number,
): LineDeleteHit | undefined {
  for (let index = objects.length - 1; index >= 0; index--) {
    const object = objects[index];
    // A text object contains several glyph contours; do not delete the whole text as one line.
    if (object.type === 'text' || object.type === 'image') continue;
    if (!shapeMayBeNear(object, point, tolerance)) continue;
    const outline = straightOutline(object);
    if (!outline) {
      // Circles, ellipses, arcs and legacy hearts are complete curved contours.
      if (findShapeAtPoint([object], point, tolerance))
        return { object, segment: null };
      continue;
    }
    let best: LineDeleteHit | undefined;
    let bestDistance = tolerance;
    const count = outline.closed
      ? outline.points.length
      : outline.points.length - 1;
    for (let segment = 0; segment < count; segment++) {
      const start = outline.points[segment],
        end = outline.points[(segment + 1) % outline.points.length];
      if (start.x === end.x && start.y === end.y) continue;
      const distance = segmentDistance(point, start, end);
      if (distance <= bestDistance) {
        bestDistance = distance;
        best = { object, segment, start, end };
      }
    }
    if (best) return best;
  }
}

/** Splits the remaining exact world-space straight segments into open paths. */
export function remainingLinePaths(
  object: RectangleObject,
  segment: number | null,
): DocumentPoint[][] | undefined {
  const outline = straightOutline(object);
  if (!outline) return segment === null ? [] : undefined;
  const { points, closed } = outline;
  const count = closed ? points.length : points.length - 1;
  if (
    segment === null ||
    !Number.isInteger(segment) ||
    segment < 0 ||
    segment >= count
  )
    return;
  const start = points[segment],
    end = points[(segment + 1) % points.length];
  if (start.x === end.x && start.y === end.y) return;
  if (closed)
    return [
      Array.from(
        { length: points.length },
        (_, i) => points[(segment + 1 + i) % points.length],
      ),
    ];
  const paths = [points.slice(0, segment + 1), points.slice(segment + 1)];
  return paths.filter(
    (path) =>
      path.length >= 2 &&
      path.some((p) => p.x !== path[0].x || p.y !== path[0].y),
  );
}

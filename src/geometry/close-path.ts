// Defines which editable open objects can be closed without flattening their geometry.
import type { DocumentPoint, RectangleObject } from '../document/document';
import { arcWorldEndpoints } from './arc-geometry';
import { editablePath } from './node-edit';
import { straightOutline } from './line-delete';

/** An endpoint and its owning path, in world-space millimetres. */
export interface PathEndpoint {
  readonly object: RectangleObject;
  readonly point: DocumentPoint;
}

/** Two endpoints to connect with a straight, unrounded segment. */
export type EndpointConnection = readonly [PathEndpoint, PathEndpoint];

/** Treats only floating-point noise as coincident; document coordinates stay unchanged. */
export function coincidentEndpoints(
  a: DocumentPoint,
  b: DocumentPoint,
): boolean {
  const scale = Math.max(
    1,
    Math.abs(a.x),
    Math.abs(a.y),
    Math.abs(b.x),
    Math.abs(b.y),
  );
  return Math.hypot(a.x - b.x, a.y - b.y) <= Number.EPSILON * 64 * scale;
}

/** Reads the two endpoints of an editable open path or line. */
export function openPathEndpoints(
  object: RectangleObject,
): [DocumentPoint, DocumentPoint] | undefined {
  if (object.type === 'arc' && !object.closed) return arcWorldEndpoints(object);
  if (object.type !== 'line' && !canClosePath(object)) return;
  const path = editablePath(object);
  if (!path || path.closed || path.nodes.length < 2) return;
  const first = path.nodes[0],
    last = path.nodes[path.nodes.length - 1];
  return [
    { x: first.x, y: first.y },
    { x: last.x, y: last.y },
  ];
}

/** Finds the widest axis so distant endpoints can be skipped during pairing. */
function spread(points: readonly PathEndpoint[], axis: 'x' | 'y'): number {
  let low = Infinity,
    high = -Infinity;
  for (const { point } of points) {
    low = Math.min(low, point[axis]);
    high = Math.max(high, point[axis]);
  }
  return high - low;
}

/** Yields exact nearest pairs, breaking distance ties in original selection order. */
function* nearestPairs(
  objects: readonly RectangleObject[],
): Generator<EndpointConnection> {
  const remaining = objects
    .flatMap((object) =>
      (openPathEndpoints(object) ?? []).map((point) => ({ object, point })),
    )
    .map((endpoint, index) => ({ ...endpoint, index }));
  const axis = spread(remaining, 'x') > spread(remaining, 'y') ? 'x' : 'y';
  remaining.sort((a, b) => a.point[axis] - b.point[axis]);
  while (remaining.length >= 2) {
    let first = -1,
      second = -1,
      best = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const a = remaining[i];
      for (let j = i + 1; j < remaining.length; j++) {
        const b = remaining[j];
        if (b.point[axis] - a.point[axis] > best) break;
        if (a.object.id === b.object.id) continue;
        // Leave a valid pairing for the final two endpoints.
        if (remaining.length === 4) {
          const others = remaining.filter((_, k) => k !== i && k !== j);
          if (others[0].object.id === others[1].object.id) continue;
        }
        const distance = Math.hypot(
          a.point.x - b.point.x,
          a.point.y - b.point.y,
        );
        const [left, right] = a.index < b.index ? [i, j] : [j, i];
        if (
          distance < best ||
          (distance === best &&
            first >= 0 &&
            (remaining[left].index < remaining[first].index ||
              (remaining[left].index === remaining[first].index &&
                remaining[right].index < remaining[second].index)))
        ) {
          first = left;
          second = right;
          best = distance;
        }
      }
    }
    if (first < 0) return;
    const a = remaining[first],
      b = remaining[second];
    yield [
      { object: a.object, point: a.point },
      { object: b.object, point: b.point },
    ];
    remaining.splice(Math.max(first, second), 1);
    remaining.splice(Math.min(first, second), 1);
  }
}

/** Pairs endpoints of different paths without reusing an endpoint. */
export function nearestEndpointConnections(
  objects: readonly RectangleObject[],
): EndpointConnection[] {
  return [...nearestPairs(objects)];
}

/** Uses exact, unordered point coordinates and layer identity for an existing bridge. */
function bridgeKey(layer: string, a: DocumentPoint, b: DocumentPoint): string {
  const p = a.x < b.x || (a.x === b.x && a.y < b.y);
  return JSON.stringify(
    p ? [layer, a.x, a.y, b.x, b.y] : [layer, b.x, b.y, a.x, a.y],
  );
}

/** Stop at the first missing bridge for toolbar availability checks. */
export function pendingEndpointConnections(
  targets: readonly RectangleObject[],
  objects: readonly RectangleObject[],
  firstOnly = false,
): EndpointConnection[] {
  const existing = new Set<string>();
  for (const object of objects) {
    const outline = straightOutline(object);
    if (outline && !outline.closed && outline.points.length === 2)
      existing.add(
        bridgeKey(object.layerId, outline.points[0], outline.points[1]),
      );
  }
  const result: EndpointConnection[] = [];
  for (const [a, b] of nearestPairs(targets)) {
    if (
      coincidentEndpoints(a.point, b.point) ||
      existing.has(bridgeKey(a.object.layerId, a.point, b.point))
    )
      continue;
    result.push([a, b]);
    if (firstOnly) break;
  }
  return result;
}

/** Returns whether the object has an open outline with distinct endpoints to join. */
export function canClosePath(object: RectangleObject): boolean {
  if (object.type === 'arc') return !object.closed;
  if (object.type === 'path')
    return !object.closed && !!object.nodes && object.nodes.length >= 2;
  return (
    (object.type === 'polyline' || object.type === 'freehand') &&
    !!object.vertices &&
    object.vertices.length >= 2
  );
}

/** Closes an outline while retaining its original affine frame and curve controls. */
export function closePath(object: RectangleObject): RectangleObject {
  if (object.type === 'polyline' || object.type === 'freehand') {
    const { vertices, ...rest } = object;
    return { ...rest, type: 'path', nodes: vertices!, closed: true };
  }
  if (object.type === 'path' && object.nodes) {
    const nodes = object.nodes.map((node) => ({ ...node }));
    // Unused endpoint handles must not turn the new closing edge into a curve.
    delete nodes[0].in;
    delete nodes[nodes.length - 1].out;
    return { ...object, nodes, closed: true };
  }
  return { ...object, closed: true };
}

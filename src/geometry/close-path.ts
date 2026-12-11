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

/** Pairs nearest endpoints belonging to different paths, using each endpoint once. */
export function nearestEndpointConnections(
  objects: readonly RectangleObject[],
): EndpointConnection[] {
  const remaining = objects.flatMap((object) =>
    (openPathEndpoints(object) ?? []).map((point) => ({ object, point })),
  );
  const result: EndpointConnection[] = [];
  while (remaining.length >= 2) {
    let first = -1,
      second = -1,
      best = Infinity;
    for (let i = 0; i < remaining.length; i++)
      for (let j = i + 1; j < remaining.length; j++) {
        if (remaining[i].object.id === remaining[j].object.id) continue;
        // Leave a valid pairing for the final two endpoints.
        if (remaining.length === 4) {
          const others = remaining.filter(
            (_, index) => index !== i && index !== j,
          );
          if (others[0].object.id === others[1].object.id) continue;
        }
        const distance = Math.hypot(
          remaining[i].point.x - remaining[j].point.x,
          remaining[i].point.y - remaining[j].point.y,
        );
        if (distance < best) {
          best = distance;
          first = i;
          second = j;
        }
      }
    if (first < 0) break;
    result.push([remaining[first], remaining[second]]);
    remaining.splice(second, 1);
    remaining.splice(first, 1);
  }
  return result;
}

/** Returns connections still needed, excluding existing bridges and numerical noise. */
export function pendingEndpointConnections(
  targets: readonly RectangleObject[],
  objects: readonly RectangleObject[],
): EndpointConnection[] {
  return nearestEndpointConnections(targets).filter(([a, b]) => {
    if (coincidentEndpoints(a.point, b.point)) return false;
    return !objects.some((object) => {
      if (object.layerId !== a.object.layerId) return false;
      const outline = straightOutline(object);
      if (!outline || outline.closed || outline.points.length !== 2)
        return false;
      const [p, q] = outline.points;
      return (
        (p.x === a.point.x &&
          p.y === a.point.y &&
          q.x === b.point.x &&
          q.y === b.point.y) ||
        (q.x === a.point.x &&
          q.y === a.point.y &&
          p.x === b.point.x &&
          p.y === b.point.y)
      );
    });
  });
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

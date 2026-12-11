// Joins unambiguous open preview contours at Clipper's integer precision.
import type { PreviewContour } from './preview-contours';
import type { WorldPoint } from '../rendering/viewport';

/** Combines closed loops for preview only; document paths and exports stay unchanged. */
export function connectPreviewContours(
  contours: readonly PreviewContour[],
  origin: WorldPoint,
  scale: number,
): PreviewContour[] {
  /** Uses the same sheet-relative quantization as the Clipper backend. */
  function key(
    point: WorldPoint,
    operation: PreviewContour['operation'],
  ): string {
    return `${operation}:${Math.round((point.x - origin.x) * scale)},${Math.round((point.y - origin.y) * scale)}`;
  }
  const adjacency = new Map<string, number[]>();
  const endpoints = new Map<number, [string, string]>();
  const collapsed = new Map<number, string>();
  for (const [index, contour] of contours.entries()) {
    if (contour.closed || contour.points.length < 2) continue;
    const start = key(contour.points[0], contour.operation);
    const end = key(
      contour.points[contour.points.length - 1],
      contour.operation,
    );
    // Keep standalone sub-precision strokes as errors; only remove redundant ones in a loop.
    if (
      start === end &&
      contour.points.every((point) => key(point, contour.operation) === start)
    ) {
      collapsed.set(index, start);
      continue;
    }
    endpoints.set(index, [start, end]);
    for (const endpoint of [start, end]) {
      const edges = adjacency.get(endpoint) ?? [];
      edges.push(index);
      adjacency.set(endpoint, edges);
    }
  }
  const visited = new Set<number>(),
    consumed = new Set<number>(),
    loops: PreviewContour[] = [];
  const loopVertices = new Set<string>();
  for (const [seed] of endpoints) {
    if (visited.has(seed)) continue;
    const component: number[] = [],
      pending = [seed],
      vertices = new Set<string>();
    while (pending.length) {
      const edge = pending.pop()!;
      if (visited.has(edge)) continue;
      visited.add(edge);
      component.push(edge);
      for (const vertex of endpoints.get(edge)!) {
        vertices.add(vertex);
        for (const adjacent of adjacency.get(vertex)!)
          if (!visited.has(adjacent)) pending.push(adjacent);
      }
    }
    // Branches and incomplete chains remain independent open strokes.
    if ([...vertices].some((vertex) => adjacency.get(vertex)!.length !== 2))
      continue;
    const used = new Set<number>(),
      points: WorldPoint[] = [];
    const start = endpoints.get(seed)![0];
    let vertex = start,
      current = seed;
    while (!used.has(current)) {
      used.add(current);
      const contour = contours[current],
        [first, last] = endpoints.get(current)!;
      const ordered =
        first === vertex ? contour.points : [...contour.points].reverse();
      if (!points.length) points.push(...ordered);
      else points.push(...ordered.slice(1));
      vertex = first === vertex ? last : first;
      if (vertex === start) break;
      current = adjacency.get(vertex)!.find((index) => !used.has(index))!;
      if (current === undefined) break;
    }
    if (vertex !== start || used.size !== component.length) continue;
    if (
      key(points[0], contours[seed].operation) ===
      key(points[points.length - 1], contours[seed].operation)
    )
      points.pop();
    if (points.length < 3) continue;
    component.forEach((index) => consumed.add(index));
    vertices.forEach((vertex) => loopVertices.add(vertex));
    loops.push({ ...contours[seed], closed: true, points });
  }
  // A collapsed connector between already joined endpoints has no preview-sized geometry.
  for (const [index, vertex] of collapsed)
    if (loopVertices.has(vertex)) consumed.add(index);
  return [...contours.filter((_, index) => !consumed.has(index)), ...loops];
}

// Constructs an open interpolating spline as editable cubic Bézier segments in millimetres.
import type { DocumentPoint, PathNode } from '../document/document';
import { pathBasis } from './node-edit';

/** Converts centripetal Catmull–Rom tangents to absolute Bézier controls at each fit point. */
export function splineGeometry(points: readonly DocumentPoint[]) {
  const anchors = points.filter(
    (p, i) => i === 0 || p.x !== points[i - 1].x || p.y !== points[i - 1].y,
  );
  if (
    anchors.length < 2 ||
    anchors.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y))
  )
    return;
  const nodes: PathNode[] = anchors.map((p, i) => {
    if (anchors.length === 2) return { ...p };
    const before = anchors[i - 1],
      after = anchors[i + 1];
    // At open ends the one-sided tangent follows the first or last chord.
    if (!before)
      return {
        ...p,
        out: { x: p.x + (after.x - p.x) / 3, y: p.y + (after.y - p.y) / 3 },
      };
    if (!after)
      return {
        ...p,
        in: { x: p.x + (before.x - p.x) / 3, y: p.y + (before.y - p.y) / 3 },
      };
    const a = Math.sqrt(Math.hypot(p.x - before.x, p.y - before.y));
    const b = Math.sqrt(Math.hypot(after.x - p.x, after.y - p.y));
    const tangent = (key: 'x' | 'y') =>
      ((b * (p[key] - before[key])) / a + (a * (after[key] - p[key])) / b) /
      (a + b);
    const dx = tangent('x') / 3,
      dy = tangent('y') / 3;
    return {
      ...p,
      kind: 'smooth',
      in: { x: p.x - a * dx, y: p.y - a * dy },
      out: { x: p.x + b * dx, y: p.y + b * dy },
    };
  });
  const path = { nodes, closed: false },
    basis = pathBasis(path);
  if (!Object.values(basis).every(Number.isFinite)) return;
  return { ...path, ...basis, basis, rotation: 0, type: 'path' as const };
}

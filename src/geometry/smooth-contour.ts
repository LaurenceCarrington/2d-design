import type { DocumentPoint, PathNode } from '../document/document';

/**
 * Average a closed outline over a sliding window measured in millimetres.
 * Equal distances carry equal weight, regardless of how densely the path was
 * traced. The average moves by at most half the window radius from the path.
 */
export function smoothContour(
  points: DocumentPoint[],
  radius: number,
): PathNode[] {
  if (!radius || points.length < 3) return points;
  const lengths = points.map((p, i) => {
    const q = points[(i + 1) % points.length];
    return Math.hypot(q.x - p.x, q.y - p.y);
  });
  const perimeter = lengths.reduce((a, b) => a + b, 0);
  // Keep the window local even on small islands left by an inset.
  const span = Math.min(2 * radius, perimeter / 4);
  if (!span) return points;
  function cursor() {
    let index = 0;
    let remaining = lengths[0];
    let point = points[0];
    return {
      get point() {
        return point;
      },
      get remaining() {
        return remaining;
      },
      advance(step: number) {
        const next = (index + 1) % points.length;
        const end = points[next];
        if (step >= remaining) {
          index = next;
          point = end;
          remaining = lengths[index];
        } else {
          const t = step / remaining;
          point = {
            x: point.x + t * (end.x - point.x),
            y: point.y + t * (end.y - point.y),
          };
          remaining -= step;
        }
      },
    };
  }
  const left = cursor(),
    right = cursor();
  // Integrate the first window, relative to the first point for large coordinates.
  const origin = points[0];
  let x = 0,
    y = 0;
  for (let rest = span; rest > 0;) {
    const step = Math.min(rest, right.remaining);
    const a = right.point;
    right.advance(step);
    x += ((a.x - origin.x + (right.point.x - origin.x)) * step) / (2 * span);
    y += ((a.y - origin.y + (right.point.y - origin.y)) * step) / (2 * span);
    rest -= step;
  }
  // Between vertex crossings the derivative (right - left) / span is linear.
  // Integrate it exactly and store each bend as an editable cubic Bézier.
  const nodes: PathNode[] = [];
  let incoming: DocumentPoint | undefined;
  const epsilon = perimeter * 1e-12;
  for (let rest = perimeter; rest > epsilon;) {
    const step = Math.min(rest, left.remaining, right.remaining);
    const dx = (right.point.x - left.point.x) / span;
    const dy = (right.point.y - left.point.y) / span;
    left.advance(step);
    right.advance(step);
    rest -= step;
    if (step <= epsilon) continue;
    const ex = (right.point.x - left.point.x) / span;
    const ey = (right.point.y - left.point.y) / span;
    const curved = Math.hypot(dx - ex, dy - ey) > 1e-10;
    const point = { x: origin.x + x, y: origin.y + y };
    nodes.push({
      ...point,
      ...(incoming && { in: incoming }),
      ...(curved && {
        out: { x: point.x + (dx * step) / 3, y: point.y + (dy * step) / 3 },
      }),
    });
    x += ((dx + ex) * step) / 2;
    y += ((dy + ey) * step) / 2;
    incoming = curved
      ? { x: origin.x + x - (ex * step) / 3, y: origin.y + y - (ey * step) / 3 }
      : undefined;
  }
  if (incoming) nodes[0] = { ...nodes[0], in: incoming };
  return nodes.length >= 3 ? nodes : points;
}

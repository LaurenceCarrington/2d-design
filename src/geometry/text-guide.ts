// Measures sampled text guides and their parallel contours in the original text frame.
import type { DocumentPoint, TextGuidePosition } from '../document/document';

/** One non-empty segment with its accumulated arc length and unit tangent. */
interface Segment {
  a: DocumentPoint;
  b: DocumentPoint;
  start: number;
  length: number;
  ux: number;
  uy: number;
}

/** Measures only finite-length segments, retaining a closed guide's original seam. */
export function measureGuide(points: readonly DocumentPoint[]) {
  const segments: Segment[] = [];
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i];
    const dx = b.x - a.x,
      dy = b.y - a.y,
      size = Math.hypot(dx, dy);
    if (!size) continue;
    segments.push({
      a,
      b,
      start: length,
      length: size,
      ux: dx / size,
      uy: dy / size,
    });
    length += size;
  }
  if (!length) throw new Error('The guide needs a measurable length.');
  const first = segments[0].a,
    last = segments[segments.length - 1].b;
  return { segments, length, closed: first.x === last.x && first.y === last.y };
}

/** A measured polyline in millimetres, independent of zoom and object transforms. */
type Guide = ReturnType<typeof measureGuide>;

/** Wraps a run at a closed seam or fits it between an open guide's ends. */
export function guideStart(guide: Guide, start: number, width: number): number {
  if (guide.closed)
    return start - Math.floor(start / guide.length) * guide.length;
  return Math.max(0, Math.min(start, guide.length - width));
}

/** Samples a position and tangent by arc length, including across a closed seam. */
export function sampleGuide(guide: Guide, distance: number) {
  const d = guideStart(guide, distance, 0);
  let lo = 0,
    hi = guide.segments.length - 1;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2),
      s = guide.segments[mid];
    if (s.start + s.length < d) lo = mid + 1;
    else hi = mid;
  }
  const { a, start, ux, uy } = guide.segments[lo];
  return {
    x: a.x + (d - start) * ux,
    y: a.y + (d - start) * uy,
    ux,
    uy,
    segmentIndex: lo,
  };
}

/** Finds the closest segment and resolves its longitudinal and signed normal coordinates. */
export function projectGuide(
  guide: Guide,
  p: DocumentPoint,
): TextGuidePosition {
  let best = Infinity,
    start = 0,
    gap = 0;
  for (const s of guide.segments) {
    const dx = p.x - s.a.x,
      dy = p.y - s.a.y;
    const t = Math.max(0, Math.min(s.length, dx * s.ux + dy * s.uy));
    const squared = (dx - t * s.ux) ** 2 + (dy - t * s.uy) ** 2;
    if (squared >= best) continue;
    best = squared;
    start = s.start + t;
    gap = dx * s.uy - dy * s.ux;
  }
  return { start, gap };
}

/** Offsets straight edges in parallel and joins adjacent normals at their shared vertex. */
export function parallelGuide(guide: Guide, gap: number): DocumentPoint[] {
  const { segments, closed } = guide;
  const last = segments[segments.length - 1];
  const result = segments.map((s, i) => {
    const prev = segments[i - 1] ?? (closed ? last : s);
    // Limit sharp-corner mitres to four times the gap. A reversal uses the outgoing normal.
    const dot = prev.ux * s.ux + prev.uy * s.uy;
    if (dot < -0.999999)
      return { x: s.a.x + gap * s.uy, y: s.a.y - gap * s.ux };
    const divisor = Math.max(1 + dot, Math.sqrt(2 * (1 + dot)) / 4);
    return {
      x: s.a.x + (gap * (prev.uy + s.uy)) / divisor,
      y: s.a.y - (gap * (prev.ux + s.ux)) / divisor,
    };
  });
  result.push(
    closed
      ? result[0]
      : { x: last.b.x + gap * last.uy, y: last.b.y - gap * last.ux },
  );
  return result;
}

/** Prevents an inward offset from folding a curved baseline back on itself. */
export function textTrack(original: Guide, gap: number): Guide {
  if (!gap) return original;
  const points = parallelGuide(original, gap);
  if (
    original.segments.some(
      (s, i) =>
        (points[i + 1].x - points[i].x) * s.ux +
          (points[i + 1].y - points[i].y) * s.uy <=
        0,
    )
  )
    throw new RangeError('The spacing is too tight for this curve.');
  return measureGuide(points);
}

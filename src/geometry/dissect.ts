// Finds and removes straight outline sections bounded by nodes and intersections.
import type { DocumentPoint, RectangleObject } from '../document/document';
import { findLineDeleteHit, straightOutline } from './line-delete';
import { arcWorldEndpoints } from './arc-geometry';
import {
  heartCurves,
  pathSegments,
  worldPathArc,
  shapeWorldPoint,
  textContourShapes,
} from './shape-geometry';
import {
  findCurvedDissectSection,
  type CurvedDissectSection,
} from './curved-dissect';

/** An exact removable portion of one straight segment, in document millimetres. */
export interface DissectSection {
  readonly kind: 'straight';
  readonly object: RectangleObject;
  readonly segment: number;
  readonly from: number;
  readonly to: number;
  readonly start: DocumentPoint;
  readonly end: DocumentPoint;
}

/** Finds an intersection's parameter on the target segment, including endpoint contacts. */
function crossingParameter(
  a: DocumentPoint,
  b: DocumentPoint,
  c: DocumentPoint,
  d: DocumentPoint,
): number | undefined {
  const rx = b.x - a.x,
    ry = b.y - a.y,
    sx = d.x - c.x,
    sy = d.y - c.y;
  const cross = rx * sy - ry * sx;
  const scale = Math.hypot(rx, ry) * Math.hypot(sx, sy);
  if (!scale || Math.abs(cross) <= scale * 1e-12) return;
  const x = c.x - a.x,
    y = c.y - a.y;
  const t = (x * sy - y * sx) / cross,
    u = (x * ry - y * rx) / cross;
  if (t <= 1e-10 || t >= 1 - 1e-10 || u < -1e-10 || u > 1 + 1e-10) return;
  return t;
}

/** Returns intersections with an exact affine ellipse or elliptical arc. */
function ellipseCuts(
  object: RectangleObject,
  a: DocumentPoint,
  b: DocumentPoint,
): number[] {
  const cx = object.x + object.width / 2,
    cy = object.y + object.height / 2;
  const centre = shapeWorldPoint(object, { x: cx, y: cy });
  const xAxis = shapeWorldPoint(object, { x: cx + object.width / 2, y: cy });
  const yAxis = shapeWorldPoint(object, { x: cx, y: cy + object.height / 2 });
  const ux = xAxis.x - centre.x,
    uy = xAxis.y - centre.y;
  const vx = yAxis.x - centre.x,
    vy = yAxis.y - centre.y;
  const determinant = ux * vy - uy * vx;
  if (!determinant) return [];
  /** Maps document coordinates to the unit circle without changing stored geometry. */
  function unit(point: DocumentPoint): DocumentPoint {
    const x = point.x - centre.x,
      y = point.y - centre.y;
    return {
      x: (x * vy - y * vx) / determinant,
      y: (y * ux - x * uy) / determinant,
    };
  }
  const p = unit(a),
    q = unit(b),
    dx = q.x - p.x,
    dy = q.y - p.y;
  const aa = dx * dx + dy * dy,
    bb = 2 * (p.x * dx + p.y * dy),
    cc = p.x * p.x + p.y * p.y - 1;
  const discriminant = bb * bb - 4 * aa * cc;
  if (!aa || discriminant < 0) return [];
  const root = Math.sqrt(discriminant);
  const mod = (angle: number) => ((angle % 360) + 360) % 360;
  return [(-bb - root) / (2 * aa), (-bb + root) / (2 * aa)].filter((t) => {
    if (t <= 1e-10 || t >= 1 - 1e-10) return false;
    if (object.type !== 'arc') return true;
    const start = object.arcStart ?? 0,
      sweep = object.arcSweep ?? 0;
    const angle = (Math.atan2(p.y + t * dy, p.x + t * dx) * 180) / Math.PI;
    return mod(Math.sign(sweep) * (angle - start)) <= Math.abs(sweep) + 1e-9;
  });
}

/** Solves line–cubic intersections by isolating roots between derivative extrema. */
function cubicCuts(
  curve: readonly DocumentPoint[],
  a: DocumentPoint,
  b: DocumentPoint,
): number[] {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    lengthSquared = dx * dx + dy * dy;
  const signed = curve.map((p) => (p.x - a.x) * dy - (p.y - a.y) * dx);
  if (signed.every((distance) => distance === 0)) return [];
  const c0 = signed[0],
    c1 = 3 * (signed[1] - signed[0]);
  const c2 = 3 * (signed[2] - 2 * signed[1] + signed[0]);
  const c3 = signed[3] - 3 * signed[2] + 3 * signed[1] - signed[0];
  const value = (t: number) => ((c3 * t + c2) * t + c1) * t + c0;
  const critical = [0, 1],
    A = 3 * c3,
    B = 2 * c2,
    C = c1;
  if (Math.abs(A) < 1e-15) {
    if (Math.abs(B) > 1e-15) critical.push(-C / B);
  } else {
    const disc = B * B - 4 * A * C;
    if (disc >= 0)
      critical.push(
        (-B - Math.sqrt(disc)) / (2 * A),
        (-B + Math.sqrt(disc)) / (2 * A),
      );
  }
  const bounds = critical.filter((t) => t >= 0 && t <= 1).sort((x, y) => x - y);
  const roots: number[] = [];
  const epsilon = 1e-12 * Math.max(1, ...signed.map(Math.abs));
  for (let i = 0; i < bounds.length; i++) {
    const lo = bounds[i],
      hi = bounds[i + 1];
    if (Math.abs(value(lo)) <= epsilon) roots.push(lo);
    if (hi === undefined || value(lo) * value(hi) >= 0) continue;
    let left = lo,
      right = hi,
      sign = value(lo);
    for (let step = 0; step < 55; step++) {
      const mid = (left + right) / 2;
      if (sign * value(mid) <= 0) right = mid;
      else {
        left = mid;
        sign = value(mid);
      }
    }
    roots.push((left + right) / 2);
  }
  return roots
    .map((t) => {
      const u = 1 - t;
      const x =
        u ** 3 * curve[0].x +
        3 * u * u * t * curve[1].x +
        3 * u * t * t * curve[2].x +
        t ** 3 * curve[3].x;
      const y =
        u ** 3 * curve[0].y +
        3 * u * u * t * curve[1].y +
        3 * u * t * t * curve[2].y +
        t ** 3 * curve[3].y;
      return ((x - a.x) * dx + (y - a.y) * dy) / lengthSquared;
    })
    .filter((t) => t > 1e-10 && t < 1 - 1e-10);
}

/** Locates the topmost editable section under the pointer, using visible outlines as boundaries. */
export function findDissectSection(
  visible: readonly RectangleObject[],
  editable: readonly RectangleObject[],
  point: DocumentPoint,
  tolerance: number,
): DissectSection | CurvedDissectSection | undefined {
  const hit = findLineDeleteHit(editable, point, tolerance);
  if (!hit) return;
  if (hit.segment === null || !hit.start || !hit.end)
    return findCurvedDissectSection(hit.object, visible, point, tolerance);
  const a = hit.start,
    b = hit.end,
    dx = b.x - a.x,
    dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  if (!lengthSquared) return;
  const at = Math.max(
    0,
    Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared),
  );
  const cuts = [0, 1];
  for (const object of visible) {
    const outline = straightOutline(object);
    if (!outline) {
      if (object.type === 'arc' && object.closed) {
        const [start, end] = arcWorldEndpoints(object);
        const t = crossingParameter(a, b, start, end);
        if (t !== undefined) cuts.push(t);
      }
      if (
        object.type === 'circle' ||
        object.type === 'ellipse' ||
        object.type === 'arc'
      )
        cuts.push(...ellipseCuts(object, a, b));
      else {
        const curves =
          object.type === 'heart'
            ? heartCurves(object)
            : object.type === 'path' || object.type === 'text'
              ? (object.type === 'text'
                  ? textContourShapes(object)
                  : [object]
                ).flatMap((shape) =>
                  pathSegments(shape).flatMap(({ curve, weight }) => {
                    if (!weight) return [curve];
                    cuts.push(
                      ...ellipseCuts(worldPathArc(shape, curve, weight), a, b),
                    );
                    return [];
                  }),
                )
              : [];
        for (const curve of curves)
          cuts.push(
            ...cubicCuts(
              curve.map((point) => shapeWorldPoint(object, point)),
              a,
              b,
            ),
          );
      }
      continue;
    }
    const count = outline.closed
      ? outline.points.length
      : outline.points.length - 1;
    for (let i = 0; i < count; i++) {
      if (object.id === hit.object.id && i === hit.segment) continue;
      const t = crossingParameter(
        a,
        b,
        outline.points[i],
        outline.points[(i + 1) % outline.points.length],
      );
      if (t !== undefined) cuts.push(t);
    }
  }
  cuts.sort((a, b) => a - b);
  const unique = cuts.filter(
    (cut, index) => index === 0 || cut - cuts[index - 1] > 1e-10,
  );
  const next = unique.findIndex((cut) => cut > at + 1e-10);
  const index = next < 0 ? unique.length - 2 : Math.max(0, next - 1);
  const from = unique[index],
    to = unique[index + 1];
  return {
    kind: 'straight',
    object: hit.object,
    segment: hit.segment,
    from,
    to,
    start: { x: a.x + from * dx, y: a.y + from * dy },
    end: { x: a.x + to * dx, y: a.y + to * dy },
  };
}

/** Retains the connected straight runs on either side of the deleted section. */
export function remainingDissectPaths(
  section: DissectSection,
): DocumentPoint[][] | undefined {
  const outline = straightOutline(section.object);
  if (!outline) return;
  const { points, closed } = outline,
    segment = section.segment;
  const count = closed ? points.length : points.length - 1;
  if (
    !Number.isInteger(segment) ||
    segment < 0 ||
    segment >= count ||
    section.from < 0 ||
    section.to > 1 ||
    section.from >= section.to
  )
    return;
  /** Avoids repeated endpoints and rejects empty or zero-length runs. */
  function clean(path: DocumentPoint[]): DocumentPoint[] | undefined {
    const result = path.filter(
      (p, i) => !i || p.x !== path[i - 1].x || p.y !== path[i - 1].y,
    );
    return result.length >= 2 &&
      result.some((p) => p.x !== result[0].x || p.y !== result[0].y)
      ? result
      : undefined;
  }
  if (closed) {
    const path = clean([
      section.end,
      ...Array.from(
        { length: points.length },
        (_, i) => points[(segment + 1 + i) % points.length],
      ),
      section.start,
    ]);
    return path ? [path] : [];
  }
  const before = clean([...points.slice(0, segment + 1), section.start]);
  const after = clean([section.end, ...points.slice(segment + 1)]);
  return [before, after].filter((path): path is DocumentPoint[] =>
    Boolean(path),
  );
}

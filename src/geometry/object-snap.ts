// Calculates exact CAD snap candidates in document millimetres, without SVG geometry.
import type { DesignDocument, RectangleObject } from '../document/document';
import type { WorldPoint } from '../rendering/viewport';
import {
  heartCurves,
  pathSegments,
  pathLocalNodes,
  shapeBounds,
  shapeVertices,
  shapeWorldPoint,
  textContourShapes,
} from './shape-geometry';
import { rectangleCentre } from './rectangle-transform';
import { arcWorldEndpoints } from './arc-geometry';

/** Snap categories in tie-breaking order, before grid snapping. */
export const SNAP_TYPES = [
  'endpoint',
  'intersection',
  'midpoint',
  'centre',
  'quadrant',
  'perpendicular',
  'tangent',
  'insertion',
  'nearest',
  'extension',
] as const;
export type SnapType = (typeof SNAP_TYPES)[number];
/** A candidate is a true point on the relevant geometry, except a straight extension. */
export interface SnapCandidate {
  readonly point: WorldPoint;
  readonly type: SnapType | 'grid';
}
/** Chooses the nearest accepted candidate; ties prefer the documented object-type order, then grid. */
export function chooseSnap(
  point: WorldPoint,
  scale: number,
  candidates: readonly SnapCandidate[],
  accepts?: (candidate: WorldPoint) => boolean,
): SnapCandidate | undefined {
  let best: SnapCandidate | undefined,
    distance = Infinity;
  const priority = (candidate: SnapCandidate): number =>
    candidate.type === 'grid'
      ? SNAP_TYPES.length
      : SNAP_TYPES.indexOf(candidate.type);
  for (const candidate of candidates) {
    if (accepts && !accepts(candidate.point)) continue;
    const current =
      Math.hypot(candidate.point.x - point.x, candidate.point.y - point.y) *
      scale;
    if (
      current < distance - 1e-7 ||
      (Math.abs(current - distance) <= 1e-7 &&
        best &&
        priority(candidate) < priority(best))
    ) {
      best = candidate;
      distance = current;
    }
  }
  return best;
}
/** Segment and circle primitives are exact after the object's affine transform. */
type Segment = { a: WorldPoint; b: WorldPoint };
type Circle = {
  centre: WorldPoint;
  radius: number;
  contains: (point: WorldPoint) => boolean;
};
type Entry = {
  object: RectangleObject;
  segments: Segment[];
  circle?: Circle;
  bounds: ReturnType<typeof shapeBounds>;
};
const CELL = 64;
const MAX_CELLS = 256;
const EPS = 1e-10;

/** Transforms a point on the original ellipse into document space. */
function ellipsePoint(object: RectangleObject, angle: number): WorldPoint {
  return shapeWorldPoint(object, {
    x: object.x + (object.width * (1 + Math.cos(angle))) / 2,
    y: object.y + (object.height * (1 + Math.sin(angle))) / 2,
  });
}
/** Returns whether an angle is inside the signed arc sweep. */
function angleOnArc(object: RectangleObject, angle: number): boolean {
  if (object.type !== 'arc') return true;
  const start = ((object.arcStart ?? 0) * Math.PI) / 180;
  const sweep = ((object.arcSweep ?? 0) * Math.PI) / 180;
  const mod = (value: number): number =>
    ((value % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  return (
    (sweep >= 0 ? mod(angle - start) : mod(start - angle)) <=
    Math.abs(sweep) + EPS
  );
}
/** Converts straight-sided objects to exact world-space segments and circular objects to circles. */
function makeEntry(object: RectangleObject): Entry {
  let points: WorldPoint[] = [];
  let closed = false;
  if (object.type === 'line')
    points = [
      { x: object.x, y: object.y },
      { x: object.x + object.width, y: object.y },
    ];
  else if (object.type === 'rectangle') {
    points = [
      { x: object.x, y: object.y },
      { x: object.x + object.width, y: object.y },
      { x: object.x + object.width, y: object.y + object.height },
      { x: object.x, y: object.y + object.height },
    ];
    closed = true;
  } else if (object.type === 'path' || object.type === 'text') {
    const segments = (
      object.type === 'text' ? textContourShapes(object) : [object]
    )
      .flatMap((part) => pathSegments(part))
      .filter((segment) => !segment.curved);
    const worldSegments = segments.map(({ curve }) => ({
      a: shapeWorldPoint(object, curve[0]),
      b: shapeWorldPoint(object, curve[3]),
    }));
    return { object, segments: worldSegments, bounds: shapeBounds(object) };
  } else if (
    ['polygon', 'star', 'polyline', 'freehand'].includes(object.type)
  ) {
    points = shapeVertices(object);
    closed = object.type === 'polygon' || object.type === 'star';
  }
  points = points.map((p) => shapeWorldPoint(object, p));
  const segments = points.slice(1).map((p, i) => ({ a: points[i], b: p }));
  if (closed && points.length > 1)
    segments.push({ a: points[points.length - 1], b: points[0] });
  if (object.type === 'arc' && object.closed) {
    const [a, b] = arcWorldEndpoints(object);
    segments.push({ a, b });
  }
  let circle: Circle | undefined;
  if (
    ['circle', 'ellipse', 'arc'].includes(object.type) &&
    object.width === object.height &&
    (object.shear ?? 0) === 0
  ) {
    const centre = rectangleCentre(object);
    circle = {
      centre,
      radius: object.width / 2,
      contains: (p) => {
        const angle =
          Math.atan2(p.y - centre.y, p.x - centre.x) -
          (object.rotation * Math.PI) / 180;
        return angleOnArc(object, object.mirrored ? Math.PI - angle : angle);
      },
    };
  }
  let bounds = shapeBounds(object);
  // Arc centres may lie outside the swept outline but are valid snap targets.
  if (object.type === 'arc') {
    const centre = shapeWorldPoint(object, rectangleCentre(object));
    const x = Math.min(bounds.x, centre.x),
      y = Math.min(bounds.y, centre.y);
    bounds = {
      ...bounds,
      x,
      y,
      width: Math.max(bounds.x + bounds.width, centre.x) - x,
      height: Math.max(bounds.y + bounds.height, centre.y) - y,
    };
  }
  return { object, segments, circle, bounds };
}
/** Projects a point onto the infinite line and reports its segment parameter. */
function projection(
  p: WorldPoint,
  s: Segment,
): { point: WorldPoint; t: number } | undefined {
  const dx = s.b.x - s.a.x,
    dy = s.b.y - s.a.y,
    length = dx * dx + dy * dy;
  if (!length) return;
  const t = ((p.x - s.a.x) * dx + (p.y - s.a.y) * dy) / length;
  return { point: { x: s.a.x + t * dx, y: s.a.y + t * dy }, t };
}
/** Calculates one intersection of two finite straight segments, excluding collinear overlaps. */
function segmentIntersection(a: Segment, b: Segment): WorldPoint | undefined {
  const ax = a.b.x - a.a.x,
    ay = a.b.y - a.a.y,
    bx = b.b.x - b.a.x,
    by = b.b.y - b.a.y;
  const cross = ax * by - ay * bx;
  if (
    Math.abs(cross) <=
    Number.EPSILON * Math.hypot(ax, ay) * Math.hypot(bx, by) * 8
  )
    return;
  const dx = b.a.x - a.a.x,
    dy = b.a.y - a.a.y,
    t = (dx * by - dy * bx) / cross,
    u = (dx * ay - dy * ax) / cross;
  if (t < -EPS || t > 1 + EPS || u < -EPS || u > 1 + EPS) return;
  return { x: a.a.x + t * ax, y: a.a.y + t * ay };
}
/** Computes exact finite-segment/circle intersections, retaining only points on an arc. */
function segmentCircle(s: Segment, c: Circle): WorldPoint[] {
  const projected = projection(c.centre, s);
  if (!projected) return [];
  const dx = s.b.x - s.a.x,
    dy = s.b.y - s.a.y,
    length = Math.hypot(dx, dy);
  const d = Math.hypot(
    projected.point.x - c.centre.x,
    projected.point.y - c.centre.y,
  );
  if (d > c.radius) return [];
  const dt = Math.sqrt(Math.max(0, c.radius * c.radius - d * d)) / length;
  return [projected.t - dt, projected.t + dt]
    .filter((t) => t >= -EPS && t <= 1 + EPS)
    .map((t) => ({ x: s.a.x + t * dx, y: s.a.y + t * dy }))
    .filter(c.contains);
}
/** Computes exact circle-circle intersections, excluding coincident circles. */
function circleIntersections(a: Circle, b: Circle): WorldPoint[] {
  const dx = b.centre.x - a.centre.x,
    dy = b.centre.y - a.centre.y,
    d = Math.hypot(dx, dy);
  if (!d || d > a.radius + b.radius || d < Math.abs(a.radius - b.radius))
    return [];
  const along = (a.radius * a.radius - b.radius * b.radius + d * d) / (2 * d),
    h = Math.sqrt(Math.max(0, a.radius * a.radius - along * along));
  const x = a.centre.x + (along * dx) / d,
    y = a.centre.y + (along * dy) / d;
  return [
    { x: x - (h * dy) / d, y: y + (h * dx) / d },
    { x: x + (h * dy) / d, y: y - (h * dx) / d },
  ].filter((p) => a.contains(p) && b.contains(p));
}
/** Reuses a spatial index until the document changes; transformed objects are excluded. */
export function createObjectSnapIndex(document: DesignDocument): {
  query(
    point: WorldPoint,
    radius: number,
    excluded: ReadonlySet<string>,
    types: Readonly<Record<SnapType, boolean>>,
    start?: WorldPoint,
  ): SnapCandidate[];
  resetGesture(): void;
  dispose(): void;
} {
  let frozen = false;
  let dirty = true,
    cells = new Map<string, Entry[]>(),
    large: Entry[] = [],
    all: Entry[] = [];
  const unsubscribe = document.subscribe(() => {
    dirty = true;
  });
  /** Rebuilds coarse world-space buckets only after geometry or visibility changes. */
  function rebuild(): void {
    cells = new Map();
    large = [];
    all = [];
    const visible = new Set(
      document.layers.filter((l) => l.visible !== false).map((l) => l.id),
    );
    for (const object of document.objects) {
      if (!visible.has(object.layerId)) continue;
      const entry = makeEntry(object);
      all.push(entry);
      const b = entry.bounds,
        x0 = Math.floor(b.x / CELL),
        x1 = Math.floor((b.x + b.width) / CELL),
        y0 = Math.floor(b.y / CELL),
        y1 = Math.floor((b.y + b.height) / CELL);
      if ((x1 - x0 + 1) * (y1 - y0 + 1) > MAX_CELLS) {
        large.push(entry);
        continue;
      }
      for (let x = x0; x <= x1; x++)
        for (let y = y0; y <= y1; y++) {
          const key = `${x},${y}`;
          const list = cells.get(key) ?? [];
          list.push(entry);
          cells.set(key, list);
        }
    }
    dirty = false;
  }
  /** Generates only mathematically defined candidates within the requested screen-equivalent radius. */
  function query(
    point: WorldPoint,
    radius: number,
    excluded: ReadonlySet<string>,
    types: Readonly<Record<SnapType, boolean>>,
    start?: WorldPoint,
  ): SnapCandidate[] {
    // While transforming, cached targets stay fixed; moving source objects are excluded.
    if (dirty && (!excluded.size || !frozen)) rebuild();
    frozen = excluded.size > 0;
    const near = new Set<Entry>(large);
    const x0 = Math.floor((point.x - radius) / CELL),
      x1 = Math.floor((point.x + radius) / CELL),
      y0 = Math.floor((point.y - radius) / CELL),
      y1 = Math.floor((point.y + radius) / CELL);
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++)
        for (const e of cells.get(`${x},${y}`) ?? []) near.add(e);
    const entries = [...near].filter((e) => {
      const b = e.bounds;
      return (
        !excluded.has(e.object.id) &&
        point.x >= b.x - radius &&
        point.x <= b.x + b.width + radius &&
        point.y >= b.y - radius &&
        point.y <= b.y + b.height + radius
      );
    });
    /** Rejects segments whose own bounds cannot reach this query. */
    function segmentNear(s: Segment): boolean {
      return (
        point.x >= Math.min(s.a.x, s.b.x) - radius &&
        point.x <= Math.max(s.a.x, s.b.x) + radius &&
        point.y >= Math.min(s.a.y, s.b.y) - radius &&
        point.y <= Math.max(s.a.y, s.b.y) + radius
      );
    }
    const result: SnapCandidate[] = [];
    /** Ignores disabled and out-of-radius candidates before arbitration. */
    function add(type: SnapType, p: WorldPoint): void {
      if (
        types[type] &&
        Number.isFinite(p.x) &&
        Number.isFinite(p.y) &&
        Math.hypot(p.x - point.x, p.y - point.y) <= radius + 1e-12
      )
        result.push({ type, point: p });
    }
    for (const e of entries) {
      const o = e.object;
      for (const s of e.segments) {
        if (!segmentNear(s)) continue;
        add('endpoint', s.a);
        add('endpoint', s.b);
        add('midpoint', { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 });
        const nearest = projection(point, s);
        if (nearest && nearest.t >= 0 && nearest.t <= 1)
          add('nearest', nearest.point);
        if (start) {
          const perpendicular = projection(start, s);
          if (perpendicular && perpendicular.t >= 0 && perpendicular.t <= 1)
            add('perpendicular', perpendicular.point);
        }
      }
      if (
        ['rectangle', 'ellipse', 'circle', 'polygon', 'star', 'arc'].includes(
          o.type,
        )
      )
        add('centre', shapeWorldPoint(o, rectangleCentre(o)));
      if (o.type === 'path')
        for (const node of pathLocalNodes(o))
          add('endpoint', shapeWorldPoint(o, node));
      if (o.type === 'heart')
        for (const curve of heartCurves(o))
          add('endpoint', shapeWorldPoint(o, curve[0]));
      if (o.type === 'arc') {
        const a = ((o.arcStart ?? 0) * Math.PI) / 180,
          sweep = ((o.arcSweep ?? 0) * Math.PI) / 180;
        add('endpoint', ellipsePoint(o, a));
        add('endpoint', ellipsePoint(o, a + sweep));
        if (e.circle) add('midpoint', ellipsePoint(o, a + sweep / 2));
      }
      if (o.type === 'circle' || o.type === 'ellipse') {
        // World-axis extrema of the transformed ellipse, rather than its local axes.
        const a = (o.rotation * Math.PI) / 180,
          rx = o.width / 2,
          ry = o.height / 2,
          shear = o.shear ?? 0;
        for (const angle of [
          Math.atan2(
            ry * (shear * Math.cos(a) - Math.sin(a)),
            (o.mirrored ? -rx : rx) * Math.cos(a),
          ),
          Math.atan2(
            ry * (shear * Math.sin(a) + Math.cos(a)),
            (o.mirrored ? -rx : rx) * Math.sin(a),
          ),
        ]) {
          add('quadrant', ellipsePoint(o, angle));
          add('quadrant', ellipsePoint(o, angle + Math.PI));
        }
      }
      if (e.circle) {
        const c = e.circle,
          dx = point.x - c.centre.x,
          dy = point.y - c.centre.y,
          d = Math.hypot(dx, dy);
        if (d) {
          const p = {
            x: c.centre.x + (c.radius * dx) / d,
            y: c.centre.y + (c.radius * dy) / d,
          };
          if (c.contains(p)) add('nearest', p);
        }
        if (start) {
          const sx = start.x - c.centre.x,
            sy = start.y - c.centre.y,
            sd = Math.hypot(sx, sy);
          if (sd) {
            for (const sign of [-1, 1]) {
              const p = {
                x: c.centre.x + (sign * c.radius * sx) / sd,
                y: c.centre.y + (sign * c.radius * sy) / sd,
              };
              if (c.contains(p)) add('perpendicular', p);
            }
          }
          if (sd >= c.radius && sd > 0) {
            const base = Math.atan2(sy, sx),
              offset = Math.acos(c.radius / sd);
            for (const angle of [base - offset, base + offset]) {
              const p = {
                x: c.centre.x + c.radius * Math.cos(angle),
                y: c.centre.y + c.radius * Math.sin(angle),
              };
              if (c.contains(p)) add('tangent', p);
            }
          }
        }
      }
    }
    if (types.extension)
      for (const e of all)
        if (!excluded.has(e.object.id))
          for (const s of e.segments) {
            const p = projection(point, s);
            if (p && (p.t < 0 || p.t > 1)) add('extension', p.point);
          }
    if (types.intersection)
      for (let i = 0; i < entries.length; i++)
        for (let j = i + 1; j < entries.length; j++) {
          const a = entries[i],
            b = entries[j];
          for (const s of a.segments.filter(segmentNear)) {
            for (const t of b.segments.filter(segmentNear)) {
              const p = segmentIntersection(s, t);
              if (p) add('intersection', p);
            }
            if (b.circle)
              for (const p of segmentCircle(s, b.circle))
                add('intersection', p);
          }
          if (a.circle) {
            for (const s of b.segments.filter(segmentNear))
              for (const p of segmentCircle(s, a.circle))
                add('intersection', p);
            if (b.circle)
              for (const p of circleIntersections(a.circle, b.circle))
                add('intersection', p);
          }
        }
    return result;
  }
  return {
    query,
    resetGesture: () => {
      frozen = false;
    },
    dispose: unsubscribe,
  };
}

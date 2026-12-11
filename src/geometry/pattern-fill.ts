// Clips physically sized pattern centre-lines to fill contours without modifying source curves.
import type {
  DocumentPoint,
  RectangleObject,
  ShapeFill,
} from '../document/document';
import { previewContour } from './preview-contours';
import { isBasicFillPattern, type FillPattern } from '../document/fill-pattern';
import { patternTile } from './pattern-tile';
import {
  isClosedFillShape,
  shapeWorldPoint,
  textContourShapes,
} from './shape-geometry';
import { rectangleCentre, rotatePoint } from './rectangle-transform';

/** A clipped line's endpoints, in the filled object's local millimetre coordinates. */
export type HatchSegment = readonly [DocumentPoint, DocumentPoint];
/** An occupied interval on one hatch row, in millimetres. */
type Interval = [number, number];
/** Temporary flattened boundary points, never stored as source geometry. */
type Polygon = readonly DocumentPoint[];

/** Maximum world-space chord error when deriving fabrication paths from curved boundaries. */
const TOLERANCE_MM = 0.001;
const MAX_LINES = 20000;
const MAX_CROSSINGS = 300000;

/** Maps a world point back to the unrotated, unmirrored target frame. */
function localPoint(
  shape: RectangleObject,
  point: DocumentPoint,
): DocumentPoint {
  const centre = rectangleCentre(shape);
  const p = rotatePoint(point, centre, -shape.rotation);
  const x = p.x - (shape.shear ?? 0) * (p.y - centre.y);
  return { x: shape.mirrored ? 2 * centre.x - x : x, y: p.y };
}

/** Converts source outlines to local polygons at the same precision as solid fill derivation. */
function polygons(
  boundary: RectangleObject,
  target: RectangleObject,
): Polygon[] {
  const parts =
    boundary.type === 'fill-region' || boundary.type === 'text'
      ? textContourShapes(boundary)
      : [boundary];
  return parts.map((part) =>
    previewContour(
      part,
      'engrave',
      Math.min(TOLERANCE_MM, Math.min(part.width, part.height) / 1000),
    ).points.map((p) => localPoint(target, p)),
  );
}

/** Returns sorted even-odd interior intervals from half-open edge crossings. */
function intervals(crossings: number[]): Interval[] {
  crossings.sort((a, b) => a - b);
  const result: Interval[] = [];
  for (let i = 0; i + 1 < crossings.length; i += 2)
    if (crossings[i + 1] - crossings[i] > 1e-9)
      result.push([crossings[i], crossings[i + 1]]);
  return result;
}

/** Intersects sorted, disjoint line intervals. */
function intersect(a: Interval[], b: Interval[]): Interval[] {
  const result: Interval[] = [];
  let i = 0,
    j = 0;
  while (i < a.length && j < b.length) {
    const start = Math.max(a[i][0], b[j][0]);
    const end = Math.min(a[i][1], b[j][1]);
    if (end - start > 1e-9) result.push([start, end]);
    if (a[i][1] < b[j][1]) i++;
    else j++;
  }
  return result;
}

/** Subtracts sorted hole intervals, retaining all disconnected portions of a line. */
function subtract(a: Interval[], b: Interval[]): Interval[] {
  const result: Interval[] = [];
  let j = 0;
  for (const [start, end] of a) {
    let cursor = start;
    while (j < b.length && b[j][1] <= cursor) j++;
    for (let k = j; k < b.length && b[k][0] < end; k++) {
      if (b[k][0] - cursor > 1e-9)
        result.push([cursor, Math.min(end, b[k][0])]);
      cursor = Math.max(cursor, b[k][1]);
      if (cursor >= end) break;
    }
    if (end - cursor > 1e-9) result.push([cursor, end]);
  }
  return result;
}

/** Reports bounded-work failures without silently dropping engraving lines. */
function tooComplex(): Error {
  return new Error(
    'This pattern is too dense or complex to export accurately. Increase its spacing or reduce its area.',
  );
}

/** Finds the first sorted row at or above a coordinate. */
function lowerBound(values: readonly number[], value: number): number {
  let lo = 0,
    hi = values.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (values[mid] < value) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Finite stroke in its line family's along/perpendicular coordinates. */
interface TileCandidate {
  readonly a: number;
  readonly b: number;
  readonly v: number;
}

/** Parallel tile strokes share one projection and one scan of the boundary. */
interface TileDirection {
  readonly c: number;
  readonly s: number;
  readonly candidates: TileCandidate[];
}

/** Clips repeating finite motifs using arbitrary scan rows rather than testing every tile against every edge. */
function tiledSegments(
  shape: RectangleObject,
  pattern: FillPattern,
  target: Polygon[],
  inclusions: Polygon[][],
  exclusions: Polygon[][],
): HatchSegment[] {
  const tile = patternTile(pattern.kind);
  const spacing = pattern.spacing;
  const w = tile.width * spacing,
    h = tile.height * spacing;
  const angle = (pattern.angle * Math.PI) / 180;
  const c =
    pattern.angle % 90 === 0 ? Math.round(Math.cos(angle)) : Math.cos(angle);
  const s =
    pattern.angle % 90 === 0 ? Math.round(Math.sin(angle)) : Math.sin(angle);
  /** Rotates local millimetres into the repeating tile's axes. */
  function project(p: DocumentPoint): DocumentPoint {
    const x = p.x - shape.x,
      y = p.y - shape.y;
    return { x: x * c + y * s, y: -x * s + y * c };
  }
  const rotated = target.map((poly) => poly.map(project));
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;
  for (const poly of rotated)
    for (const p of poly) {
      left = Math.min(left, p.x);
      right = Math.max(right, p.x);
      top = Math.min(top, p.y);
      bottom = Math.max(bottom, p.y);
    }
  if (![left, right, top, bottom].every(Number.isFinite)) return [];
  const firstX = Math.floor(left / w),
    lastX = Math.floor(right / w);
  const firstY = Math.floor(top / h),
    lastY = Math.floor(bottom / h);
  const tileCount = (lastX - firstX + 1) * (lastY - firstY + 1);
  if (
    ![firstX, lastX, firstY, lastY].every(Number.isSafeInteger) ||
    tileCount * tile.strokes.length > MAX_LINES * 4
  )
    throw tooComplex();

  const families = new Map<string, TileDirection>();
  for (const [x1, y1, x2, y2] of tile.strokes) {
    let dx = x2 - x1,
      dy = y2 - y1;
    // Canonicalize line direction; an edge is a centre-line, not a traversal direction.
    if (dx < 0 || (dx === 0 && dy < 0)) {
      dx = -dx;
      dy = -dy;
    }
    const length = Math.hypot(dx, dy);
    const ux = dx / length,
      uy = dy / length;
    const key = `${ux.toFixed(10)}:${uy.toFixed(10)}`;
    let family = families.get(key);
    if (!family) {
      family = { c: ux, s: uy, candidates: [] };
      families.set(key, family);
    }
    const { c: a, s: b } = family;
    for (let j = firstY; j <= lastY; j++)
      for (let i = firstX; i <= lastX; i++) {
        const ax = x1 * spacing + i * w,
          ay = y1 * spacing + j * h;
        const bx = x2 * spacing + i * w,
          by = y2 * spacing + j * h;
        // Skip strokes with disjoint bounding boxes before clipping.
        if (
          Math.max(ax, bx) < left ||
          Math.min(ax, bx) > right ||
          Math.max(ay, by) < top ||
          Math.min(ay, by) > bottom
        )
          continue;
        const u1 = ax * a + ay * b,
          u2 = bx * a + by * b;
        family.candidates.push({
          a: Math.min(u1, u2),
          b: Math.max(u1, u2),
          v: -ax * b + ay * a,
        });
      }
  }

  const include = inclusions.map((group) =>
    group.map((poly) => poly.map(project)),
  );
  const exclude = exclusions.map((group) =>
    group.map((poly) => poly.map(project)),
  );
  const result: HatchSegment[] = [];
  let crossings = 0;
  for (const family of families.values()) {
    const { c: ux, s: uy, candidates } = family;
    candidates.sort((a, b) => a.v - b.v);
    const rowValues: number[] = [];
    const rowCandidates: TileCandidate[][] = [];
    // Periodic copies share theoretical rows. Merge only sub-nanometre
    // arithmetic noise, far below the millimetre curve tolerance.
    for (const candidate of candidates) {
      if (!rowValues.length || candidate.v - rowValues.at(-1)! > 1e-9) {
        rowValues.push(candidate.v);
        rowCandidates.push([]);
      }
      rowCandidates.at(-1)!.push(candidate);
    }
    if (
      rowValues.length * (1 + include.length + exclude.length) >
      MAX_CROSSINGS
    )
      throw tooComplex();
    /** Projects an outline's tile coordinates into this parallel line family's axes. */
    const axis = (p: DocumentPoint): DocumentPoint => ({
      x: p.x * ux + p.y * uy,
      y: -p.x * uy + p.y * ux,
    });
    /** Scans only the finite, sorted rows crossed by each polygon edge. */
    function scan(polys: Polygon[]): Interval[][] {
      const rows: number[][] = rowValues.map(() => []);
      for (const poly of polys) {
        const projected = poly.map(axis);
        for (let i = 0; i < projected.length; i++) {
          const a = projected[i],
            b = projected[(i + 1) % projected.length];
          if (a.y === b.y) continue;
          const start = lowerBound(rowValues, Math.min(a.y, b.y));
          const end = lowerBound(rowValues, Math.max(a.y, b.y));
          for (let row = start; row < end; row++) {
            if (++crossings > MAX_CROSSINGS) throw tooComplex();
            const v = rowValues[row];
            rows[row].push(a.x + ((b.x - a.x) * (v - a.y)) / (b.y - a.y));
          }
        }
      }
      return rows.map(intervals);
    }
    /** Restores a clipped endpoint from line-family axes through the tile rotation. */
    function restore(u: number, v: number): DocumentPoint {
      const x = u * ux - v * uy,
        y = u * uy + v * ux;
      return { x: shape.x + x * c - y * s, y: shape.y + x * s + y * c };
    }
    const rows = scan(rotated);
    for (const [groups, operation] of [
      [include, intersect],
      [exclude, subtract],
    ] as const)
      for (const group of groups) {
        const clips = scan(group);
        for (let i = 0; i < rows.length; i++)
          rows[i] = operation(rows[i], clips[i]);
      }
    for (let i = 0; i < rows.length; i++) {
      const v = rowValues[i];
      // Sort the candidate intervals once, then use the same two-pointer
      // intersection as the basic hatch. Join adjacency, not separate gaps.
      const strokes = rowCandidates[i]
        .map(({ a, b }): Interval => [a, b])
        .sort((a, b) => a[0] - b[0]);
      const merged: Interval[] = [];
      for (const stroke of strokes) {
        const last = merged.at(-1);
        if (last && stroke[0] <= last[1] + 1e-9)
          last[1] = Math.max(last[1], stroke[1]);
        else merged.push(stroke);
      }
      for (const [a, b] of intersect(rows[i], merged)) {
        if (result.length >= MAX_LINES) throw tooComplex();
        result.push([restore(a, v), restore(b, v)]);
      }
    }
  }
  return result;
}

/** Derives explicit fabrication lines for SVG, PDF, DXF and the 3D preview. */
export function patternFillSegments(
  shape: RectangleObject,
  fill: ShapeFill,
  visible: ReadonlyMap<string, RectangleObject>,
): HatchSegment[] {
  const pattern = fill.pattern;
  if (!pattern || !isClosedFillShape(shape)) return [];
  const included = (fill.inclusions ?? []).map((id) => visible.get(id));
  if (included.some((part) => !part || !isClosedFillShape(part))) return [];
  const excluded = (fill.exclusions ?? []).flatMap((id) => {
    const part = visible.get(id);
    return part && isClosedFillShape(part) ? [part] : [];
  });
  const target = polygons(shape, shape);
  const inclusions = included.map((part) => polygons(part!, shape));
  const exclusions = excluded.map((part) => polygons(part, shape));
  if (!isBasicFillPattern(pattern.kind))
    return tiledSegments(shape, pattern, target, inclusions, exclusions);
  const result: HatchSegment[] = [];
  const pitch = pattern.spacing;

  for (const degrees of pattern.kind === 'crosshatch'
    ? [pattern.angle, pattern.angle + 90]
    : [pattern.angle]) {
    const angle = (degrees * Math.PI) / 180;
    // Exact cardinal axes avoid spurious intersections along parallel edges.
    const c =
      degrees % 90 === 0 ? Math.round(Math.cos(angle)) : Math.cos(angle);
    const s =
      degrees % 90 === 0 ? Math.round(Math.sin(angle)) : Math.sin(angle);
    /** Projects the local point onto axes parallel and perpendicular to the lines. */
    const project = (point: DocumentPoint): DocumentPoint => {
      const x = point.x - shape.x,
        y = point.y - shape.y;
      return { x: x * c + y * s, y: -x * s + y * c };
    };
    /** Restores the pattern tile coordinates to the local object frame. */
    const restore = (u: number, v: number): DocumentPoint => ({
      x: shape.x + u * c - v * s,
      y: shape.y + u * s + v * c,
    });
    const rotated = target.map((poly) => poly.map(project));
    let low = Infinity,
      high = -Infinity;
    for (const poly of rotated)
      for (const p of poly) {
        low = Math.min(low, p.y);
        high = Math.max(high, p.y);
      }
    if (!Number.isFinite(low) || !Number.isFinite(high)) continue;
    // Half-pitch phase matches the SVG pattern tile and keeps a horizontal edge
    // at the object's origin from becoming an extra engraving stroke.
    const first = Math.ceil(low / pitch - 0.5);
    const last = Math.ceil(high / pitch - 0.5) - 1;
    const count = Math.max(0, last - first + 1);
    if (
      !Number.isSafeInteger(first) ||
      !Number.isSafeInteger(last) ||
      count > MAX_LINES
    )
      throw tooComplex();
    if (count * (1 + inclusions.length + exclusions.length) > MAX_CROSSINGS)
      throw tooComplex();
    let crossings = 0;
    /** Buckets an edge only into rows it crosses; no row/edge Cartesian product. */
    function scan(polys: Polygon[]): Interval[][] {
      const rows: number[][] = Array.from({ length: count }, () => []);
      for (const poly of polys) {
        for (let i = 0; i < poly.length; i++) {
          const a = poly[i],
            b = poly[(i + 1) % poly.length];
          if (a.y === b.y) continue;
          const start = Math.max(
            first,
            Math.ceil(Math.min(a.y, b.y) / pitch - 0.5),
          );
          const end = Math.min(
            last,
            Math.ceil(Math.max(a.y, b.y) / pitch - 0.5) - 1,
          );
          for (let row = start; row <= end; row++) {
            if (++crossings > MAX_CROSSINGS) throw tooComplex();
            const v = (row + 0.5) * pitch;
            rows[row - first].push(
              a.x + ((b.x - a.x) * (v - a.y)) / (b.y - a.y),
            );
          }
        }
      }
      return rows.map(intervals);
    }
    const rows = scan(rotated);
    for (const [groups, operation] of [
      [inclusions, intersect],
      [exclusions, subtract],
    ] as const)
      for (const group of groups) {
        const clips = scan(group.map((poly) => poly.map(project)));
        for (let i = 0; i < count; i++) rows[i] = operation(rows[i], clips[i]);
      }
    for (let i = 0; i < count; i++) {
      const v = (first + i + 0.5) * pitch;
      for (const [a, b] of rows[i]) {
        if (result.length >= MAX_LINES) throw tooComplex();
        result.push([restore(a, v), restore(b, v)]);
      }
    }
  }
  return result;
}

/** Maps clipped segments through the same exact object affine transform used by the canvas. */
export function worldHatchSegment(
  shape: RectangleObject,
  segment: HatchSegment,
): HatchSegment {
  return [
    shapeWorldPoint(shape, segment[0]),
    shapeWorldPoint(shape, segment[1]),
  ];
}

import type {
  RectangleObject as Shape,
  DocumentPoint as Point,
} from '../document/document';
import { containsFillPoint, independentFillArea } from './fill-hit';
import { distanceToSegment, previewContour } from './preview-contours';
import {
  pathSegments,
  shapeWorldPoint,
  shapeBounds,
  shapeMayBeNear,
  textContourShapes,
} from './shape-geometry';

export interface MeasuredEdge {
  points: Point[];
  length: number;
  startHandle?: Point;
  endHandle?: Point;
}
export interface Measurement {
  shape: Shape;
  edges: MeasuredEdge[];
  corners: { point: Point; degrees: number }[];
  length: number;
  area?: number;
  width: number;
  height: number;
  radius?: number;
  sweep?: number;
}
const cache = new WeakMap<Shape, Measurement>();
const degrees = 180 / Math.PI;
const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

function edge(points: Point[]): MeasuredEdge {
  let length = 0;
  for (let i = 1; i < points.length; i++)
    length += distance(points[i - 1], points[i]);
  return { points, length };
}

/** Keep editable edges intact even when curves need many samples for picking. */
function outline(shape: Shape) {
  const ends: number[] = [];
  const tolerance = Math.max(
    0.0001,
    (Math.max(shape.width, shape.height) * (1 + Math.abs(shape.shear ?? 0))) /
      1000000,
  );
  const contour = previewContour(shape, 'cut', tolerance, (i) => ends.push(i));
  const points = [...contour.points];
  const last = points.length - 1;
  if (contour.closed) points.push(points[0]);
  if (shape.type === 'arc') {
    ends.push(last);
    if (contour.closed) ends.push(last + 1);
  } else if (['ellipse', 'circle', 'freehand', 'heart'].includes(shape.type))
    ends.push(points.length - 1);
  else if (shape.type !== 'path')
    for (let i = 1; i < points.length; i++) ends.push(i);
  // Use exact Bézier handles for corner tangents instead of sampled chords.
  const segments =
    shape.type === 'path' && shape.nodes?.some((n) => n.in || n.out)
      ? pathSegments(shape)
      : undefined;
  const edges = ends
    .map((end, i) => {
      const section = edge(points.slice(ends[i - 1] ?? 0, end + 1));
      const segment = segments?.[i];
      if (segment?.curved) {
        const [a, b, c, d] = segment.curve;
        if (distance(a, b)) section.startHandle = shapeWorldPoint(shape, b);
        const control = segment.weight ? b : c;
        if (distance(control, d))
          section.endHandle = shapeWorldPoint(shape, control);
      }
      return section;
    })
    .filter((e) => e.length > 0);
  // Translate to the first vertex before summing to limit cancellation far from the origin.
  const origin = points[0];
  let signed = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i];
    signed +=
      (a.x - origin.x) * (b.y - origin.y) - (a.y - origin.y) * (b.x - origin.x);
  }
  return { edges, signed: signed / 2, closed: contour.closed };
}

export function measureShape(shape: Shape): Measurement {
  const previous = cache.get(shape);
  if (previous) return previous;
  const compound = shape.type === 'text' || shape.type === 'fill-region';
  const loops = (compound ? textContourShapes(shape) : [shape]).map(outline);
  const edges = loops.flatMap((loop) => loop.edges);
  const closed = loops[0].closed;
  const corners: Measurement['corners'] = [];
  if (!compound && edges.length > 1) {
    for (let i = closed ? 0 : 1; i < edges.length; i++) {
      const before = edges[(i + edges.length - 1) % edges.length];
      const point = edges[i].points[0];
      const a = before.endHandle ?? before.points[before.points.length - 2];
      const b = edges[i].startHandle ?? edges[i].points[1];
      const turn =
        Math.atan2(
          (point.x - a.x) * (b.y - point.y) - (point.y - a.y) * (b.x - point.x),
          (point.x - a.x) * (b.x - point.x) + (point.y - a.y) * (b.y - point.y),
        ) * degrees;
      const angle =
        180 - (closed ? Math.sign(loops[0].signed) * turn : Math.abs(turn));
      if (Math.abs(angle - 180) > 0.0005)
        corners.push({ point, degrees: angle });
    }
  }
  const bounds = shapeBounds({ ...shape, rotation: 0 });
  let area = closed
    ? compound
      ? independentFillArea(shape)
      : Math.abs(loops[0].signed)
    : undefined;
  let radius: number | undefined, sweep: number | undefined;
  if (
    shape.type === 'circle' ||
    shape.type === 'ellipse' ||
    shape.type === 'arc'
  ) {
    const arc = shape.type === 'arc';
    sweep = arc ? Math.abs(shape.arcSweep!) : undefined;
    const radians = (sweep ?? 360) / degrees;
    if (closed)
      area = (shape.width * shape.height * (radians - Math.sin(radians))) / 8;
    if (!shape.shear && shape.width === shape.height) {
      radius = shape.width / 2;
      edges[0].length = radius * radians;
      if (arc && closed)
        for (const corner of corners) corner.degrees = sweep! / 2;
    }
  } else if (
    shape.type === 'path' &&
    closed &&
    !shape.nodes?.some((n) => n.weight)
  ) {
    area = independentFillArea(shape);
  }
  const result = {
    shape,
    edges,
    corners,
    area,
    radius,
    sweep,
    width: bounds.width,
    height: bounds.height,
    length: edges.reduce((sum, e) => sum + e.length, 0),
  };
  cache.set(shape, result);
  return result;
}

export interface HoverHit {
  measurement: Measurement;
  edge?: MeasuredEdge;
}

/** Prefer an edge over its interior, and the smallest containing outline for nested artwork. */
export function hoverHit(
  objects: readonly Shape[],
  point: Point,
  scale: number,
): HoverHit | undefined {
  let boundary: HoverHit | undefined, interior: Measurement | undefined;
  let nearest = Infinity;
  for (let i = objects.length - 1; i >= 0; i--) {
    const shape = objects[i];
    const tolerance = 5 / scale + (shape.stroke?.width ?? 0) / 2;
    if (shape.type === 'image' || !shapeMayBeNear(shape, point, tolerance))
      continue;
    let measurement: Measurement;
    try {
      measurement = measureShape(shape);
    } catch {
      continue;
    }
    for (const edge of measurement.edges) {
      const points = edge.points;
      for (let j = 1; j < points.length; j++) {
        const d = distanceToSegment(point, points[j - 1], points[j]);
        if (d <= tolerance && d < nearest) {
          nearest = d;
          boundary = { measurement, edge };
        }
      }
    }
    if (
      !boundary &&
      measurement.area !== undefined &&
      (!interior ||
        measurement.area < interior.area! ||
        (interior.shape.type === 'fill-region' &&
          shape.type !== 'fill-region' &&
          measurement.area === interior.area)) &&
      containsFillPoint(shape, point)
    )
      interior = measurement;
  }
  return boundary ?? (interior ? { measurement: interior } : undefined);
}

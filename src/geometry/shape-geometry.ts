// Defines exact shape outlines and canvas-aligned bounds independently of SVG.
import type {
  RectangleObject,
  ShapeType,
  DocumentPoint,
  PolylineBasis,
  PathNode,
  TextStrokePath,
  RasterImageData,
} from '../document/document';
import type { RectangleBounds } from '../document/rectangle';
import { conicArc, conicCommand } from './path-conic';
import type { StrokeStyle } from '../document/stroke-style';
import type { WorldPoint } from '../rendering/viewport';
import { rectangleCentre, rotatePoint } from './rectangle-transform';

/** A shape's primitive parameters, measured in millimetres. */
export type ShapeGeometry = RectangleBounds & {
  readonly type: ShapeType;
  readonly image?: RasterImageData;
  readonly stroke?: StrokeStyle;
  readonly count?: number;
  readonly vertices?: readonly DocumentPoint[];
  readonly basis?: PolylineBasis;
  readonly arcStart?: number;
  readonly arcSweep?: number;
  readonly nodes?: readonly PathNode[];
  readonly closed?: boolean;
  readonly contours?: readonly (readonly PathNode[])[];
  readonly strokePaths?: readonly TextStrokePath[];
};

/** Identifies primitives whose interior is bounded by their own outline. */
export function isClosedFillShape(shape: ShapeGeometry): boolean {
  return (
    shape.type !== 'image' &&
    shape.type !== 'line' &&
    shape.type !== 'polyline' &&
    shape.type !== 'freehand' &&
    ((shape.type !== 'path' && shape.type !== 'arc') || shape.closed === true)
  );
}

/** Represents each closed text contour in the shared exact affine frame. */
export function textContourShapes<T extends ShapeGeometry>(
  shape: T,
): (T & ShapeGeometry)[] {
  return (shape.contours ?? []).map((nodes) => ({
    ...shape,
    type: 'path' as const,
    nodes,
    closed: true,
  }));
}
/** Uses original single-line strokes for fabrication when the font provides them. */
export function textFabricationShapes<T extends ShapeGeometry>(
  shape: T,
): (T & ShapeGeometry)[] {
  return shape.strokePaths
    ? shape.strokePaths.map((path) => ({
        ...shape,
        type: 'path' as const,
        nodes: path.nodes,
        closed: path.closed,
      }))
    : textContourShapes(shape);
}
/** Cubic control points in normalized heart coordinates. */
type Cubic = [WorldPoint, WorldPoint, WorldPoint, WorldPoint];

/** Converts a local primitive point through its exact shear and rotation. */
export function shapeWorldPoint(
  shape: ShapeGeometry,
  point: WorldPoint,
): WorldPoint {
  const centre = rectangleCentre(shape);
  return rotatePoint(
    {
      x:
        (shape.mirrored ? 2 * centre.x - point.x : point.x) +
        (shape.shear ?? 0) * (point.y - centre.y),
      y: point.y,
    },
    centre,
    shape.rotation,
  );
}

/** Returns local vertices for an open path or a regular polygon/star. */
export function shapeVertices(shape: ShapeGeometry): WorldPoint[] {
  if (
    (shape.type === 'polyline' || shape.type === 'freehand') &&
    shape.vertices &&
    shape.basis
  ) {
    const { basis } = shape;
    // Original coordinates remain exact until the frame changes.
    if (
      shape.x === basis.x &&
      shape.y === basis.y &&
      shape.width === basis.width &&
      shape.height === basis.height
    )
      return shape.vertices.map((p) => ({ ...p }));
    return shape.vertices.map((p) => ({
      x: shape.x + (p.x - basis.x) * (shape.width / basis.width),
      y: shape.y + (p.y - basis.y) * (shape.height / basis.height),
    }));
  }
  const count = shape.count ?? (shape.type === 'star' ? 5 : 6);
  const total = shape.type === 'star' ? count * 2 : count;
  return Array.from({ length: total }, (_, index) => {
    const angle = (index * 2 * Math.PI) / total;
    const ratio = shape.type === 'star' && index % 2 ? 0.4 : 1;
    return {
      x: shape.x + shape.width * (0.5 + 0.5 * ratio * Math.cos(angle)),
      y: shape.y + shape.height * (0.5 + 0.5 * ratio * Math.sin(angle)),
    };
  });
}

/** Maps stored path anchors and controls through the current editable affine frame. */
export function pathLocalNodes(shape: ShapeGeometry): PathNode[] {
  if (!shape.nodes || !shape.basis) return [];
  const basis = shape.basis;
  const map = (p: WorldPoint): WorldPoint => ({
    x: shape.x + ((p.x - basis.x) * shape.width) / basis.width,
    y: shape.y + ((p.y - basis.y) * shape.height) / basis.height,
  });
  return shape.nodes.map((n) => ({
    ...map(n),
    ...(n.weight ? { weight: n.weight } : {}),
    ...(n.kind ? { kind: n.kind } : {}),
    ...(n.in ? { in: map(n.in) } : {}),
    ...(n.out ? { out: map(n.out) } : {}),
  }));
}

/** Produces each line or exact cubic segment in local document coordinates. */
export function pathSegments(
  shape: ShapeGeometry,
): Array<{ curve: Cubic; curved: boolean; weight?: number }> {
  const nodes = pathLocalNodes(shape);
  const count = shape.closed ? nodes.length : Math.max(0, nodes.length - 1);
  return Array.from({ length: count }, (_, i) => {
    const a = nodes[i],
      b = nodes[(i + 1) % nodes.length];
    return {
      curve: [a, a.out ?? a, b.in ?? b, b],
      weight: a.weight,
      curved: Boolean(a.out || b.in),
    };
  });
}

/** Builds the world-space arc primitive used by exporters and the fabrication preview. */
export function worldPathArc(
  shape: RectangleObject,
  curve: Cubic,
  weight: number,
): RectangleObject {
  const world = curve.map((p) => shapeWorldPoint(shape, p));
  return {
    ...shape,
    ...conicArc(world[0], world[1], world[3], weight),
    mirrored: false,
    closed: false,
  };
}

/** Returns the heart as six cubic Béziers, preserving their mathematical definition. */
export function heartCurves(shape: ShapeGeometry): Cubic[] {
  const nodes = [
    [0.5, 0.22, 0.1, -0.14, -0.1, -0.14],
    [0.25, 0, 0.15, 0, -0.16, 0],
    [0, 0.28, 0, -0.16, 0, 0.28],
    [0.5, 1, -0.12, -0.2, 0.12, -0.2],
    [1, 0.28, 0, 0.28, 0, -0.16],
    [0.75, 0, 0.16, 0, -0.15, 0],
  ];
  /** Maps a normalized point to its local millimetre coordinates. */
  const point = (x: number, y: number): WorldPoint => ({
    x: shape.x + x * shape.width,
    y: shape.y + y * shape.height,
  });
  return nodes.map((node, i) => {
    const next = nodes[(i + 1) % nodes.length];
    return [
      point(node[0], node[1]),
      point(node[0] + node[4], node[1] + node[5]),
      point(next[0] + next[2], next[1] + next[3]),
      point(next[0], next[1]),
    ];
  });
}

/** Builds SVG path commands from the primitive without altering its geometry. */
export function shapePath(shape: ShapeGeometry): string {
  if (shape.type === 'text' || shape.type === 'fill-region')
    return textContourShapes(shape).map(shapePath).join(' ');
  if (shape.type === 'path') {
    const nodes = pathLocalNodes(shape);
    if (!nodes.length) return '';
    return (
      `M ${nodes[0].x} ${nodes[0].y} ` +
      pathSegments(shape)
        .map(({ curve: [start, a, b, c], curved, weight }) =>
          weight
            ? conicCommand(conicArc(start, a, c, weight), c)
            : curved
              ? `C ${a.x} ${a.y} ${b.x} ${b.y} ${c.x} ${c.y}`
              : `L ${c.x} ${c.y}`,
        )
        .join(' ') +
      (shape.closed ? ' Z' : '')
    );
  }
  if (shape.type === 'arc') {
    const start = ((shape.arcStart ?? 0) * Math.PI) / 180;
    const sweep = ((shape.arcSweep ?? 0) * Math.PI) / 180;
    const cx = shape.x + shape.width / 2,
      cy = shape.y + shape.height / 2;
    const rx = shape.width / 2,
      ry = shape.height / 2;
    const x1 = cx + rx * Math.cos(start),
      y1 = cy + ry * Math.sin(start);
    const x2 = cx + rx * Math.cos(start + sweep),
      y2 = cy + ry * Math.sin(start + sweep);
    return `M ${x1} ${y1} A ${rx} ${ry} 0 ${Math.abs(sweep) > Math.PI ? 1 : 0} ${sweep > 0 ? 1 : 0} ${x2} ${y2}${shape.closed ? ' Z' : ''}`;
  }
  if (shape.type === 'heart') {
    const curves = heartCurves(shape);
    return (
      `M ${curves[0][0].x} ${curves[0][0].y} ` +
      curves
        .map(([, a, b, c]) => `C ${a.x} ${a.y} ${b.x} ${b.y} ${c.x} ${c.y}`)
        .join(' ') +
      ' Z'
    );
  }
  const points = shapeVertices(shape);
  if (shape.type === 'polyline' || shape.type === 'freehand')
    return points
      .map((p, index) => `${index ? 'L' : 'M'} ${p.x} ${p.y}`)
      .join(' ');
  return (
    points.map((p, index) => `${index ? 'L' : 'M'} ${p.x} ${p.y}`).join(' ') +
    ' Z'
  );
}

/** Evaluates a cubic Bézier at a parameter from zero to one. */
function cubicPoint(c: Cubic, t: number): WorldPoint {
  const u = 1 - t;
  return {
    x:
      u ** 3 * c[0].x +
      3 * u * u * t * c[1].x +
      3 * u * t * t * c[2].x +
      t ** 3 * c[3].x,
    y:
      u ** 3 * c[0].y +
      3 * u * u * t * c[1].y +
      3 * u * t * t * c[2].y +
      t ** 3 * c[3].y,
  };
}

/** Finds cubic extrema exactly by solving the derivative in each coordinate. */
function cubicExtrema(c: Cubic): WorldPoint[] {
  const values = [c[0], c[3]];
  for (const axis of ['x', 'y'] as const) {
    const [p0, p1, p2, p3] = c.map((p) => p[axis]);
    const a = -p0 + 3 * p1 - 3 * p2 + p3,
      b = 2 * (p0 - 2 * p1 + p2),
      d = p1 - p0;
    const roots: number[] = [];
    if (Math.abs(a) < 1e-14) {
      if (Math.abs(b) > 1e-14) roots.push(-d / b);
    } else {
      const disc = b * b - 4 * a * d;
      if (disc >= 0)
        roots.push(
          (-b + Math.sqrt(disc)) / (2 * a),
          (-b - Math.sqrt(disc)) / (2 * a),
        );
    }
    for (const t of roots) if (t > 0 && t < 1) values.push(cubicPoint(c, t));
  }
  return values;
}

/** Computes exact world-axis bounds for a transformed primitive. */
export function shapeBounds(shape: ShapeGeometry): RectangleBounds {
  let points: WorldPoint[];
  if (shape.type === 'arc') {
    const start = ((shape.arcStart ?? 0) * Math.PI) / 180;
    const sweep = ((shape.arcSweep ?? 0) * Math.PI) / 180;
    const angle = (shape.rotation * Math.PI) / 180,
      shear = shape.shear ?? 0;
    const rx = shape.width / 2,
      ry = shape.height / 2;
    // An affine-transformed ellipse is A*cos(t)+B*sin(t) per world axis.
    const ax = (shape.mirrored ? -rx : rx) * Math.cos(angle),
      bx = ry * (shear * Math.cos(angle) - Math.sin(angle));
    const ay = (shape.mirrored ? -rx : rx) * Math.sin(angle),
      by = ry * (shear * Math.sin(angle) + Math.cos(angle));
    const modulo = (a: number): number =>
      ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    const contains = (a: number): boolean =>
      sweep > 0
        ? modulo(a - start) <= sweep + 1e-12
        : modulo(start - a) <= -sweep + 1e-12;
    const angles = [start, start + sweep];
    for (const a of [Math.atan2(bx, ax), Math.atan2(by, ay)]) {
      if (contains(a)) angles.push(a);
      if (contains(a + Math.PI)) angles.push(a + Math.PI);
    }
    const centre = rectangleCentre(shape);
    points = angles.map((a) =>
      shapeWorldPoint(shape, {
        x: centre.x + rx * Math.cos(a),
        y: centre.y + ry * Math.sin(a),
      }),
    );
  } else if (shape.type === 'circle' || shape.type === 'ellipse') {
    const centre = shapeWorldPoint(shape, rectangleCentre(shape));
    const rx = shape.width / 2,
      ry = shape.height / 2;
    const a = (shape.rotation * Math.PI) / 180,
      shear = shape.shear ?? 0;
    const dx = Math.hypot(
      rx * Math.cos(a),
      ry * (shear * Math.cos(a) - Math.sin(a)),
    );
    const dy = Math.hypot(
      rx * Math.sin(a),
      ry * (shear * Math.sin(a) + Math.cos(a)),
    );
    return {
      x: centre.x - dx,
      y: centre.y - dy,
      width: 2 * dx,
      height: 2 * dy,
      rotation: 0,
    };
  } else if (shape.type === 'line')
    points = [
      { x: shape.x, y: shape.y },
      { x: shape.x + shape.width, y: shape.y },
    ].map((p) => shapeWorldPoint(shape, p));
  else if (
    shape.type === 'path' ||
    shape.type === 'text' ||
    shape.type === 'fill-region'
  )
    points = (
      shape.type === 'text' || shape.type === 'fill-region'
        ? textContourShapes(shape)
        : [shape]
    )
      .flatMap((part) => pathSegments(part))
      .flatMap(({ curve, weight }) => {
        const world = curve.map((p) => shapeWorldPoint(shape, p)) as Cubic;
        if (!weight) return cubicExtrema(world);
        const bounds = shapeBounds(
          conicArc(world[0], world[1], world[3], weight),
        );
        return [
          { x: bounds.x, y: bounds.y },
          { x: bounds.x + bounds.width, y: bounds.y + bounds.height },
        ];
      });
  else if (shape.type === 'heart')
    points = heartCurves(shape).flatMap((c) =>
      cubicExtrema(c.map((p) => shapeWorldPoint(shape, p)) as Cubic),
    );
  else if (shape.type === 'rectangle' || shape.type === 'image')
    points = [
      { x: shape.x, y: shape.y },
      { x: shape.x + shape.width, y: shape.y },
      { x: shape.x + shape.width, y: shape.y + shape.height },
      { x: shape.x, y: shape.y + shape.height },
    ].map((p) => shapeWorldPoint(shape, p));
  else points = shapeVertices(shape).map((p) => shapeWorldPoint(shape, p));
  let x = Infinity,
    y = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (const point of points) {
    x = Math.min(x, point.x);
    y = Math.min(y, point.y);
    right = Math.max(right, point.x);
    bottom = Math.max(bottom, point.y);
  }
  return { x, y, width: right - x, height: bottom - y, rotation: 0 };
}

/** Returns the canvas-aligned union of selected shape bounds. */
export function selectionBounds(
  shapes: readonly ShapeGeometry[],
): RectangleBounds {
  const bounds = shapes.map(shapeBounds);
  const x = Math.min(...bounds.map((b) => b.x)),
    y = Math.min(...bounds.map((b) => b.y));
  return {
    x,
    y,
    width: Math.max(...bounds.map((b) => b.x + b.width)) - x,
    height: Math.max(...bounds.map((b) => b.y + b.height)) - y,
    rotation: 0,
  };
}

/** Measures point-to-segment distance in document millimetres. */
function distance(point: WorldPoint, a: WorldPoint, b: WorldPoint): number {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    length = dx * dx + dy * dy;
  const t = length
    ? Math.max(
        0,
        Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length),
      )
    : 0;
  return Math.hypot(point.x - a.x - t * dx, point.y - a.y - t * dy);
}

/** Tests a curve via controlled subdivision in screen-equivalent tolerance. */
function curveHit(
  point: WorldPoint,
  evaluate: (t: number) => WorldPoint,
  tolerance: number,
  start: number,
  end: number,
  depth = 0,
): boolean {
  const a = evaluate(start),
    b = evaluate(end),
    middle = (start + end) / 2,
    m = evaluate(middle);
  if (depth >= 18 || distance(m, a, b) <= tolerance / 256)
    return distance(point, a, b) <= tolerance;
  return (
    curveHit(point, evaluate, tolerance, start, middle, depth + 1) ||
    curveHit(point, evaluate, tolerance, middle, end, depth + 1)
  );
}

const hitBounds = new WeakMap<RectangleObject, RectangleBounds>();

/** Rejects distant immutable objects using exact world bounds before testing their outlines. */
export function shapeMayBeNear(
  object: RectangleObject,
  point: WorldPoint,
  tolerance: number,
): boolean {
  let bounds = hitBounds.get(object);
  if (!bounds) {
    bounds = shapeBounds(object);
    hitBounds.set(object, bounds);
  }
  // A tiny relative guard prevents floating-point error from excluding boundary hits.
  const guard =
    Number.EPSILON *
    8 *
    Math.max(
      1,
      Math.abs(bounds.x),
      Math.abs(bounds.y),
      Math.abs(bounds.x + bounds.width),
      Math.abs(bounds.y + bounds.height),
    );
  const padding = Math.max(0, tolerance) + guard;
  return (
    point.x >= bounds.x - padding &&
    point.y >= bounds.y - padding &&
    point.x <= bounds.x + bounds.width + padding &&
    point.y <= bounds.y + bounds.height + padding
  );
}

/** Finds the topmost object whose outline lies within the given world tolerance. */
export function findShapeAtPoint(
  objects: readonly RectangleObject[],
  point: WorldPoint,
  tolerance: number,
): RectangleObject | undefined {
  for (let i = objects.length - 1; i >= 0; i--) {
    const s = objects[i];
    // Independent fills have no editable outline. Selection uses containsFillPoint.
    if (s.type === 'fill-region' || !shapeMayBeNear(s, point, tolerance))
      continue;
    let hit = false;
    if (s.type === 'image') {
      // Invert the stored rotation and shear for an exact interior test.
      const centre = rectangleCentre(s);
      const local = rotatePoint(point, centre, -s.rotation);
      const unshornX = local.x - (s.shear ?? 0) * (local.y - centre.y);
      const x = s.mirrored ? 2 * centre.x - unshornX : unshornX;
      hit =
        x >= s.x &&
        x <= s.x + s.width &&
        local.y >= s.y &&
        local.y <= s.y + s.height;
      if (!hit) {
        const corners = [
          { x: s.x, y: s.y },
          { x: s.x + s.width, y: s.y },
          { x: s.x + s.width, y: s.y + s.height },
          { x: s.x, y: s.y + s.height },
        ].map((p) => shapeWorldPoint(s, p));
        hit = corners.some(
          (p, j) => distance(point, p, corners[(j + 1) % 4]) <= tolerance,
        );
      }
    } else if (s.type === 'arc') {
      const start = ((s.arcStart ?? 0) * Math.PI) / 180;
      const sweep = ((s.arcSweep ?? 0) * Math.PI) / 180;
      const evaluate = (t: number): WorldPoint =>
        shapeWorldPoint(s, {
          x: s.x + s.width * (0.5 + 0.5 * Math.cos(start + sweep * t)),
          y: s.y + s.height * (0.5 + 0.5 * Math.sin(start + sweep * t)),
        });
      const segments = Math.max(1, Math.ceil(Math.abs(sweep) / (Math.PI / 2)));
      for (let j = 0; j < segments && !hit; j++)
        hit = curveHit(
          point,
          evaluate,
          tolerance,
          j / segments,
          (j + 1) / segments,
        );
      if (s.closed && !hit)
        hit = distance(point, evaluate(0), evaluate(1)) <= tolerance;
    } else if (s.type === 'line') {
      hit =
        distance(
          point,
          shapeWorldPoint(s, { x: s.x, y: s.y }),
          shapeWorldPoint(s, { x: s.x + s.width, y: s.y }),
        ) <= tolerance;
    } else if (s.type === 'circle' || s.type === 'ellipse') {
      const evaluate = (t: number): WorldPoint =>
        shapeWorldPoint(s, {
          x: s.x + s.width * (0.5 + 0.5 * Math.cos(t * 2 * Math.PI)),
          y: s.y + s.height * (0.5 + 0.5 * Math.sin(t * 2 * Math.PI)),
        });
      for (let j = 0; j < 4 && !hit; j++)
        hit = curveHit(point, evaluate, tolerance, j / 4, (j + 1) / 4);
    } else if (s.type === 'path' || s.type === 'text') {
      hit = (s.type === 'text' ? textContourShapes(s) : [s])
        .flatMap((part) => pathSegments(part))
        .some(({ curve, curved, weight }) => {
          const transformed = curve.map((p) => shapeWorldPoint(s, p)) as Cubic;
          if (weight)
            return Boolean(
              findShapeAtPoint(
                [
                  {
                    ...s,
                    ...conicArc(
                      transformed[0],
                      transformed[1],
                      transformed[3],
                      weight,
                    ),
                    mirrored: false,
                    closed: false,
                  },
                ],
                point,
                tolerance,
              ),
            );
          return curved
            ? curveHit(
                point,
                (t) => cubicPoint(transformed, t),
                tolerance,
                0,
                0.5,
              ) ||
                curveHit(
                  point,
                  (t) => cubicPoint(transformed, t),
                  tolerance,
                  0.5,
                  1,
                )
            : distance(point, transformed[0], transformed[3]) <= tolerance;
        });
    } else if (s.type === 'heart') {
      hit = heartCurves(s).some((c) => {
        const transformed = c.map((p) => shapeWorldPoint(s, p)) as Cubic;
        return (
          curveHit(
            point,
            (t) => cubicPoint(transformed, t),
            tolerance,
            0,
            0.5,
          ) ||
          curveHit(point, (t) => cubicPoint(transformed, t), tolerance, 0.5, 1)
        );
      });
    } else {
      const pts =
        s.type === 'rectangle'
          ? [
              { x: s.x, y: s.y },
              { x: s.x + s.width, y: s.y },
              { x: s.x + s.width, y: s.y + s.height },
              { x: s.x, y: s.y + s.height },
            ]
          : shapeVertices(s);
      const transformed = pts.map((p) => shapeWorldPoint(s, p));
      hit = transformed.some(
        (p, j) =>
          ((s.type !== 'polyline' && s.type !== 'freehand') ||
            j < transformed.length - 1) &&
          distance(point, p, transformed[(j + 1) % transformed.length]) <=
            tolerance,
      );
    }
    if (hit) return s;
  }
  return undefined;
}

/** Returns world-space vertices for shapes composed of straight segments. */
export function straightOutline(
  object: RectangleObject,
): { points: WorldPoint[]; closed: boolean } | undefined {
  const { x, y, width, height, type } = object;
  let points: WorldPoint[];
  let closed = false;
  if (type === 'line')
    points = [
      { x, y },
      { x: x + width, y },
    ];
  else if (type === 'rectangle') {
    points = [
      { x, y },
      { x: x + width, y },
      { x: x + width, y: y + height },
      { x, y: y + height },
    ];
    closed = true;
  } else if (type === 'polygon' || type === 'star') {
    points = shapeVertices(object);
    closed = true;
  } else if (type === 'path') {
    const nodes = pathLocalNodes(object);
    if (nodes.some((node) => node.in || node.out)) return;
    points = nodes;
    closed = !!object.closed;
  } else if (type === 'polyline' || type === 'freehand')
    points = shapeVertices(object);
  else return;
  return {
    points: points.map((point) => shapeWorldPoint(object, point)),
    closed,
  };
}

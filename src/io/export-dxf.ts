// Converts exact document primitives into millimetre DXF entities.
import type { RectangleObject } from '../document/document';
import {
  shapeVertices,
  heartCurves,
  pathSegments,
  shapeWorldPoint,
  textFabricationShapes,
} from '../geometry/shape-geometry';
import type { WorldPoint } from '../rendering/viewport';
import { standardDXF, type DXFEntity, type DXFTag } from './dxf-document';
import { patternFillSegments } from '../geometry/pattern-fill';
import type { ExportSnapshot } from './export-svg';

/** Converts the editor's down-positive Y axis to the DXF up-positive Y axis. */
function dxfPoint(shape: RectangleObject, point: WorldPoint): WorldPoint {
  const world = shapeWorldPoint(shape, point);
  return { x: world.x, y: -world.y };
}
/** Normalizes angular parameters without rounding document geometry. */
function positive(value: number, period: number): number {
  return ((value % period) + period) % period;
}
/** Makes a safe, unique ASCII DXF layer name while keeping the original document untouched. */
function layerNames(snapshot: ExportSnapshot): Map<string, string> {
  const result = new Map<string, string>(),
    used = new Set(['0']);
  for (const layer of snapshot.layers) {
    const base =
      layer.name
        .trim()
        .replace(/[^\x20-\x7e]|[<>/\\":;?*|=,`]/g, '_')
        .slice(0, 220) || 'Layer';
    let name = base,
      suffix = 2;
    while (used.has(name.toUpperCase())) name = `${base}_${suffix++}`;
    used.add(name.toUpperCase());
    result.set(layer.id, name);
  }
  return result;
}
/** Creates a DXF line or polyline while retaining the exact transformed vertices. */
function polyline(shape: RectangleObject, layer: string): DXFEntity {
  const isLine = shape.type === 'line';
  const local = isLine
    ? [
        { x: shape.x, y: shape.y },
        { x: shape.x + shape.width, y: shape.y },
      ]
    : shape.type === 'rectangle'
      ? [
          { x: shape.x, y: shape.y },
          { x: shape.x + shape.width, y: shape.y },
          { x: shape.x + shape.width, y: shape.y + shape.height },
          { x: shape.x, y: shape.y + shape.height },
        ]
      : shapeVertices(shape);
  const points = local.map((point) => dxfPoint(shape, point));
  if (isLine)
    return {
      kind: 'LINE',
      layer,
      tags: [
        [100, 'AcDbLine'],
        [10, points[0].x],
        [20, points[0].y],
        [30, 0],
        [11, points[1].x],
        [21, points[1].y],
        [31, 0],
      ],
    };
  const closed = shape.type !== 'polyline' && shape.type !== 'freehand';
  return {
    kind: 'LWPOLYLINE',
    layer,
    tags: [
      [100, 'AcDbPolyline'],
      [90, points.length],
      [70, closed ? 1 : 0],
      ...points.flatMap((p): DXFTag[] => [
        [10, p.x],
        [20, p.y],
      ]),
    ],
  };
}
/** Writes the six original heart Béziers as a single exact clamped cubic spline. */
function heart(shape: RectangleObject, layer: string): DXFEntity {
  const curves = heartCurves(shape),
    points = [curves[0][0], ...curves.flatMap((curve) => curve.slice(1))].map(
      (point) => dxfPoint(shape, point),
    );
  const knots = [
    0,
    0,
    0,
    0,
    ...[1, 2, 3, 4, 5].flatMap((n) => [n, n, n]),
    6,
    6,
    6,
    6,
  ];
  return {
    kind: 'SPLINE',
    layer,
    tags: [
      [100, 'AcDbSpline'],
      [70, 9],
      [71, 3],
      [72, knots.length],
      [73, points.length],
      [74, 0],
      ...knots.map((k): DXFTag => [40, k]),
      ...points.flatMap((p): DXFTag[] => [
        [10, p.x],
        [20, p.y],
        [30, 0],
      ]),
    ],
  };
}
/** Exports mixed straight and cubic segments as one exact clamped cubic spline. */
function editableSpline(shape: RectangleObject, layer: string): DXFEntity {
  const segments = pathSegments(shape);
  // Elevate rational quadratics in homogeneous coordinates so mixed paths stay one exact spline.
  const rational = segments.some((segment) => segment.weight);
  const weights = [
    1,
    ...segments.flatMap(({ weight = 1 }) => [
      (1 + 2 * weight) / 3,
      (1 + 2 * weight) / 3,
      1,
    ]),
  ];
  const points = [
    segments[0].curve[0],
    ...segments.flatMap(({ curve: [a, b, c, d], curved, weight }) =>
      weight
        ? [a, d]
            .map((p) => ({
              x: (p.x + 2 * weight * b.x) / (1 + 2 * weight),
              y: (p.y + 2 * weight * b.y) / (1 + 2 * weight),
            }))
            .concat(d)
        : curved
          ? [b, c, d]
          : [
              { x: a.x + (d.x - a.x) / 3, y: a.y + (d.y - a.y) / 3 },
              {
                x: a.x + (2 * (d.x - a.x)) / 3,
                y: a.y + (2 * (d.y - a.y)) / 3,
              },
              d,
            ],
    ),
  ].map((point) => dxfPoint(shape, point));
  const knots = [
    0,
    0,
    0,
    0,
    ...Array.from({ length: segments.length - 1 }, (_, i) => [
      i + 1,
      i + 1,
      i + 1,
    ]).flat(),
    segments.length,
    segments.length,
    segments.length,
    segments.length,
  ];
  return {
    kind: 'SPLINE',
    layer,
    tags: [
      [100, 'AcDbSpline'],
      [70, (shape.closed ? 9 : 8) | (rational ? 4 : 0)],
      [71, 3],
      [72, knots.length],
      [73, points.length],
      [74, 0],
      ...knots.map((k): DXFTag => [40, k]),
      ...(rational ? weights.map((w): DXFTag => [41, w]) : []),
      ...points.flatMap((p): DXFTag[] => [
        [10, p.x],
        [20, p.y],
        [30, 0],
      ]),
    ],
  };
}
/** Converts an affine ellipse to its exact DXF principal axes and arc parameters. */
function ellipse(shape: RectangleObject, layer: string): DXFEntity {
  const rx = shape.width / 2,
    ry = shape.height / 2,
    shear = shape.shear ?? 0;
  const angle = (shape.rotation * Math.PI) / 180,
    c = Math.cos(angle),
    s = Math.sin(angle);
  const direction = shape.mirrored ? -1 : 1;
  const ux = direction * rx * c,
    uy = -direction * rx * s;
  const vx = ry * (shear * c - s),
    vy = -ry * (shear * s + c);
  const xx = ux * ux + vx * vx,
    xy = ux * uy + vx * vy,
    yy = uy * uy + vy * vy;
  const orientation = Math.atan2(2 * xy, xx - yy) / 2;
  const ax = Math.cos(orientation),
    ay = Math.sin(orientation);
  const major = Math.sqrt((xx + yy + Math.hypot(xx - yy, 2 * xy)) / 2);
  const minor = Math.abs(ux * vy - uy * vx) / major;
  const ratio = minor / major;
  if (!Number.isFinite(ratio) || ratio < 0.000001 || ratio > 1 + 1e-12)
    throw new Error(
      `Cannot export “${shape.name}” accurately as a DXF ellipse; its aspect ratio is too extreme.`,
    );
  const centre = dxfPoint(shape, { x: shape.x + rx, y: shape.y + ry });
  let start = 0,
    end = 2 * Math.PI;
  if (shape.type === 'arc') {
    // SVG-to-DXF reflection reverses parameter direction; DXF arcs are counter-clockwise.
    const offset = Math.atan2(
      (ux * -ay + uy * ax) / minor,
      (ux * ax + uy * ay) / major,
    );
    const t = ((shape.arcStart ?? 0) * Math.PI) / 180,
      sweep = ((shape.arcSweep ?? 0) * Math.PI) / 180;
    const direction = Math.sign(ux * vy - uy * vx);
    const first = positive(offset + direction * t, 2 * Math.PI),
      last = positive(offset + direction * (t + sweep), 2 * Math.PI);
    start = direction * sweep > 0 ? first : last;
    end = direction * sweep > 0 ? last : first;
    if (end <= start) end += 2 * Math.PI;
  }
  return {
    kind: 'ELLIPSE',
    layer,
    tags: [
      [100, 'AcDbEllipse'],
      [10, centre.x],
      [20, centre.y],
      [30, 0],
      [11, major * ax],
      [21, major * ay],
      [31, 0],
      [40, Math.min(1, ratio)],
      [41, start],
      [42, end],
    ],
  };
}
/** Keeps circles and circular arcs as native, exact DXF entities. */
function conic(shape: RectangleObject, layer: string): DXFEntity {
  if (shape.width !== shape.height || (shape.shear ?? 0) !== 0)
    return ellipse(shape, layer);
  const centre = dxfPoint(shape, {
    x: shape.x + shape.width / 2,
    y: shape.y + shape.height / 2,
  });
  const tags: DXFTag[] = [
    [100, 'AcDbCircle'],
    [10, centre.x],
    [20, centre.y],
    [30, 0],
    [40, shape.width / 2],
  ];
  if (shape.type !== 'arc') return { kind: 'CIRCLE', layer, tags };
  const angle =
      shape.rotation +
      (shape.mirrored ? 180 - (shape.arcStart ?? 0) : (shape.arcStart ?? 0)),
    sweep = (shape.mirrored ? -1 : 1) * (shape.arcSweep ?? 0);
  const first = positive(-angle, 360),
    last = positive(-angle - sweep, 360);
  return {
    kind: 'ARC',
    layer,
    tags: [
      ...tags,
      [100, 'AcDbArc'],
      [50, sweep > 0 ? last : first],
      [51, sweep > 0 ? first : last],
    ],
  };
}
/** Exports the exact closing chord of an arc as a separate DXF line. */
function arcClosingLine(shape: RectangleObject, layer: string): DXFEntity {
  const start = ((shape.arcStart ?? 0) * Math.PI) / 180;
  const end = start + ((shape.arcSweep ?? 0) * Math.PI) / 180;
  const point = (angle: number): WorldPoint =>
    dxfPoint(shape, {
      x: shape.x + shape.width * (0.5 + 0.5 * Math.cos(angle)),
      y: shape.y + shape.height * (0.5 + 0.5 * Math.sin(angle)),
    });
  const a = point(start),
    b = point(end);
  return {
    kind: 'LINE',
    layer,
    tags: [
      [100, 'AcDbLine'],
      [10, a.x],
      [20, a.y],
      [30, 0],
      [11, b.x],
      [21, b.y],
      [31, 0],
    ],
  };
}
/** Exports the original fabrication outline independently of optional hatch lines. */
function outlineEntities(shape: RectangleObject, layer: string): DXFEntity[] {
  if (shape.type === 'fill-region' && shape.fill?.pattern) return [];
  if (
    shape.type === 'arc' ||
    shape.type === 'circle' ||
    shape.type === 'ellipse'
  )
    return shape.type === 'arc' && shape.closed
      ? [conic(shape, layer), arcClosingLine(shape, layer)]
      : [conic(shape, layer)];
  if (shape.type === 'heart') return [heart(shape, layer)];
  if (shape.type === 'text')
    return textFabricationShapes(shape).map((part) =>
      editableSpline(part, layer),
    );
  if (shape.type === 'path') return [editableSpline(shape, layer)];
  return [polyline(shape, layer)];
}

/** Produces a standards-based DXF with visible layers and exact millimetre geometry. */
export function exportDxf(snapshot: ExportSnapshot): string {
  if (snapshot.objects.some((object) => object.type === 'image'))
    throw new Error(
      'Raster images are not supported in this format. Hide their layer or export SVG or PNG instead.',
    );
  if (
    snapshot.objects.some(
      (object) =>
        object.fill?.gradient ||
        object.fillRegions?.some((fill) => fill.gradient),
    )
  )
    throw new Error(
      'Gradient fills are visual artwork and are not supported in DXF. Export SVG, PDF or PNG, or hide the gradient fill layer for DXF.',
    );
  const names = layerNames(snapshot),
    layers = new Map<string, number>([['0', 7]]);
  for (const name of names.values()) layers.set(name, 7);
  const visible = new Map(
    snapshot.objects.map((object) => [object.id, object]),
  );
  const entities = snapshot.objects.flatMap((shape): DXFEntity[] => {
    const layer = names.get(shape.layerId);
    if (!layer) throw new Error('An export layer is missing.');
    const patternEntities: DXFEntity[] = [
      shape.fill,
      ...(shape.fillRegions ?? []),
    ].flatMap((fill) => {
      if (!fill?.pattern) return [];
      return patternFillSegments(shape, fill, visible).map(
        ([a, b]): DXFEntity => {
          const p = dxfPoint(shape, a),
            q = dxfPoint(shape, b);
          return {
            kind: 'LINE',
            layer,
            tags: [
              [100, 'AcDbLine'],
              [10, p.x],
              [20, p.y],
              [30, 0],
              [11, q.x],
              [21, q.y],
              [31, 0],
            ],
          };
        },
      );
    });
    return [...patternEntities, ...outlineEntities(shape, layer)];
  });
  const b = snapshot.bounds;
  return standardDXF(entities, layers, {
    minX: b.x,
    minY: -(b.y + b.height),
    maxX: b.x + b.width,
    maxY: -b.y,
  });
}

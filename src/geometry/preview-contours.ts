// Converts document primitives into bounded-tolerance 3D preview contours in millimetres.
import {
  layerType,
  type DesignDocument,
  type LayerType,
  type RectangleObject,
} from '../document/document';
import {
  heartCurves,
  isClosedFillShape,
  pathSegments,
  worldPathArc,
  shapeVertices,
  shapeWorldPoint,
  textContourShapes,
  textFabricationShapes,
} from './shape-geometry';
import type { WorldPoint } from '../rendering/viewport';
import { patternFillSegments, worldHatchSegment } from './pattern-fill';
import { PREVIEW_3D } from '../rendering/preview-3d/config';

/** One world-space fabrication contour; closed paths do not repeat their first point. */
export interface PreviewContour {
  readonly id: string;
  readonly name: string;
  readonly operation: Exclude<LayerType, 'artwork'>;
  readonly closed: boolean;
  /** Contours sharing a filled engraving use even-odd nesting within one object. */
  readonly filledEngravingGroup?: string;
  /** A referenced boundary removes its interior from a filled engraving. */
  readonly filledEngravingCutout?: {
    readonly regionId: string;
    readonly boundaryId: string;
  };
  /** A referenced boundary intersects the filled engraving. */
  readonly filledEngravingIntersection?: {
    readonly regionId: string;
    readonly boundaryId: string;
  };
  readonly points: readonly WorldPoint[];
}

/** Evaluates a point on an exact affine ellipse in document millimetres. */
function ellipsePoint(shape: RectangleObject, angle: number): WorldPoint {
  return shapeWorldPoint(shape, {
    x: shape.x + shape.width * (0.5 + 0.5 * Math.cos(angle)),
    y: shape.y + shape.height * (0.5 + 0.5 * Math.sin(angle)),
  });
}

/** Bounds the affine ellipse's second derivative to control chord error. */
function flattenEllipse(
  shape: RectangleObject,
  start: number,
  sweep: number,
  closed: boolean,
  tolerance: number,
): WorldPoint[] {
  const centre = shapeWorldPoint(shape, {
    x: shape.x + shape.width / 2,
    y: shape.y + shape.height / 2,
  });
  const a = ellipsePoint(shape, 0),
    b = ellipsePoint(shape, Math.PI / 2);
  const bound =
    Math.hypot(a.x - centre.x, a.y - centre.y) +
    Math.hypot(b.x - centre.x, b.y - centre.y);
  // The interpolation error of a twice-differentiable curve is at most M*h²/8.
  const segments = Math.max(
    1,
    Math.ceil(Math.abs(sweep) * Math.sqrt(bound / (8 * tolerance))),
  );
  if (!Number.isFinite(segments) || segments > PREVIEW_3D.maxCurveSegments)
    throw new Error(
      `“${shape.name}” is too large or detailed to preview at the required curve accuracy.`,
    );
  return Array.from({ length: segments + (closed ? 0 : 1) }, (_, i) =>
    ellipsePoint(shape, start + (sweep * i) / segments),
  );
}

/** Measures a point's distance to a line segment for conservative Bézier flattening. */
export function distanceToSegment(
  point: WorldPoint,
  a: WorldPoint,
  b: WorldPoint,
): number {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const square = dx * dx + dy * dy;
  const t = square
    ? Math.max(
        0,
        Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / square),
      )
    : 0;
  return Math.hypot(point.x - a.x - t * dx, point.y - a.y - t * dy);
}

/** Subdivides a cubic until its transformed control hull fits the tolerance. */
function flattenCubic(
  curve: readonly [WorldPoint, WorldPoint, WorldPoint, WorldPoint],
  result: WorldPoint[],
  depth = 0,
  tolerance: number = PREVIEW_3D.curveTolerance,
): void {
  const [a, b, c, d] = curve;
  if (
    Math.max(distanceToSegment(b, a, d), distanceToSegment(c, a, d)) <=
    tolerance
  ) {
    result.push(d);
    return;
  }
  if (depth >= 20 || result.length >= PREVIEW_3D.maxCurveSegments)
    throw new Error(
      'A Bézier curve is too detailed to preview at the required accuracy.',
    );
  const mid = (p: WorldPoint, q: WorldPoint): WorldPoint => ({
    x: (p.x + q.x) / 2,
    y: (p.y + q.y) / 2,
  });
  const ab = mid(a, b),
    bc = mid(b, c),
    cd = mid(c, d),
    abc = mid(ab, bc),
    bcd = mid(bc, cd),
    centre = mid(abc, bcd);
  flattenCubic([a, ab, abc, centre], result, depth + 1, tolerance);
  flattenCubic([centre, bcd, cd, d], result, depth + 1, tolerance);
}

/** Flattens only the temporary preview, retaining the source primitive and transforms. */
export function previewContour(
  shape: RectangleObject,
  operation: Exclude<LayerType, 'artwork'>,
  tolerance: number = PREVIEW_3D.curveTolerance,
  onPathSegmentEnd?: (index: number) => void,
): PreviewContour {
  if (shape.type === 'text' || shape.type === 'fill-region')
    throw new Error(
      'Text contains multiple contours and must be previewed as a set.',
    );
  let points: WorldPoint[];
  let closed = true;
  if (shape.type === 'circle' || shape.type === 'ellipse')
    points = flattenEllipse(shape, 0, Math.PI * 2, true, tolerance);
  else if (shape.type === 'arc') {
    closed = !!shape.closed;
    points = flattenEllipse(
      shape,
      (shape.arcStart! * Math.PI) / 180,
      (shape.arcSweep! * Math.PI) / 180,
      false,
      tolerance,
    );
  } else if (shape.type === 'path') {
    closed = !!shape.closed;
    const segments = pathSegments(shape);
    points = [shapeWorldPoint(shape, segments[0].curve[0])];
    for (const { curve, curved, weight } of segments) {
      if (weight) {
        const arc = worldPathArc(shape, curve, weight);
        const vertices = flattenEllipse(
          arc,
          (arc.arcStart! * Math.PI) / 180,
          (arc.arcSweep! * Math.PI) / 180,
          false,
          tolerance,
        );
        for (const p of vertices.slice(1)) points.push(p);
      } else if (curved)
        flattenCubic(
          curve.map((p) => shapeWorldPoint(shape, p)) as typeof curve,
          points,
          0,
          tolerance,
        );
      else points.push(shapeWorldPoint(shape, curve[3]));
      onPathSegmentEnd?.(points.length - 1);
    }
    if (closed) points.pop();
  } else if (shape.type === 'heart') {
    const curves = heartCurves(shape).map(
      (curve) =>
        curve.map((point) => shapeWorldPoint(shape, point)) as [
          WorldPoint,
          WorldPoint,
          WorldPoint,
          WorldPoint,
        ],
    );
    points = [curves[0][0]];
    curves.forEach((curve) => flattenCubic(curve, points, 0, tolerance));
    points.pop();
  } else {
    let local: WorldPoint[];
    if (shape.type === 'rectangle') {
      const { x, y, width, height } = shape;
      local = [
        { x, y },
        { x: x + width, y },
        { x: x + width, y: y + height },
        { x, y: y + height },
      ];
    } else if (shape.type === 'line') {
      closed = false;
      local = [
        { x: shape.x, y: shape.y },
        { x: shape.x + shape.width, y: shape.y },
      ];
    } else {
      closed = shape.type !== 'polyline' && shape.type !== 'freehand';
      local = shapeVertices(shape);
    }
    points = local.map((point) => shapeWorldPoint(shape, point));
  }
  if (
    points.length < (closed ? 3 : 2) ||
    !points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
  )
    throw new Error(
      `“${shape.name}” has invalid geometry and cannot be previewed.`,
    );
  return {
    id: shape.id,
    name: shape.name,
    operation,
    closed,
    points,
    ...(operation === 'engrave' && closed && shape.fill
      ? { filledEngravingGroup: shape.id }
      : {}),
  };
}

/** Collects only visible fabrication geometry without reading or mutating SVG. */
export function previewContours(document: DesignDocument): PreviewContour[] {
  const layers = new Map(
    document.layers
      .filter((layer) => layer.visible !== false)
      .map((layer) => [layer.id, layer]),
  );
  const contours: PreviewContour[] = [];
  const visibleObjects = new Map(
    document.objects
      .filter((shape) => layers.has(shape.layerId))
      .map((shape) => [shape.id, shape]),
  );
  let vertices = 0;
  for (const source of document.objects) {
    const regions = [
      source,
      ...(source.fillRegions ?? []).map((fill, index) => ({
        ...source,
        id: `${source.id}:region:${index}`,
        fill,
      })),
    ];
    for (const [regionIndex, shape] of regions.entries()) {
      const layer = layers.get(shape.layerId);
      if (!layer) continue;
      const operation = layerType(layer);
      if (
        operation === 'artwork' ||
        (shape.type === 'fill-region' && operation !== 'engrave') ||
        (regionIndex > 0 && operation !== 'engrave')
      )
        continue;
      if (shape.type === 'image')
        throw new Error(
          'Raster images cannot be used as laser paths in the 3D preview. Convert the image to vectors first.',
        );
      if (operation === 'engrave' && shape.fill?.gradient)
        throw new Error(
          'Gradient fills do not define engraving depth. Move the gradient to an Artwork layer before previewing fabrication.',
        );
      if (operation === 'engrave' && shape.fill?.pattern) {
        const segments = patternFillSegments(shape, shape.fill, visibleObjects);
        vertices += segments.length * 2;
        if (vertices > PREVIEW_3D.maxVertices)
          throw new Error('The document is too detailed for the 3D preview.');
        contours.push(
          ...segments.map((segment, index): PreviewContour => ({
            id: `${shape.id}:hatch:${index}`,
            name: shape.name,
            operation,
            closed: false,
            points: worldHatchSegment(shape, segment),
          })),
        );
        if (
          regionIndex === 0 &&
          shape.type !== 'fill-region' &&
          shape.type !== 'text'
        ) {
          const outline = previewContour({ ...shape, fill: null }, operation);
          vertices += outline.points.length;
          if (vertices > PREVIEW_3D.maxVertices)
            throw new Error('The document is too detailed for the 3D preview.');
          contours.push(outline);
        }
        continue;
      }
      const missingInclusion =
        shape.fill?.inclusions?.some((id) => {
          const boundary = visibleObjects.get(id);
          return !boundary || !isClosedFillShape(boundary);
        }) ?? false;
      const shapes =
        shape.type === 'fill-region'
          ? textContourShapes(shape)
          : shape.type === 'text'
            ? operation === 'engrave' && shape.fill
              ? textContourShapes(shape)
              : textFabricationShapes(shape)
            : [shape];
      for (const [index, part] of shapes.entries()) {
        const contour = previewContour(
          missingInclusion ? { ...part, fill: null } : part,
          operation,
        );
        vertices += contour.points.length;
        if (vertices > PREVIEW_3D.maxVertices)
          throw new Error('The document is too detailed for the 3D preview.');
        contours.push(
          shape.type === 'text' || shape.type === 'fill-region'
            ? { ...contour, id: `${shape.id}:${index}` }
            : contour,
        );
        if (
          operation === 'engrave' &&
          regionIndex === 0 &&
          shape.type !== 'text' &&
          !missingInclusion &&
          (shape.fill?.inclusions?.length || shape.fill?.exclusions?.length)
        )
          contours.push({
            ...contour,
            id: `${contour.id}:outline`,
            filledEngravingGroup: undefined,
          });
      }
      if (
        operation === 'engrave' &&
        !missingInclusion &&
        shape.fill?.inclusions
      ) {
        for (const id of shape.fill.inclusions) {
          const boundary = visibleObjects.get(id);
          if (!boundary || !isClosedFillShape(boundary)) continue;
          const parts =
            boundary.type === 'text' ? textContourShapes(boundary) : [boundary];
          for (const [index, part] of parts.entries()) {
            const contour = previewContour(part, 'engrave');
            vertices += contour.points.length;
            if (vertices > PREVIEW_3D.maxVertices)
              throw new Error(
                'The document is too detailed for the 3D preview.',
              );
            contours.push({
              ...contour,
              id: `${shape.id}:intersection:${id}:${index}`,
              filledEngravingGroup: undefined,
              filledEngravingIntersection: {
                regionId: shape.id,
                boundaryId: id,
              },
            });
          }
        }
      }
      if (
        operation === 'engrave' &&
        !missingInclusion &&
        shape.fill?.exclusions
      ) {
        for (const id of shape.fill.exclusions) {
          const boundary = visibleObjects.get(id);
          if (!boundary || !isClosedFillShape(boundary)) continue;
          const parts =
            boundary.type === 'text' ? textContourShapes(boundary) : [boundary];
          for (const [index, part] of parts.entries()) {
            const contour = previewContour(part, 'engrave');
            vertices += contour.points.length;
            if (vertices > PREVIEW_3D.maxVertices)
              throw new Error(
                'The document is too detailed for the 3D preview.',
              );
            contours.push({
              ...contour,
              id: `${shape.id}:cutout:${id}:${index}`,
              filledEngravingGroup: undefined,
              filledEngravingCutout: { regionId: shape.id, boundaryId: id },
            });
          }
        }
      }
    }
  }
  return contours;
}

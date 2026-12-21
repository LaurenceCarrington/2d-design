// Derives independent, bounded-precision fill geometry from editable outlines.
import { disposePaperScope } from './paper-scope';
import paper from 'paper';
import type {
  DocumentPoint,
  PathNode,
  RectangleObject,
} from '../document/document';
import type { RectangleBounds } from '../document/rectangle';
import { previewContour } from './preview-contours';
import { textContourShapes } from './shape-geometry';

/** Maximum deviation in millimetres when deriving a fill from curved outlines. */
const FILL_CURVE_TOLERANCE = 0.001;

/** An independently movable filled area expressed as closed contours in millimetres. */
export interface FillRegionGeometry {
  readonly bounds: RectangleBounds;
  readonly contours: readonly (readonly PathNode[])[];
}

/** Resolves the connected area under a point without changing any source outline. */
export function buildFillRegion(
  target: RectangleObject,
  inclusions: readonly RectangleObject[],
  exclusions: readonly RectangleObject[],
  point?: DocumentPoint,
): FillRegionGeometry | undefined {
  const scope = new paper.PaperScope();
  /** Flattens curves with an explicit millimetre error bound for boolean operations. */
  function polygon(shape: RectangleObject): paper.CompoundPath {
    const paths =
      shape.type === 'text' || shape.type === 'fill-region'
        ? textContourShapes(shape)
        : [shape];
    const result = new scope.CompoundPath({ insert: false });
    result.fillRule = 'evenodd';
    for (const part of paths) {
      // Keep the flattening error small relative to tiny details as well as in absolute mm.
      const tolerance = Math.min(
        FILL_CURVE_TOLERANCE,
        Math.min(part.width, part.height) / 1000,
      );
      const contour = previewContour(part, 'engrave', tolerance);
      result.addChild(
        new scope.Path({
          segments: contour.points.map((p) => new scope.Point(p.x, p.y)),
          closed: true,
          insert: false,
        }),
      );
    }
    return result;
  }
  try {
    scope.setup(new scope.Size(1, 1));
    let result: paper.PathItem = polygon(target);
    for (const boundary of inclusions) {
      const clip = polygon(boundary);
      const next = result.intersect(clip, { insert: false });
      result.remove();
      clip.remove();
      result = next;
    }
    for (const boundary of exclusions) {
      const clip = polygon(boundary);
      const next = result.subtract(clip, { insert: false });
      result.remove();
      clip.remove();
      result = next;
    }
    const paths =
      result instanceof scope.CompoundPath
        ? (result.children as paper.Path[])
        : [result as paper.Path];
    let probe = point ? new scope.Point(point.x, point.y) : undefined;
    if (!probe) {
      // Legacy fills do not record a click point. Probe both sides of each contour
      // until a point inside the rendered region is found.
      for (const path of paths) {
        if (path.interiorPoint && result.contains(path.interiorPoint)) {
          probe = path.interiorPoint;
          break;
        }
        for (const segment of path.segments) {
          const length = path.getOffsetOf(segment.point);
          const normal = path.getNormalAt(length);
          if (!normal) continue;
          const step = Math.max(
            Math.min(path.bounds.width, path.bounds.height) * 1e-5,
            1e-8,
          );
          for (const sign of [-1, 1]) {
            const candidate = segment.point.add(normal.multiply(step * sign));
            if (result.contains(candidate)) {
              probe = candidate;
              break;
            }
          }
          if (probe) break;
        }
        if (probe) break;
      }
    }
    if (!probe || !result.contains(probe)) return;
    const containing = paths
      .filter((path) => path.contains(probe))
      .sort((a, b) => Math.abs(a.area) - Math.abs(b.area));
    const outer = containing[0];
    if (!outer) return;
    // Add only immediate holes: separate islands are independent fillable areas.
    const holes = paths.filter((path) => {
      if (path === outer || Math.abs(path.area) >= Math.abs(outer.area))
        return false;
      const sample = path.interiorPoint;
      if (!sample || !outer.contains(sample)) return false;
      return !paths.some(
        (other) =>
          other !== path &&
          other !== outer &&
          Math.abs(other.area) > Math.abs(path.area) &&
          Math.abs(other.area) < Math.abs(outer.area) &&
          other.contains(sample),
      );
    });
    // Converting an old saved fill must never silently drop a disconnected island.
    if (!point) {
      const totalArea = Math.abs(
        (result as paper.Path | paper.CompoundPath).area,
      );
      const selectedArea =
        Math.abs(outer.area) -
        holes.reduce((sum, hole) => sum + Math.abs(hole.area), 0);
      if (Math.abs(selectedArea - totalArea) > Math.max(1e-8, totalArea * 1e-8))
        return;
    }
    const contours = [outer, ...holes].map((path) =>
      path.segments.map((segment) => {
        const p = segment.point;
        return {
          x: p.x,
          y: p.y,
          ...(segment.handleIn.isZero()
            ? {}
            : {
                in: {
                  x: p.x + segment.handleIn.x,
                  y: p.y + segment.handleIn.y,
                },
              }),
          ...(segment.handleOut.isZero()
            ? {}
            : {
                out: {
                  x: p.x + segment.handleOut.x,
                  y: p.y + segment.handleOut.y,
                },
              }),
        };
      }),
    );
    const bounds = outer.bounds;
    if (
      bounds.width <= 0 ||
      bounds.height <= 0 ||
      contours.some((contour) => contour.length < 3)
    )
      return;
    return {
      bounds: {
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height,
        rotation: 0,
      },
      contours,
    };
  } finally {
    disposePaperScope(scope);
  }
}

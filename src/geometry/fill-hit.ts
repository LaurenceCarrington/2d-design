// Finds closed shape interiors in document millimetres without relying on the DOM.
import paper from 'paper';
import type {
  RectangleObject,
  DocumentPoint,
  ShapeFill,
} from '../document/document';
import { rectangleCentre, rotatePoint } from './rectangle-transform';
import {
  isClosedFillShape,
  shapeBounds,
  shapeMayBeNear,
  shapePath,
} from './shape-geometry';

// Paper evaluates cubic interiors independently of the renderer; the source paths remain exact.
let scope: paper.PaperScope | undefined;
const paths = new WeakMap<RectangleObject, paper.CompoundPath>();

/** Tests an editable shape's closed interior, retaining exact ellipse and arc definitions. */
export function containsFillPoint(
  shape: RectangleObject,
  point: DocumentPoint,
): boolean {
  if (!isClosedFillShape(shape)) return false;
  if (!shapeMayBeNear(shape, point, 0)) return false;
  const center = rectangleCentre(shape);
  const rotated = rotatePoint(point, center, -shape.rotation);
  const unshornX = rotated.x - (shape.shear ?? 0) * (rotated.y - center.y);
  const local = {
    x: shape.mirrored ? 2 * center.x - unshornX : unshornX,
    y: rotated.y,
  };
  if (shape.type === 'rectangle')
    return (
      local.x >= shape.x &&
      local.x <= shape.x + shape.width &&
      local.y >= shape.y &&
      local.y <= shape.y + shape.height
    );
  if (
    shape.type === 'ellipse' ||
    shape.type === 'circle' ||
    shape.type === 'arc'
  ) {
    const x = (local.x - center.x) / (shape.width / 2),
      y = (local.y - center.y) / (shape.height / 2);
    if (x * x + y * y > 1) return false;
    if (shape.type !== 'arc') return true;
    const start = ((shape.arcStart ?? 0) * Math.PI) / 180,
      sweep = ((shape.arcSweep ?? 0) * Math.PI) / 180;
    const a = { x: Math.cos(start), y: Math.sin(start) },
      b = { x: Math.cos(start + sweep), y: Math.sin(start + sweep) },
      mid = { x: Math.cos(start + sweep / 2), y: Math.sin(start + sweep / 2) };
    const side = (p: DocumentPoint) =>
      (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
    return side({ x, y }) * side(mid) >= 0;
  }
  const path = fillPath(shape);
  return path.contains(new scope!.Point(local.x, local.y));
}

/** Reuses the exact local path for interior tests and filled-area comparisons. */
function fillPath(shape: RectangleObject): paper.CompoundPath {
  if (!scope) {
    scope = new paper.PaperScope();
    scope.setup(new scope.Size(1, 1));
  }
  scope.activate();
  let path = paths.get(shape);
  if (!path) {
    path = new scope.CompoundPath({
      pathData: shapePath(shape),
      insert: false,
    });
    path.fillRule = 'evenodd';
    paths.set(shape, path);
  }
  return path;
}

/** Returns an independent region's filled area in square millimetres. */
export function independentFillArea(shape: RectangleObject): number {
  return Math.abs(fillPath(shape).area);
}

/** Returns the topmost closed shape containing the point. */
export function findFillTarget(
  objects: readonly RectangleObject[],
  point: DocumentPoint,
): RectangleObject | undefined {
  for (let i = objects.length - 1; i >= 0; i--)
    if (containsFillPoint(objects[i], point)) return objects[i];
}

/** Finds the smallest enclosed editable shape under a point, independent of stacking order. */
export function findEnclosedFillTarget(
  objects: readonly RectangleObject[],
  point: DocumentPoint,
): RectangleObject | undefined {
  let target: RectangleObject | undefined;
  let smallestArea = Infinity;
  for (let i = objects.length - 1; i >= 0; i--) {
    const object = objects[i];
    if (object.type === 'fill-region' || !containsFillPoint(object, point))
      continue;
    const bounds = shapeBounds(object);
    const area = bounds.width * bounds.height;
    if (area < smallestArea) {
      target = object;
      smallestArea = area;
    }
  }
  return target;
}

/** Finds closed outlines whose interiors constrain the area under the pointer. */
export function fillBoundaries(
  target: RectangleObject,
  objects: readonly RectangleObject[],
  point: DocumentPoint,
): { inclusions: string[]; exclusions: string[] } {
  const outer = shapeBounds(target);
  const inclusions: string[] = [],
    exclusions: string[] = [];
  for (const candidate of objects) {
    if (
      candidate.id === target.id ||
      candidate.type === 'fill-region' ||
      !isClosedFillShape(candidate)
    )
      continue;
    const bounds = shapeBounds(candidate);
    if (
      bounds.x > outer.x + outer.width ||
      bounds.x + bounds.width < outer.x ||
      bounds.y > outer.y + outer.height ||
      bounds.y + bounds.height < outer.y
    )
      continue;
    (containsFillPoint(candidate, point) ? inclusions : exclusions).push(
      candidate.id,
    );
  }
  return { inclusions, exclusions };
}

/** Returns outlines whose interiors must be excluded from the selected area. */
export function enclosedFillBoundaries(
  target: RectangleObject,
  objects: readonly RectangleObject[],
  point: DocumentPoint,
): string[] {
  return fillBoundaries(target, objects, point).exclusions;
}

/** Tests a filled region while respecting the current positions of its boundary outlines. */
export function containsVisibleFill(
  shape: RectangleObject,
  point: DocumentPoint,
  visible: readonly RectangleObject[],
): boolean {
  if (!containsFillPoint(shape, point)) return false;
  const included = new Set(shape.fill?.inclusions ?? []);
  if (
    [...included].some((id) => {
      const boundary = visible.find((other) => other.id === id);
      return !boundary || !containsFillPoint(boundary, point);
    })
  )
    return false;
  const excluded = new Set(shape.fill?.exclusions ?? []);
  return !visible.some(
    (other) => excluded.has(other.id) && containsFillPoint(other, point),
  );
}

/** Returns an outline's explicitly painted regions in drawing order. */
export function shapeFills(shape: RectangleObject): ShapeFill[] {
  return [...(shape.fill ? [shape.fill] : []), ...(shape.fillRegions ?? [])];
}

/** Compares regions by their included and excluded outlines, independently of the anchor. */
export function sameFillRegion(
  a: RectangleObject,
  af: ShapeFill,
  b: RectangleObject,
  bf: ShapeFill,
): boolean {
  const key = (ids: readonly string[]) => [...ids].sort().join('\0');
  return (
    key([a.id, ...(af.inclusions ?? [])]) ===
      key([b.id, ...(bf.inclusions ?? [])]) &&
    key(af.exclusions ?? []) === key(bf.exclusions ?? [])
  );
}

import type { MainModule, Paths64 } from 'clipper2-wasm/dist/clipper2z';
import type { RectangleObject } from '../document/document';
import { generatedPath } from '../document/generated-artwork';
import { previewContour } from './preview-contours';
import { smoothContour } from './smooth-contour';
import { isClosedFillShape, textContourShapes } from './shape-geometry';

export function canContour(shape: RectangleObject) {
  return (
    shape.type !== 'text' &&
    shape.type !== 'fill-region' &&
    isClosedFillShape(shape)
  );
}

const scale = 100000;
const collapsed = 'No outline remains. Try a smaller inside offset.';

/** Signed millimetres, positive outside. A narrow neck can split an inset into several paths. */
export function contourShapes(
  source: RectangleObject,
  delta: number,
  round: boolean,
  clipper: MainModule,
  smoothing = 0,
): RectangleObject[] {
  if (source.type === 'image') source = { ...source, type: 'rectangle' };
  const closed = isClosedFillShape(source);
  if (!closed && delta < 0)
    throw new Error('Choose Outside to surround an open path.');
  if (
    !Number.isFinite(delta) ||
    Math.abs(delta) < 0.001 ||
    Math.abs(delta) > 1000000
  )
    throw new Error('Enter an offset between 0.001 and 1,000,000 mm.');
  if (!(smoothing >= 0 && smoothing <= 100))
    throw new Error('Path smoothing must be between 0 and 100%.');
  const { type, layerId, x, y, rotation } = source;
  const name = source.name + ' contour';
  const circle =
    (type === 'circle' || type === 'ellipse') && source.width === source.height;
  if (
    !source.shear &&
    (circle ||
      (type === 'rectangle' && smoothing === 0 && (!round || delta < 0)))
  ) {
    const width = source.width + 2 * delta,
      height = source.height + 2 * delta;
    if (width <= 0 || height <= 0) throw new Error(collapsed);
    return [
      {
        id: crypto.randomUUID(),
        type,
        name,
        layerId,
        x: x - delta,
        y: y - delta,
        width,
        height,
        rotation,
      },
    ];
  }
  const tolerance = Math.min(0.005, Math.abs(delta) / 10);
  const parts =
    source.type === 'text' || source.type === 'fill-region'
      ? textContourShapes(source)
      : [source];
  const contours = parts.map(
    (part) => previewContour(part, 'cut', tolerance).points,
  );
  // Clipper2Z stores integer XYZ triples. Use the same origin for all holes.
  const origin = contours[0]?.[0];
  if (!origin) throw new Error('This object has no outline.');
  const input = new clipper.Paths64(),
    polygon = new clipper.Path64();
  let clean: Paths64 | undefined, result: Paths64 | undefined;
  try {
    for (const points of contours) {
      const coords = new BigInt64Array(points.length * 3);
      points.forEach((point, i) => {
        const dx = Math.round((point.x - origin.x) * scale),
          dy = Math.round((point.y - origin.y) * scale);
        if (!Number.isSafeInteger(dx) || !Number.isSafeInteger(dy))
          throw new Error('The shape is too large.');
        coords[i * 3] = BigInt(dx);
        coords[i * 3 + 1] = BigInt(dy);
      });

      polygon.assign(coords);
      input.push_back(polygon);
    }
    if (closed) clean = clipper.UnionSelf64(input, clipper.FillRule.EvenOdd);
    if (clean && !clean.size())
      throw new Error('The shape has no enclosed area.');
    result = clipper.InflatePaths64(
      clean ?? input,
      delta * scale,
      round ? clipper.JoinType.Round : clipper.JoinType.Miter,
      closed
        ? clipper.EndType.Polygon
        : round
          ? clipper.EndType.Round
          : clipper.EndType.Square,
      4,
      tolerance * scale,
    );
    if (!result.size()) throw new Error(collapsed);
    const shapes: RectangleObject[] = [];
    for (let i = 0; i < result.size(); i++) {
      const part = result.get(i);
      try {
        const values = part.view();
        const nodes = [];
        for (let j = 0; j < values.length; j += 3)
          nodes.push({
            x: Number(values[j]) / scale + origin.x,
            y: Number(values[j + 1]) / scale + origin.y,
          });
        const outline = smoothContour(
          nodes,
          (Math.abs(delta) * smoothing) / 100,
        );
        shapes.push(generatedPath(name, layerId, outline, true));
      } finally {
        part.delete();
      }
    }
    return shapes;
  } finally {
    result?.delete();
    clean?.delete();
    polygon.delete();
    input.delete();
  }
}

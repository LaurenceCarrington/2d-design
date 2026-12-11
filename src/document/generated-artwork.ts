// Converts generated millimetre contours into editable editor objects without SVG round-tripping.
import { pathBasis } from '../geometry/node-edit';
import type { Generated } from '../geometry/generators/geometry';
import type {
  DesignDocument,
  DocumentLayer,
  DocumentPoint,
  RectangleObject,
} from './document';

/** Layers and objects prepared together before a single insertion transaction. */
export interface GeneratedArtwork {
  layers: DocumentLayer[];
  objects: RectangleObject[];
}

/** Constructs a straight-segment path in its immutable local frame. */
export function generatedPath(
  name: string,
  layerId: string,
  nodes: DocumentPoint[],
  closed: boolean,
): RectangleObject {
  const basis = pathBasis({ nodes, closed });
  return {
    id: crypto.randomUUID(),
    name,
    layerId,
    type: 'path',
    ...basis,
    basis,
    rotation: 0,
    nodes,
    closed,
  };
}

/** Returns a destination error without changing the document or creating an empty layer. */
export function generatorDestination(
  design: DesignDocument,
): string | undefined {
  if (!design.canEditLayer(design.activeLayerId))
    return 'Show and unlock the active layer before inserting.';
}

/** Centres the whole layout once; panel contours retain their relative positions. */
export function prepareGeneratedArtwork(
  design: DesignDocument,
  result: Generated,
  centre: DocumentPoint,
): GeneratedArtwork {
  const error = generatorDestination(design);
  if (error) throw new Error(error);
  const dx = centre.x - result.bounds.x - result.bounds.width / 2;
  const dy = centre.y - result.bounds.y - result.bounds.height / 2;
  const objects = result.parts.flatMap((part) =>
    part.contours.map((contour, i): RectangleObject => {
      const layerId = design.activeLayerId;
      const name = i ? `${part.name} · contour ${i + 1}` : part.name;
      if ('radius' in contour)
        return {
          id: crypto.randomUUID(),
          name,
          layerId,
          type: 'circle',
          x: contour.center[0] + dx - contour.radius,
          y: contour.center[1] + dy - contour.radius,
          width: 2 * contour.radius,
          height: 2 * contour.radius,
          rotation: 0,
        };
      return generatedPath(
        name,
        layerId,
        contour.points.map(([x, y]) => ({ x: x + dx, y: y + dy })),
        contour.closed,
      );
    }),
  );
  return { objects, layers: [] };
}

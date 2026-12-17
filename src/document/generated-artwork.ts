// Converts generated millimetre contours into editable editor objects without SVG round-tripping.
import { pathBasis } from '../geometry/node-edit';
import type { Generated } from '../geometry/generators/geometry';
import type {
  DesignDocument,
  DocumentLayer,
  DocumentPoint,
  PathNode,
  RectangleObject,
} from './document';

/** Layers and objects prepared together before a single insertion transaction. */
export interface GeneratedArtwork {
  layers: DocumentLayer[];
  objects: RectangleObject[];
}

/** Constructs an editable path in its immutable local frame. */
export function generatedPath(
  name: string,
  layerId: string,
  nodes: PathNode[],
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
      /** Translate anchors and Bézier controls together into the document frame. */
      const move = ([x, y]: [number, number]) => ({ x: x + dx, y: y + dy });
      const nodes = contour.points.map((point, index) => {
        const incoming = contour.curves?.[index - 1],
          outgoing = contour.curves?.[index];
        return {
          ...move(point),
          ...(incoming ? { in: move(incoming[1]) } : {}),
          ...(outgoing ? { out: move(outgoing[0]) } : {}),
        };
      });
      const object = generatedPath(name, layerId, nodes, contour.closed);
      return part.solid
        ? {
            ...object,
            fill: { color: '#000000', opacity: 1 },
            stroke: { width: 0.01, pattern: 'solid' },
          }
        : object;
    }),
  );
  return { objects, layers: [] };
}

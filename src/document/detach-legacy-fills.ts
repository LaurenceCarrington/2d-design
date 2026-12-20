// Converts older outline-attached fills into independently editable objects on open.
import type { DocumentSeed, RectangleObject, ShapeFill } from './document';
import { buildFillRegion } from '../geometry/fill-region';
import { isClosedFillShape } from '../geometry/shape-geometry';

/** Converts a legacy fill only when its complete visible area can be preserved. */
export function detachLegacyFills(
  project: DocumentSeed & { readonly version?: number },
): DocumentSeed {
  // Version 20 introduced independent fills. Modern attached fills (such as
  // solid QR modules) must stay with their paths when the project reopens.
  if (project.version !== undefined && project.version >= 20) return project;
  const byId = new Map(project.objects.map((object) => [object.id, object]));
  const visible = new Set(
    project.layers
      .filter((layer) => layer.visible !== false)
      .map((layer) => layer.id),
  );
  const usedNames = new Set(project.objects.map((object) => object.name));
  let number = 1;
  /** Assigns a unique, readable object name without changing existing names. */
  function nextName(): string {
    while (usedNames.has(`Fill ${number}`)) number++;
    const name = `Fill ${number++}`;
    usedNames.add(name);
    return name;
  }
  const objects = project.objects.flatMap((object) => {
    if (object.type === 'text' || object.type === 'fill-region' || !object.fill)
      return [object];
    const fills = [object.fill, ...(object.fillRegions ?? [])];
    if (fills.some((fill) => fill.pattern || fill.gradient)) return [object];
    const regions: {
      geometry: NonNullable<ReturnType<typeof buildFillRegion>>;
      fill: ShapeFill;
    }[] = [];
    for (const fill of fills) {
      const boundaries = (ids: readonly string[]) =>
        ids.map((id) => byId.get(id));
      const inclusions = boundaries(fill.inclusions ?? []);
      const exclusions = boundaries(fill.exclusions ?? []);
      if (
        [...inclusions, ...exclusions].some(
          (shape) =>
            !shape || !visible.has(shape.layerId) || !isClosedFillShape(shape),
        )
      )
        return [object];
      try {
        const geometry = buildFillRegion(
          object,
          inclusions as RectangleObject[],
          exclusions as RectangleObject[],
        );
        if (!geometry) return [object];
        regions.push({ geometry, fill });
      } catch {
        // Keep the original attached fill if its geometry cannot be converted safely.
        return [object];
      }
    }
    const { fill: _fill, fillRegions: _regions, ...outline } = object;
    return [
      outline,
      ...regions.map(({ geometry, fill }): RectangleObject => ({
        ...geometry.bounds,
        id: crypto.randomUUID(),
        layerId: object.layerId,
        name: nextName(),
        type: 'fill-region',
        basis: {
          x: geometry.bounds.x,
          y: geometry.bounds.y,
          width: geometry.bounds.width,
          height: geometry.bounds.height,
        },
        contours: geometry.contours,
        fill: { color: fill.color, opacity: fill.opacity },
      })),
    ];
  });
  return { ...project, objects };
}

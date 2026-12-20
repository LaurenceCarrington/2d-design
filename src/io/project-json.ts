// Serializes committed document data to a versioned JSON project.
import { validFillGradient } from '../document/fill-gradient';
import { isBasicFillPattern, validFillPattern } from '../document/fill-pattern';
import { validConicNodes } from '../document/document';
import type {
  DesignDocument,
  DocumentLayer,
  LayerType,
  RectangleObject,
  ShapeType,
} from '../document/document';
import { DEFAULT_LAYER_ID } from '../document/document';
import { textFont } from '../app/text-fonts';
import { MIN_STROKE_WIDTH, MAX_STROKE_WIDTH } from '../document/stroke-style';

/** Project versions store exact millimetre geometry and stable IDs. */
export interface ProjectJson {
  readonly format: '2d-design';
  readonly version:
    | 1
    | 2
    | 3
    | 4
    | 5
    | 6
    | 7
    | 8
    | 9
    | 10
    | 11
    | 12
    | 13
    | 14
    | 15
    | 16
    | 17
    | 18
    | 19
    | 20
    | 21
    | 22
    | 23
    | 24
    | 25
    | 26
    | 27
    | 28
    | 29
    | 30;
  readonly name: string;
  readonly unit: 'mm';
  readonly activeLayerId: string;
  readonly layers: readonly DocumentLayer[];
  readonly objects: readonly RectangleObject[];
}

/** Identifies a JSON object without treating arrays or null as records. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Checks that required fields exist and no unsupported fields would be lost. */
function hasFields(
  record: Record<string, unknown>,
  required: readonly string[],
  optional: readonly string[] = [],
): boolean {
  return (
    required.every((key) => Object.hasOwn(record, key)) &&
    Object.keys(record).every(
      (key) => required.includes(key) || optional.includes(key),
    )
  );
}

/** Accepts nonempty text while preserving its original spelling. */
function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/** Rejects nonnumeric and nonfinite document measurements. */
function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Validates immutable open-path vertices and their original frame. */
function validPolyline(vertices: unknown, basis: unknown): boolean {
  if (
    !Array.isArray(vertices) ||
    vertices.length < 2 ||
    !isRecord(basis) ||
    !hasFields(basis, ['x', 'y', 'width', 'height']) ||
    !isFiniteNumber(basis.x) ||
    !isFiniteNumber(basis.y) ||
    !isFiniteNumber(basis.width) ||
    basis.width <= 0 ||
    !isFiniteNumber(basis.height) ||
    basis.height <= 0
  )
    return false;
  if (
    !vertices.every(
      (p) =>
        isRecord(p) &&
        hasFields(p, ['x', 'y']) &&
        isFiniteNumber(p.x) &&
        isFiniteNumber(p.y),
    )
  )
    return false;
  const first = vertices[0] as { x: number; y: number };
  return vertices.some((p) => p.x !== first.x || p.y !== first.y);
}

/** Validates precise cubic anchors, optional handles and their affine basis. */
function validPath(
  nodes: unknown,
  basis: unknown,
  closed: unknown,
  minimumClosed = 3,
  version = 20,
  allowConics = false,
): boolean {
  if (
    !Array.isArray(nodes) ||
    typeof closed !== 'boolean' ||
    nodes.length < (closed ? minimumClosed : 2)
  )
    return false;
  const point = (value: unknown): boolean =>
    isRecord(value) &&
    hasFields(value, ['x', 'y']) &&
    isFiniteNumber(value.x) &&
    isFiniteNumber(value.y);
  if (
    !nodes.every(
      (n) =>
        isRecord(n) &&
        hasFields(n, ['x', 'y'], ['in', 'out', 'kind', 'weight']) &&
        isFiniteNumber(n.x) &&
        isFiniteNumber(n.y) &&
        (!Object.hasOwn(n, 'weight') ||
          (allowConics && version >= 25 && isFiniteNumber(n.weight))) &&
        (!Object.hasOwn(n, 'in') || point(n.in)) &&
        (!Object.hasOwn(n, 'out') || point(n.out)) &&
        (!Object.hasOwn(n, 'kind') ||
          (version >= 21 && (n.kind === 'smooth' || n.kind === 'symmetric'))),
    )
  )
    return false;
  return (
    validConicNodes(nodes, closed) &&
    validPolyline(
      nodes.map((n) => ({ x: n.x, y: n.y })),
      basis,
    )
  );
}

/** Original pattern projects predate finite repeating motifs. */
function validProjectPattern(value: unknown, version: number): boolean {
  return (
    validFillPattern(value) &&
    version >= (isBasicFillPattern(value.kind) ? 28 : 29)
  );
}

/** Validates an additional region without changing its referenced outlines. */
function validAdditionalFill(
  value: unknown,
  objectId: string,
  version: number,
): boolean {
  if (
    !isRecord(value) ||
    !hasFields(
      value,
      ['color', 'opacity'],
      ['inclusions', 'exclusions', 'pattern', 'gradient'],
    ) ||
    (Object.hasOwn(value, 'pattern') &&
      !validProjectPattern(value.pattern, version)) ||
    (Object.hasOwn(value, 'gradient') &&
      (version < 30 ||
        !validFillGradient(value.gradient) ||
        Object.hasOwn(value, 'pattern'))) ||
    typeof value.color !== 'string' ||
    !/^#[0-9a-f]{6}$/i.test(value.color) ||
    !isFiniteNumber(value.opacity) ||
    value.opacity < 0 ||
    value.opacity > 1
  )
    return false;
  return ['inclusions', 'exclusions'].every(
    (key) =>
      !Object.hasOwn(value, key) ||
      (Array.isArray(value[key]) &&
        value[key].every((id: unknown) => isText(id) && id !== objectId) &&
        new Set(value[key]).size === value[key].length),
  );
}

/** Parses and validates the supported project format before any document is created. */
export function parseProject(contents: string): ProjectJson {
  let parsed: unknown;
  try {
    parsed = JSON.parse(contents) as unknown;
  } catch {
    throw new Error('The selected file is not valid JSON.');
  }
  if (!isRecord(parsed) || parsed.format !== '2d-design')
    throw new Error('This is not a 2D Design project.');
  if (
    parsed.version !== 1 &&
    parsed.version !== 2 &&
    parsed.version !== 3 &&
    parsed.version !== 4 &&
    parsed.version !== 5 &&
    parsed.version !== 6 &&
    parsed.version !== 7 &&
    parsed.version !== 8 &&
    parsed.version !== 9 &&
    parsed.version !== 10 &&
    parsed.version !== 11 &&
    parsed.version !== 12 &&
    parsed.version !== 13 &&
    parsed.version !== 14 &&
    parsed.version !== 15 &&
    parsed.version !== 16 &&
    parsed.version !== 17 &&
    parsed.version !== 18 &&
    parsed.version !== 19 &&
    parsed.version !== 20 &&
    parsed.version !== 21 &&
    parsed.version !== 22 &&
    parsed.version !== 23 &&
    parsed.version !== 24 &&
    parsed.version !== 25 &&
    parsed.version !== 26 &&
    parsed.version !== 27 &&
    parsed.version !== 28 &&
    parsed.version !== 29 &&
    parsed.version !== 30
  )
    throw new Error('This project version is not supported.');
  if (
    !hasFields(parsed, [
      'format',
      'version',
      'name',
      'unit',
      'activeLayerId',
      'layers',
      'objects',
    ]) ||
    !isText(parsed.name) ||
    parsed.unit !== 'mm' ||
    !Array.isArray(parsed.layers) ||
    !Array.isArray(parsed.objects)
  )
    throw new Error(
      'The project data is invalid or contains unsupported fields.',
    );

  // Versions before 7 contain exactly one layer; newer projects preserve layer order.
  const version = parsed.version;
  if (
    !parsed.layers.length ||
    (parsed.version < 7 && parsed.layers.length !== 1)
  )
    throw new Error('This project uses unsupported or invalid layers.');
  const layerIds = new Set<string>();
  const layers: DocumentLayer[] = parsed.layers.map((value: unknown) => {
    if (
      !isRecord(value) ||
      !hasFields(
        value,
        ['id', 'name'],
        version >= 9
          ? ['visible', 'locked', 'type', 'color']
          : version >= 6
            ? ['visible', 'locked']
            : [],
      ) ||
      !isText(value.id) ||
      layerIds.has(value.id) ||
      (version < 6 && value.id !== DEFAULT_LAYER_ID) ||
      !isText(value.name) ||
      (Object.hasOwn(value, 'visible') && typeof value.visible !== 'boolean') ||
      (Object.hasOwn(value, 'locked') && typeof value.locked !== 'boolean') ||
      (Object.hasOwn(value, 'type') &&
        (typeof value.type !== 'string' ||
          !(
            version >= 10
              ? ['artwork', 'cut', 'engrave', 'score']
              : ['cut', 'engrave', 'score']
          ).includes(value.type))) ||
      (Object.hasOwn(value, 'color') &&
        (typeof value.color !== 'string' ||
          !/^#[0-9a-f]{6}$/i.test(value.color)))
    )
      throw new Error('This project uses unsupported or invalid layers.');
    layerIds.add(value.id);
    return {
      id: value.id,
      name: value.name,
      ...(typeof value.visible === 'boolean' ? { visible: value.visible } : {}),
      ...(typeof value.locked === 'boolean' ? { locked: value.locked } : {}),
      ...(typeof value.type === 'string'
        ? { type: value.type as LayerType }
        : {}),
      ...(typeof value.color === 'string'
        ? { color: value.color.toLowerCase() }
        : {}),
    };
  });
  if (!isText(parsed.activeLayerId) || !layerIds.has(parsed.activeLayerId))
    throw new Error('This project uses unsupported or invalid layers.');
  const ids = new Set<string>();
  const objects: RectangleObject[] = parsed.objects.map(
    (object: unknown, index: number) => {
      if (
        !isRecord(object) ||
        !hasFields(
          object,
          [
            'id',
            'type',
            'layerId',
            'name',
            'x',
            'y',
            'width',
            'height',
            'rotation',
          ],
          [
            'shear',
            'mirrored',
            'count',
            'vertices',
            'basis',
            'arcStart',
            'arcSweep',
            'nodes',
            'closed',
            'text',
            'fontSize',
            'textBaseline',
            'textGuidePosition',
            'contours',
            'fontId',
            'strokePaths',
            'fill',
            'fillRegions',
            'image',
            'stroke',
          ],
        ) ||
        !isText(object.id) ||
        ids.has(object.id) ||
        typeof object.type !== 'string' ||
        (Object.hasOwn(object, 'stroke') &&
          (version < 24 ||
            ['image', 'text', 'fill-region'].includes(object.type) ||
            !isRecord(object.stroke) ||
            !hasFields(object.stroke, ['width', 'pattern']) ||
            !isFiniteNumber(object.stroke.width) ||
            object.stroke.width < MIN_STROKE_WIDTH ||
            object.stroke.width > MAX_STROKE_WIDTH ||
            typeof object.stroke.pattern !== 'string' ||
            !['solid', 'dashed', 'dotted'].includes(object.stroke.pattern))) ||
        (object.type === 'image'
          ? version < 22 ||
            !isRecord(object.image) ||
            !hasFields(object.image, ['data', 'opacity', 'saturation']) ||
            typeof object.image.data !== 'string' ||
            object.image.data.length > 28 * 1024 * 1024 ||
            !/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(
              object.image.data,
            ) ||
            !isFiniteNumber(object.image.opacity) ||
            object.image.opacity < 0 ||
            object.image.opacity > 1 ||
            !isFiniteNumber(object.image.saturation) ||
            object.image.saturation < 0 ||
            object.image.saturation > 1
          : Object.hasOwn(object, 'image')) ||
        (object.type === 'arc' && version < 8) ||
        (Object.hasOwn(object, 'textGuidePosition') &&
          (version < 27 ||
            !object.textBaseline ||
            !isRecord(object.textGuidePosition) ||
            !hasFields(object.textGuidePosition, ['start', 'gap']) ||
            !isFiniteNumber(object.textGuidePosition.start) ||
            !isFiniteNumber(object.textGuidePosition.gap))) ||
        (Object.hasOwn(object, 'textBaseline') &&
          (version < 26 ||
            object.type !== 'text' ||
            !validPolyline(object.textBaseline, object.basis))) ||
        (object.type === 'path' && version < 11) ||
        (object.type === 'text' && version < 12) ||
        (object.type === 'fill-region' &&
          (version < 20 ||
            !isRecord(object.fill) ||
            Object.hasOwn(object, 'fillRegions'))) ||
        (parsed.version === 1 && object.type !== 'rectangle') ||
        ((parsed.version === 1 || parsed.version === 2) &&
          object.type === 'line') ||
        ((parsed.version === 1 ||
          parsed.version === 2 ||
          parsed.version === 3) &&
          object.type === 'polyline') ||
        ((parsed.version === 1 ||
          parsed.version === 2 ||
          parsed.version === 3 ||
          parsed.version === 4) &&
          object.type === 'freehand') ||
        ![
          'rectangle',
          'ellipse',
          'circle',
          'polygon',
          'star',
          'heart',
          'line',
          'polyline',
          'freehand',
          'arc',
          'path',
          'text',
          'fill-region',
          'image',
        ].includes(object.type) ||
        (object.type === 'arc'
          ? !isFiniteNumber(object.arcStart) ||
            !isFiniteNumber(object.arcSweep) ||
            Math.abs(object.arcSweep) < 1e-10 ||
            Math.abs(object.arcSweep) >= 360
          : Object.hasOwn(object, 'arcStart') ||
            Object.hasOwn(object, 'arcSweep')) ||
        ((object.type === 'polygon' || object.type === 'star') &&
          (!Number.isInteger(object.count) ||
            (object.count as number) < 3 ||
            (object.count as number) > 64)) ||
        (object.type !== 'polygon' &&
          object.type !== 'star' &&
          Object.hasOwn(object, 'count')) ||
        (object.type === 'polyline' || object.type === 'freehand'
          ? !validPolyline(object.vertices, object.basis)
          : object.type === 'path'
            ? !validPath(
                object.nodes,
                object.basis,
                object.closed,
                2,
                version,
                true,
              ) || Object.hasOwn(object, 'vertices')
            : object.type === 'text' || object.type === 'fill-region'
              ? !Array.isArray(object.contours) ||
                !object.contours.length ||
                !object.contours.every((contour) =>
                  validPath(contour, object.basis, true, 2, version),
                ) ||
                Object.hasOwn(object, 'vertices')
              : Object.hasOwn(object, 'vertices') ||
                Object.hasOwn(object, 'basis')) ||
        (object.type === 'text'
          ? !isText(object.text) ||
            !isFiniteNumber(object.fontSize) ||
            object.fontSize <= 0 ||
            (Object.hasOwn(object, 'fontId') &&
              (version < 13 ||
                typeof object.fontId !== 'string' ||
                !textFont(object.fontId))) ||
            (Object.hasOwn(object, 'strokePaths') &&
              (version < 13 ||
                !Array.isArray(object.strokePaths) ||
                !object.strokePaths.length ||
                !object.strokePaths.every(
                  (path) =>
                    isRecord(path) &&
                    hasFields(path, ['nodes', 'closed']) &&
                    validPath(
                      path.nodes,
                      object.basis,
                      path.closed,
                      2,
                      version,
                    ),
                ))) ||
            (typeof object.fontId === 'string' &&
              Boolean(textFont(object.fontId)?.strokeFile) !==
                Object.hasOwn(object, 'strokePaths'))
          : Object.hasOwn(object, 'text') ||
            Object.hasOwn(object, 'fontSize') ||
            (object.type !== 'fill-region' &&
              Object.hasOwn(object, 'contours')) ||
            Object.hasOwn(object, 'fontId') ||
            Object.hasOwn(object, 'strokePaths')) ||
        (object.type !== 'path' && Object.hasOwn(object, 'nodes')) ||
        (object.type === 'arc'
          ? Object.hasOwn(object, 'closed') &&
            (version < 14 || object.closed !== true)
          : object.type !== 'path' && Object.hasOwn(object, 'closed')) ||
        (Object.hasOwn(object, 'fill') &&
          (version < 15 ||
            (object.fill === null
              ? version < 16 || object.type !== 'text'
              : !isRecord(object.fill) ||
                !hasFields(
                  object.fill,
                  ['color', 'opacity'],
                  ['exclusions', 'inclusions', 'pattern', 'gradient'],
                ) ||
                (Object.hasOwn(object.fill, 'pattern') &&
                  !validProjectPattern(object.fill.pattern, version)) ||
                (Object.hasOwn(object.fill, 'gradient') &&
                  (version < 30 ||
                    !validFillGradient(object.fill.gradient) ||
                    Object.hasOwn(object.fill, 'pattern'))) ||
                typeof object.fill.color !== 'string' ||
                !/^#[0-9a-f]{6}$/i.test(object.fill.color) ||
                !isFiniteNumber(object.fill.opacity) ||
                object.fill.opacity < 0 ||
                object.fill.opacity > 1 ||
                (Object.hasOwn(object.fill, 'exclusions') &&
                  (version < 17 ||
                    !Array.isArray(object.fill.exclusions) ||
                    !object.fill.exclusions.every(
                      (id: unknown) => isText(id) && id !== object.id,
                    ) ||
                    new Set(object.fill.exclusions).size !==
                      object.fill.exclusions.length)) ||
                (Object.hasOwn(object.fill, 'inclusions') &&
                  (version < 18 ||
                    !Array.isArray(object.fill.inclusions) ||
                    !object.fill.inclusions.every(
                      (id: unknown) => isText(id) && id !== object.id,
                    ) ||
                    new Set(object.fill.inclusions).size !==
                      object.fill.inclusions.length)) ||
                object.type === 'line' ||
                object.type === 'polyline' ||
                object.type === 'freehand' ||
                ((object.type === 'path' || object.type === 'arc') &&
                  object.closed !== true)))) ||
        (Object.hasOwn(object, 'fillRegions') &&
          (version < 19 ||
            !Array.isArray(object.fillRegions) ||
            !object.fillRegions.length ||
            !object.fillRegions.every((fill: unknown) =>
              validAdditionalFill(fill, object.id as string, version),
            ) ||
            !isRecord(object.fill) ||
            object.type === 'line' ||
            object.type === 'polyline' ||
            object.type === 'freehand' ||
            ((object.type === 'path' || object.type === 'arc') &&
              object.closed !== true))) ||
        !isText(object.layerId) ||
        !layerIds.has(object.layerId) ||
        !isText(object.name) ||
        !isFiniteNumber(object.x) ||
        !isFiniteNumber(object.y) ||
        !isFiniteNumber(object.width) ||
        object.width <= 0 ||
        !isFiniteNumber(object.height) ||
        (object.type === 'line' ? object.height !== 0 : object.height <= 0) ||
        !isFiniteNumber(object.rotation) ||
        (Object.hasOwn(object, 'shear') && !isFiniteNumber(object.shear)) ||
        (Object.hasOwn(object, 'mirrored') &&
          (version < 23 || object.mirrored !== true))
      )
        throw new Error(`Object ${index + 1} is invalid or unsupported.`);
      ids.add(object.id);
      return {
        id: object.id,
        type: object.type as ShapeType,
        layerId: object.layerId,
        name: object.name,
        x: object.x,
        y: object.y,
        width: object.width,
        height: object.height,
        rotation: object.rotation,
        ...(isFiniteNumber(object.shear) ? { shear: object.shear } : {}),
        ...(object.mirrored === true ? { mirrored: true } : {}),
        ...(isRecord(object.stroke)
          ? {
              stroke: object.stroke as unknown as NonNullable<
                RectangleObject['stroke']
              >,
            }
          : {}),
        ...(object.type === 'image'
          ? {
              image: object.image as unknown as NonNullable<
                RectangleObject['image']
              >,
            }
          : {}),
        ...(object.fill === null
          ? { fill: null }
          : isRecord(object.fill)
            ? {
                fill: {
                  color: (object.fill.color as string).toLowerCase(),
                  opacity: object.fill.opacity as number,
                  ...(validFillGradient(object.fill.gradient)
                    ? {
                        gradient: {
                          ...object.fill.gradient,
                          endColor: object.fill.gradient.endColor.toLowerCase(),
                        },
                      }
                    : {}),
                  ...(validFillPattern(object.fill.pattern)
                    ? { pattern: { ...object.fill.pattern } }
                    : {}),
                  ...(Array.isArray(object.fill.inclusions)
                    ? { inclusions: [...object.fill.inclusions] as string[] }
                    : {}),
                  ...(Array.isArray(object.fill.exclusions)
                    ? { exclusions: [...object.fill.exclusions] as string[] }
                    : {}),
                },
              }
            : {}),
        ...(Array.isArray(object.fillRegions)
          ? {
              fillRegions: object.fillRegions.map((fill) => ({
                ...fill,
                color: fill.color.toLowerCase(),
                ...(fill.gradient
                  ? {
                      gradient: {
                        ...fill.gradient,
                        endColor: fill.gradient.endColor.toLowerCase(),
                      },
                    }
                  : {}),
              })),
            }
          : {}),
        ...(typeof object.count === 'number' ? { count: object.count } : {}),
        ...(object.type === 'path'
          ? {
              nodes: object.nodes as RectangleObject['nodes'],
              closed: object.closed as boolean,
              basis: object.basis as RectangleObject['basis'],
            }
          : {}),
        ...(object.type === 'fill-region'
          ? {
              contours: object.contours as RectangleObject['contours'],
              basis: object.basis as RectangleObject['basis'],
            }
          : {}),
        ...(object.type === 'text'
          ? {
              text: object.text as string,
              ...(object.textGuidePosition
                ? {
                    textGuidePosition:
                      object.textGuidePosition as RectangleObject['textGuidePosition'],
                  }
                : {}),
              ...(object.textBaseline
                ? {
                    textBaseline:
                      object.textBaseline as RectangleObject['textBaseline'],
                  }
                : {}),
              fontSize: object.fontSize as number,
              contours: object.contours as RectangleObject['contours'],
              basis: object.basis as RectangleObject['basis'],
              ...(typeof object.fontId === 'string'
                ? { fontId: object.fontId }
                : {}),
              ...(Array.isArray(object.strokePaths)
                ? {
                    strokePaths:
                      object.strokePaths as RectangleObject['strokePaths'],
                  }
                : {}),
            }
          : {}),
        ...(object.type === 'arc'
          ? {
              arcStart: object.arcStart as number,
              arcSweep: object.arcSweep as number,
              ...(object.closed === true ? { closed: true } : {}),
            }
          : {}),
        ...(object.type === 'polyline' || object.type === 'freehand'
          ? {
              vertices: object.vertices as RectangleObject['vertices'],
              basis: object.basis as RectangleObject['basis'],
            }
          : {}),
      };
    },
  );
  return {
    format: '2d-design',
    version: parsed.version,
    name: parsed.name,
    unit: 'mm',
    activeLayerId: parsed.activeLayerId,
    layers,
    objects,
  };
}

/** Produces readable JSON without rounding coordinates or including editor overlays. */
export function serializeProject(
  document: Pick<
    DesignDocument,
    'objects' | 'layers' | 'unit' | 'activeLayerId'
  >,
  name: string,
): string {
  const project: ProjectJson = {
    format: '2d-design',
    version: document.objects.some(
      (o) => o.fill?.gradient || o.fillRegions?.some((fill) => fill.gradient),
    )
      ? 30
      : document.objects.some((o) =>
            [o.fill, ...(o.fillRegions ?? [])].some(
              (fill) => fill?.pattern && !isBasicFillPattern(fill.pattern.kind),
            ),
          )
        ? 29
        : document.objects.some(
              (o) =>
                o.fill?.pattern || o.fillRegions?.some((fill) => fill.pattern),
            )
          ? 28
          : document.objects.some((o) => o.textGuidePosition)
            ? 27
            : document.objects.some((o) => o.textBaseline)
              ? 26
              : document.objects.some((o) => o.nodes?.some((n) => n.weight))
                ? 25
                : document.objects.some((object) => object.stroke)
                  ? 24
                  : document.objects.some((object) => object.mirrored)
                    ? 23
                    : document.objects.some((object) => object.type === 'image')
                      ? 22
                      : document.objects.some(
                            (object) =>
                              object.nodes?.some((node) => node.kind) ||
                              object.contours?.some((nodes) =>
                                nodes.some((node) => node.kind),
                              ) ||
                              object.strokePaths?.some((path) =>
                                path.nodes.some((node) => node.kind),
                              ),
                          )
                        ? 21
                        : document.objects.some(
                              (object) => object.type === 'fill-region',
                            )
                          ? 20
                          : document.objects.some(
                                (object) => object.fillRegions?.length,
                              )
                            ? 19
                            : document.objects.some(
                                  (object) =>
                                    object.fill?.inclusions !== undefined,
                                )
                              ? 18
                              : document.objects.some(
                                    (object) =>
                                      object.fill?.exclusions !== undefined,
                                  )
                                ? 17
                                : document.objects.some(
                                      (object) => object.fill === null,
                                    )
                                  ? 16
                                  : document.objects.some(
                                        (object) => object.fill !== undefined,
                                      )
                                    ? 15
                                    : document.objects.some(
                                          (object) =>
                                            object.type === 'arc' &&
                                            object.closed,
                                        )
                                      ? 14
                                      : document.objects.some(
                                            (object) =>
                                              object.type === 'text' &&
                                              object.fontId,
                                          )
                                        ? 13
                                        : document.objects.some(
                                              (object) =>
                                                object.type === 'text',
                                            )
                                          ? 12
                                          : document.objects.some(
                                                (object) =>
                                                  object.type === 'path',
                                              )
                                            ? 11
                                            : document.layers.some(
                                                  (layer) =>
                                                    layer.type === 'artwork',
                                                )
                                              ? 10
                                              : document.layers.some(
                                                    (layer) =>
                                                      layer.type !==
                                                        undefined ||
                                                      layer.color !== undefined,
                                                  )
                                                ? 9
                                                : document.objects.some(
                                                      (object) =>
                                                        object.type === 'arc',
                                                    )
                                                  ? 8
                                                  : document.layers.length > 1
                                                    ? 7
                                                    : document.layers.some(
                                                          (layer) =>
                                                            layer.id !==
                                                              DEFAULT_LAYER_ID ||
                                                            layer.visible !==
                                                              undefined ||
                                                            layer.locked !==
                                                              undefined,
                                                        )
                                                      ? 6
                                                      : document.objects.some(
                                                            (object) =>
                                                              object.type ===
                                                              'freehand',
                                                          )
                                                        ? 5
                                                        : document.objects.some(
                                                              (object) =>
                                                                object.type ===
                                                                'polyline',
                                                            )
                                                          ? 4
                                                          : document.objects.some(
                                                                (object) =>
                                                                  object.type ===
                                                                  'line',
                                                              )
                                                            ? 3
                                                            : document.objects.some(
                                                                  (object) =>
                                                                    object.type !==
                                                                    'rectangle',
                                                                )
                                                              ? 2
                                                              : 1,
    name,
    unit: document.unit,
    activeLayerId: document.activeLayerId,
    layers: document.layers.map(
      ({ id, name: layerName, visible, locked, type, color }) => ({
        id,
        name: layerName,
        ...(visible === undefined ? {} : { visible }),
        ...(locked === undefined ? {} : { locked }),
        ...(type === undefined ? {} : { type }),
        ...(color === undefined ? {} : { color }),
      }),
    ),
    objects: document.objects.map(
      ({
        id,
        type,
        layerId,
        name: objectName,
        x,
        y,
        width,
        height,
        rotation,
        shear,
        mirrored,
        count,
        vertices,
        basis,
        arcStart,
        arcSweep,
        nodes,
        closed,
        text,
        fontSize,
        textBaseline,
        textGuidePosition,
        contours,
        fontId,
        strokePaths,
        fill,
        fillRegions,
        image,
        stroke,
      }) => ({
        id,
        type,
        layerId,
        name: objectName,
        x,
        y,
        width,
        height,
        rotation,
        ...(image === undefined ? {} : { image: { ...image } }),
        ...(stroke === undefined ? {} : { stroke: { ...stroke } }),
        ...(shear === undefined ? {} : { shear }),
        ...(mirrored ? { mirrored: true } : {}),
        ...(fill === undefined
          ? {}
          : {
              fill:
                fill === null
                  ? null
                  : {
                      ...fill,
                      ...(fill.inclusions
                        ? { inclusions: [...fill.inclusions] }
                        : {}),
                      ...(fill.exclusions
                        ? { exclusions: [...fill.exclusions] }
                        : {}),
                    },
            }),
        ...(fillRegions?.length
          ? { fillRegions: fillRegions.map((fill) => ({ ...fill })) }
          : {}),
        ...(count === undefined ? {} : { count }),
        ...(vertices === undefined
          ? {}
          : { vertices: vertices.map((p) => ({ ...p })) }),
        ...(basis === undefined ? {} : { basis: { ...basis } }),
        ...(nodes === undefined
          ? {}
          : {
              nodes: nodes.map((node) => ({
                ...node,
                ...(node.in ? { in: { ...node.in } } : {}),
                ...(node.out ? { out: { ...node.out } } : {}),
              })),
            }),
        ...(closed === undefined ? {} : { closed }),
        ...(text === undefined ? {} : { text }),
        ...(textBaseline ? { textBaseline } : {}),
        ...(textGuidePosition ? { textGuidePosition } : {}),
        ...(fontSize === undefined ? {} : { fontSize }),
        ...(fontId === undefined ? {} : { fontId }),
        ...(strokePaths === undefined
          ? {}
          : {
              strokePaths: strokePaths.map((path) => ({
                closed: path.closed,
                nodes: path.nodes.map((node) => ({
                  ...node,
                  ...(node.in ? { in: { ...node.in } } : {}),
                  ...(node.out ? { out: { ...node.out } } : {}),
                })),
              })),
            }),
        ...(contours === undefined
          ? {}
          : {
              contours: contours.map((nodes) =>
                nodes.map((node) => ({
                  ...node,
                  ...(node.in ? { in: { ...node.in } } : {}),
                  ...(node.out ? { out: { ...node.out } } : {}),
                })),
              ),
            }),
        ...(arcStart === undefined ? {} : { arcStart }),
        ...(arcSweep === undefined ? {} : { arcSweep }),
      }),
    ),
  };
  return `${JSON.stringify(project, null, 2)}\n`;
}

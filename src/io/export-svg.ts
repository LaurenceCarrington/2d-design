// Builds a standalone millimetre SVG from committed visible document geometry.
import {
  DEFAULT_LAYER_COLOR,
  objectsInPaintOrder,
  type DesignDocument,
  type DocumentLayer,
  type RectangleObject,
} from '../document/document';
import {
  shapeBounds,
  shapePath,
  textFabricationShapes,
} from '../geometry/shape-geometry';
import {
  inverseRectangleSvgTransform,
  rectangleSvgTransform,
} from '../geometry/rectangle-transform';
import { isClosedFillShape } from '../geometry/shape-geometry';
import { fillGradientSvgMarkup } from '../rendering/fill-gradient-svg';
import { isBasicFillPattern } from '../document/fill-pattern';
import { patternFillSegments } from '../geometry/pattern-fill';
import { strokeMargin } from '../geometry/stroke-margin';
import { strokeDash } from '../document/stroke-style';

/** An immutable export snapshot, including its padded world-coordinate bounds in millimetres. */
export interface ExportSnapshot {
  readonly objects: readonly RectangleObject[];
  readonly layers: readonly DocumentLayer[];
  readonly bounds: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  };
}

/** Collects visible artwork in paint order; 0.5 mm padding keeps strokes inside raster and SVG bounds. */
export function snapshotForExport(document: DesignDocument): ExportSnapshot {
  const layers = document.layers
    .filter((layer) => document.isLayerVisible(layer.id))
    .map((layer) => ({ ...layer }));
  const visibleLayers = new Map(layers.map((layer) => [layer.id, layer]));
  const objects = objectsInPaintOrder(document)
    .filter((object) => visibleLayers.has(object.layerId))
    .map((object) => {
      // Text inherits its layer colour until the user explicitly removes the fill.
      if (object.type === 'text' && object.fill === undefined)
        return {
          ...object,
          fill: {
            color:
              visibleLayers.get(object.layerId)?.color ?? DEFAULT_LAYER_COLOR,
            opacity: 1,
          },
        };
      return { ...object };
    });
  if (!objects.length)
    throw new Error('There is no visible artwork to export.');
  // Aggregate bounds incrementally to avoid argument limits on large documents.
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (const object of objects) {
    const geometry =
      object.type === 'text' && object.strokePaths
        ? [object, ...textFabricationShapes(object)]
        : [object];
    for (const part of geometry) {
      const frame = shapeBounds(part);
      left = Math.min(left, frame.x);
      top = Math.min(top, frame.y);
      right = Math.max(right, frame.x + frame.width);
      bottom = Math.max(bottom, frame.y + frame.height);
    }
  }
  // Wide strokes need enough additional room to avoid clipping the export.
  const margin = Math.max(
    0.5,
    objects.reduce((max, object) => Math.max(max, strokeMargin(object)), 0),
  );
  const bounds = {
    x: left - margin,
    y: top - margin,
    width: right - left + 2 * margin,
    height: bottom - top + 2 * margin,
  };
  if (
    !Object.values(bounds).every(Number.isFinite) ||
    bounds.width <= 0 ||
    bounds.height <= 0
  )
    throw new Error('The artwork has invalid export bounds.');
  return { objects, layers, bounds };
}

/** Escapes user-provided layer names in XML attributes. */
function escapeXml(value: string): string {
  return (
    value
      // XML 1.0 cannot encode control characters or unpaired surrogates in names.
      .replace(
        /[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu,
        '\ufffd',
      )
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;')
  );
}

/** Serializes a primitive in its local millimetre frame with its exact affine transform. */
function svgGeometry(shape: RectangleObject, common: string): string {
  if (shape.type === 'image' && shape.image)
    return `<image x="${shape.x}" y="${shape.y}" width="${shape.width}" height="${shape.height}" href="${shape.image.data}" preserveAspectRatio="none" opacity="${shape.image.opacity}" style="filter:saturate(${shape.image.saturation})" ${common}/>`;
  if (shape.type === 'line')
    return `<line x1="${shape.x}" y1="${shape.y}" x2="${shape.x + shape.width}" y2="${shape.y}" ${common}/>`;
  if (shape.type === 'rectangle')
    return `<rect x="${shape.x}" y="${shape.y}" width="${shape.width}" height="${shape.height}" ${common}/>`;
  if (shape.type === 'circle' || shape.type === 'ellipse')
    return `<ellipse cx="${shape.x + shape.width / 2}" cy="${shape.y + shape.height / 2}" rx="${shape.width / 2}" ry="${shape.height / 2}" ${common}/>`;
  return `<path d="${shapePath(shape)}" ${common}/>`;
}

/** Emits optional visual stroke attributes without changing the underlying path. */
function strokeAttributes(shape: RectangleObject): string {
  if (!shape.stroke) return '';
  const dash = strokeDash(shape.stroke);
  return ` stroke-width="${shape.stroke.width}"${dash.length ? ` stroke-dasharray="${dash.join(' ')}"` : ''}${shape.stroke.pattern === 'dotted' ? ' stroke-linecap="round"' : ''}`;
}

/** Serializes one shape with its optional exact boundary mask. */
function svgShape(
  shape: RectangleObject,
  maskId?: string,
  paint?: string,
): string {
  const fill = shape.fill
    ? ` fill="${paint ?? shape.fill.color}" fill-opacity="${shape.fill.opacity}" fill-rule="evenodd"`
    : '';
  return svgGeometry(
    shape,
    `transform="${rectangleSvgTransform(shape)}"${fill}${strokeAttributes(shape)}${shape.type === 'fill-region' || (shape.type === 'text' && shape.fill) ? ' stroke="none"' : ''}${maskId ? ` mask="url(#${maskId})"` : ''}`,
  );
}

/** Produces SVG artwork only, without the workspace, selection, or screen-dependent stroke widths. */
export function exportSvg(snapshot: ExportSnapshot): string {
  const { x, y, width, height } = snapshot.bounds;
  const byLayer = new Map<string, string[]>();
  const shapesById = new Map(
    snapshot.objects.map((object) => [object.id, object]),
  );
  const masks: string[] = [];
  for (const source of snapshot.objects) {
    const regions = [
      source,
      ...(source.fillRegions ?? []).map((fill) => ({ ...source, fill })),
    ];
    for (const [regionIndex, object] of regions.entries()) {
      const exclusions = (object.fill?.exclusions ?? []).flatMap((id) => {
        const shape = shapesById.get(id);
        return shape && isClosedFillShape(shape) ? [shape] : [];
      });
      const inclusions = (object.fill?.inclusions ?? []).flatMap((id) => {
        const shape = shapesById.get(id);
        return shape && isClosedFillShape(shape) ? [shape] : [];
      });
      let maskId: string | undefined;
      if (exclusions.length || object.fill?.inclusions?.length) {
        maskId = `fill-mask-${masks.length}`;
        const margin = Math.max(object.width, object.height, 1);
        const mx = object.x - margin,
          my = object.y - margin;
        const mw = object.width + 2 * margin,
          mh = object.height + 2 * margin;
        const holes = exclusions.map((hole) =>
          svgGeometry(
            hole,
            `transform="${inverseRectangleSvgTransform(object)} ${rectangleSvgTransform(hole)}" fill="black" fill-rule="evenodd" stroke="none"`,
          ),
        );
        const clips = inclusions.map(
          (part, index) =>
            `<clipPath id="${maskId}-include-${index}" clipPathUnits="userSpaceOnUse">${svgGeometry(part, `transform="${inverseRectangleSvgTransform(object)} ${rectangleSvgTransform(part)}" clip-rule="evenodd"`)}</clipPath>`,
        );
        const clippedBackground =
          clips
            .map(
              (_, index) => `<g clip-path="url(#${maskId}-include-${index})">`,
            )
            .join('') +
          `<rect x="${mx}" y="${my}" width="${mw}" height="${mh}" fill="${inclusions.length === (object.fill?.inclusions?.length ?? 0) ? 'white' : 'black'}" stroke="none"/>` +
          '</g>'.repeat(clips.length);
        masks.push(
          `<mask id="${maskId}" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="${mx}" y="${my}" width="${mw}" height="${mh}" style="mask-type:luminance">${clips.join('')}${clippedBackground}${holes.join('')}</mask>`,
        );
      }
      if (object.fill?.pattern) {
        const fill = object.fill;
        const pattern = object.fill.pattern;
        const lines = patternFillSegments(object, fill, shapesById);
        const shapes = byLayer.get(object.layerId) ?? [];
        if (pattern.background)
          shapes.push(
            svgGeometry(
              object,
              `transform="${rectangleSvgTransform(object)}" fill="${pattern.background.color}" fill-opacity="${pattern.background.opacity}" fill-rule="evenodd" stroke="none"${maskId ? ` mask="url(#${maskId})"` : ''}`,
            ),
          );
        if (lines.length) {
          const clipId = `pattern-clip-${masks.length}`;
          masks.push(
            `<clipPath id="${clipId}" clipPathUnits="userSpaceOnUse">${svgGeometry(object, 'clip-rule="evenodd" stroke="none"')}</clipPath>`,
          );
          shapes.push(
            `<path d="${lines.map(([a, b]) => `M ${a.x} ${a.y} L ${b.x} ${b.y}`).join(' ')}" transform="${rectangleSvgTransform(object)}" fill="none" stroke="${fill.color}" stroke-opacity="${fill.opacity}" stroke-width="${pattern.width}"${isBasicFillPattern(pattern.kind) ? '' : ' stroke-linecap="round"'} clip-path="url(#${clipId})"${maskId ? ` mask="url(#${maskId})"` : ''}/>`,
          );
        }
        if (
          regionIndex === 0 &&
          object.type !== 'fill-region' &&
          object.type !== 'text'
        )
          shapes.push(svgShape({ ...object, fill: null }));
        byLayer.set(object.layerId, shapes);
        continue;
      }
      let paint: string | undefined;
      if (object.fill?.gradient) {
        const id = `fill-gradient-${masks.length}`;
        masks.push(
          fillGradientSvgMarkup(
            id,
            { color: object.fill.color, gradient: object.fill.gradient },
            object,
          ),
        );
        paint = `url(#${id})`;
      }
      const shapes = byLayer.get(object.layerId) ?? [];
      shapes.push(
        regionIndex === 0
          ? svgShape(object, maskId, paint)
          : svgGeometry(
              object,
              `transform="${rectangleSvgTransform(object)}" fill="${paint ?? object.fill!.color}" fill-opacity="${object.fill!.opacity}" fill-rule="evenodd" stroke="none"${maskId ? ` mask="url(#${maskId})"` : ''}`,
            ),
      );
      if (regionIndex === 0 && maskId && object.type !== 'text')
        shapes.push(
          svgGeometry(
            object,
            `transform="${rectangleSvgTransform(object)}" fill="none"${strokeAttributes(object)}`,
          ),
        );
      byLayer.set(object.layerId, shapes);
    }
  }
  const groups = [...snapshot.layers]
    .reverse()
    .map((layer) => {
      const shapes = byLayer.get(layer.id) ?? [];
      return shapes.length
        ? `  <g data-layer="${escapeXml(layer.name)}">\n    ${shapes.join('\n    ')}\n  </g>`
        : '';
    })
    .filter(Boolean)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="${x} ${y} ${width} ${height}" fill="none" stroke="#000000" stroke-width="0.1">\n${masks.length ? `  <defs>${masks.join('')}</defs>\n` : ''}${groups}\n</svg>\n`;
}

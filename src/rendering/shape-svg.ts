// Renders editable primitives without using SVG as the geometry source.
import type { ShapeGeometry } from '../geometry/shape-geometry';
import { shapePath } from '../geometry/shape-geometry';
import { rectangleSvgTransform } from '../geometry/rectangle-transform';

/** Creates an SVG element from the stored shape and its exact affine transform. */
export function createShapeSvg(shape: ShapeGeometry): SVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const tag =
    shape.type === 'image'
      ? 'image'
      : shape.type === 'line'
        ? 'line'
        : shape.type === 'rectangle'
          ? 'rect'
          : shape.type === 'circle' || shape.type === 'ellipse'
            ? 'ellipse'
            : 'path';
  const element = window.document.createElementNS(ns, tag);
  updateShapeSvg(element, shape);
  return element;
}

/** Updates an existing shape element from document geometry without replacing the node. */
export function updateShapeSvg(
  element: SVGElement,
  shape: ShapeGeometry,
  previous?: ShapeGeometry,
): void {
  if (!previous || previous.stroke !== shape.stroke) {
    if (shape.stroke) {
      element.dataset.strokePattern = shape.stroke.pattern;
      element.style.setProperty(
        '--object-stroke-mm',
        String(shape.stroke.width),
      );
    } else {
      delete element.dataset.strokePattern;
      element.style.removeProperty('--object-stroke-mm');
    }
  }
  const tag = element.localName;
  if (tag === 'line') {
    if (!previous || shape.x !== previous.x)
      element.setAttribute('x1', String(shape.x));
    if (!previous || shape.y !== previous.y) {
      element.setAttribute('y1', String(shape.y));
      element.setAttribute('y2', String(shape.y));
    }
    if (!previous || shape.x !== previous.x || shape.width !== previous.width)
      element.setAttribute('x2', String(shape.x + shape.width));
  } else if (tag === 'rect' || tag === 'image') {
    for (const key of ['x', 'y', 'width', 'height'] as const)
      if (!previous || shape[key] !== previous[key])
        element.setAttribute(key, String(shape[key]));
    if (tag === 'image' && shape.image) {
      element.setAttribute('href', shape.image.data);
      element.setAttribute('preserveAspectRatio', 'none');
      element.setAttribute('opacity', String(shape.image.opacity));
      element.style.filter = `saturate(${shape.image.saturation})`;
    }
  } else if (tag === 'ellipse') {
    if (!previous || shape.x !== previous.x || shape.width !== previous.width)
      element.setAttribute('cx', String(shape.x + shape.width / 2));
    if (!previous || shape.y !== previous.y || shape.height !== previous.height)
      element.setAttribute('cy', String(shape.y + shape.height / 2));
    if (!previous || shape.width !== previous.width)
      element.setAttribute('rx', String(shape.width / 2));
    if (!previous || shape.height !== previous.height)
      element.setAttribute('ry', String(shape.height / 2));
  } else element.setAttribute('d', shapePath(shape));
  if (
    !previous ||
    shape.rotation !== previous.rotation ||
    shape.mirrored !== previous.mirrored ||
    (shape.shear ?? 0) !== (previous.shear ?? 0) ||
    shape.x !== previous.x ||
    shape.y !== previous.y ||
    shape.width !== previous.width ||
    shape.height !== previous.height
  )
    element.setAttribute('transform', rectangleSvgTransform(shape));
}

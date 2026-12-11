// Builds SVG masks from exact document outlines without changing their geometry.
import type { RectangleObject } from '../document/document';
import {
  inverseRectangleSvgTransform,
  rectangleSvgTransform,
} from '../geometry/rectangle-transform';
import { createShapeSvg } from './shape-svg';

/** Creates a luminance mask that excludes exact closed boundary shapes. */
export function createFillMask(
  id: string,
  shape: RectangleObject,
  exclusions: readonly RectangleObject[],
  inclusions: readonly RectangleObject[] = [],
  missingInclusion = false,
): SVGMaskElement {
  const ns = 'http://www.w3.org/2000/svg';
  const mask = document.createElementNS(ns, 'mask');
  mask.id = id;
  mask.setAttribute('maskUnits', 'userSpaceOnUse');
  mask.setAttribute('maskContentUnits', 'userSpaceOnUse');
  mask.setAttribute('style', 'mask-type:luminance');
  // Cover the target and its outline in its untransformed document frame.
  const margin = Math.max(shape.width, shape.height, 1);
  const x = shape.x - margin,
    y = shape.y - margin;
  const width = shape.width + margin * 2,
    height = shape.height + margin * 2;
  for (const [key, value] of Object.entries({ x, y, width, height }))
    mask.setAttribute(key, String(value));
  const background = document.createElementNS(ns, 'rect');
  for (const [key, value] of Object.entries({ x, y, width, height }))
    background.setAttribute(key, String(value));
  background.setAttribute('fill', missingInclusion ? 'black' : 'white');
  let container: SVGElement = mask;
  for (const [index, inclusion] of inclusions.entries()) {
    const clip = document.createElementNS(ns, 'clipPath');
    clip.id = `${id}-include-${index}`;
    clip.setAttribute('clipPathUnits', 'userSpaceOnUse');
    const boundary = createShapeSvg(inclusion);
    boundary.setAttribute(
      'transform',
      `${inverseRectangleSvgTransform(shape)} ${rectangleSvgTransform(inclusion)}`,
    );
    boundary.setAttribute('clip-rule', 'evenodd');
    clip.append(boundary);
    mask.append(clip);
    const group = document.createElementNS(ns, 'g');
    group.setAttribute('clip-path', `url(#${clip.id})`);
    container.append(group);
    container = group;
  }
  container.append(background);
  for (const exclusion of exclusions) {
    const hole = createShapeSvg(exclusion);
    hole.setAttribute(
      'transform',
      `${inverseRectangleSvgTransform(shape)} ${rectangleSvgTransform(exclusion)}`,
    );
    hole.setAttribute('fill', 'black');
    hole.setAttribute('fill-rule', 'evenodd');
    hole.setAttribute('stroke', 'none');
    mask.append(hole);
  }
  return mask;
}

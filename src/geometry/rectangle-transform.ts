// Provides exact rectangle transforms independently of the SVG view.
import type { RectangleBounds } from '../document/rectangle';
import type { WorldPoint } from '../rendering/viewport';

/** Distance from the rectangle to its rotation handle in CSS pixels. */
export const ROTATION_HANDLE_OFFSET = 28;

/** Rotates a point around a centre by degrees in document coordinates. */
export function rotatePoint(
  point: WorldPoint,
  centre: WorldPoint,
  degrees: number,
): WorldPoint {
  // An identity rotation must preserve stored coordinates without round-off.
  if (degrees === 0) return { ...point };
  const angle = (degrees * Math.PI) / 180;
  const x = point.x - centre.x,
    y = point.y - centre.y;
  return {
    x: centre.x + x * Math.cos(angle) - y * Math.sin(angle),
    y: centre.y + x * Math.sin(angle) + y * Math.cos(angle),
  };
}

/** Returns the rectangle centre in millimetres. */
export function rectangleCentre(rect: RectangleBounds): WorldPoint {
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}

/** Returns eight resize handles in clockwise order, followed by the rotation handle. */
export function rectangleHandles(
  rect: RectangleBounds,
  scale: number,
): WorldPoint[] {
  const { x, y, width, height, rotation } = rect;
  const centre = rectangleCentre(rect);
  return [
    [x, y],
    [x + width / 2, y],
    [x + width, y],
    [x + width, y + height / 2],
    [x + width, y + height],
    [x + width / 2, y + height],
    [x, y + height],
    [x, y + height / 2],
    [x + width / 2, y - ROTATION_HANDLE_OFFSET / scale],
  ].map(([px, py]) =>
    rotatePoint(
      { x: px + (rect.shear ?? 0) * (py - centre.y), y: py },
      centre,
      rotation,
    ),
  );
}

/** Chooses the visible box handles, avoiding overlaps on line-like frames. */
export function selectionHandleVisible(
  frame: RectangleBounds,
  index: number,
  scale: number,
): boolean {
  if (index === 8) return true;
  // Ignore sub-nanopixel trigonometric noise without changing document geometry.
  if (frame.width * scale < 1e-7) return index === 1 || index === 5;
  if (frame.height * scale < 1e-7) return index === 3 || index === 7;
  return true;
}

/** Returns an oriented selection frame enclosing all exact rectangle corners. */
export function groupBounds(
  rectangles: readonly RectangleBounds[],
  rotation = 0,
): RectangleBounds {
  const origin = { x: 0, y: 0 };
  const points = rectangles.flatMap((rect) =>
    [0, 2, 4, 6].map((index) =>
      rotatePoint(rectangleHandles(rect, 1)[index], origin, -rotation),
    ),
  );
  const xs = points.map((point) => point.x),
    ys = points.map((point) => point.y);
  const left = Math.min(...xs),
    right = Math.max(...xs),
    top = Math.min(...ys),
    bottom = Math.max(...ys);
  const centre = rotatePoint(
    { x: (left + right) / 2, y: (top + bottom) / 2 },
    origin,
    rotation,
  );
  return {
    x: centre.x - (right - left) / 2,
    y: centre.y - (bottom - top) / 2,
    width: right - left,
    height: bottom - top,
    rotation,
  };
}

/** Scales a group along its frame axes, retaining exact affine rectangle geometry. */
export function scaleGroup(
  rectangles: readonly RectangleBounds[],
  frame: RectangleBounds,
  handle: number,
  start: WorldPoint,
  point: WorldPoint,
  proportional = false,
): RectangleBounds[] {
  if (point.x === start.x && point.y === start.y)
    return rectangles.map((rect) => ({ ...rect }));
  const handles = rectangleHandles(frame, 1);
  const anchor = handles[(handle + 4) % 8];
  const original = rotatePoint(handles[handle], anchor, -frame.rotation);
  const current = rotatePoint(
    {
      x: handles[handle].x + point.x - start.x,
      y: handles[handle].y + point.y - start.y,
    },
    anchor,
    -frame.rotation,
  );
  const dx = original.x - anchor.x,
    dy = original.y - anchor.y;
  let sx = Math.abs(dx) > 1e-12 ? (current.x - anchor.x) / dx : 1;
  let sy = Math.abs(dy) > 1e-12 ? (current.y - anchor.y) / dy : 1;
  if (proportional) {
    const factor =
      Math.abs(dx) < 1e-12
        ? sy
        : Math.abs(dy) < 1e-12
          ? sx
          : ((current.x - anchor.x) * dx + (current.y - anchor.y) * dy) /
            (dx * dx + dy * dy);
    sx = factor;
    sy = factor;
  }
  sx = Math.max(0.000001, sx);
  sy = Math.max(0.000001, sy);
  /** Applies the frame-aligned linear scale to a vector. */
  function scaleVector(vector: WorldPoint): WorldPoint {
    const origin = { x: 0, y: 0 };
    const local = rotatePoint(vector, origin, -frame.rotation);
    return rotatePoint(
      { x: local.x * sx, y: local.y * sy },
      origin,
      frame.rotation,
    );
  }
  return rectangles.map((rect) => {
    const centre = rectangleCentre(rect);
    const offset = scaleVector({
      x: centre.x - anchor.x,
      y: centre.y - anchor.y,
    });
    const nextCentre = { x: anchor.x + offset.x, y: anchor.y + offset.y };
    if (sx === sy) {
      const width = rect.width * sx,
        height = rect.height * sy;
      return {
        ...rect,
        x: nextCentre.x - width / 2,
        y: nextCentre.y - height / 2,
        width,
        height,
      };
    }
    const angle = (rect.rotation * Math.PI) / 180;
    const ux = scaleVector({ x: Math.cos(angle), y: Math.sin(angle) });
    const uy = scaleVector({
      x: (rect.shear ?? 0) * Math.cos(angle) - Math.sin(angle),
      y: (rect.shear ?? 0) * Math.sin(angle) + Math.cos(angle),
    });
    const xScale = Math.hypot(ux.x, ux.y);
    const yScale = (ux.x * uy.y - ux.y * uy.x) / xScale;
    const shear = (ux.x * uy.x + ux.y * uy.y) / (xScale * yScale);
    const width = rect.width * xScale,
      height = rect.height * yScale;
    return {
      x: nextCentre.x - width / 2,
      y: nextCentre.y - height / 2,
      width,
      height,
      rotation: (Math.atan2(ux.y, ux.x) * 180) / Math.PI,
      shear,
    };
  });
}

/** Returns the SVG transform that maps an affine rectangle about its centre. */
export function rectangleSvgTransform(rect: RectangleBounds): string {
  const centre = rectangleCentre(rect);
  return `translate(${centre.x} ${centre.y}) rotate(${rect.rotation}) matrix(1 0 ${rect.shear ?? 0} 1 0 0) scale(${rect.mirrored ? -1 : 1} 1) translate(${-centre.x} ${-centre.y})`;
}

/** Inverts the exact affine frame for SVG masks in local document coordinates. */
export function inverseRectangleSvgTransform(rect: RectangleBounds): string {
  const centre = rectangleCentre(rect);
  return `translate(${centre.x} ${centre.y}) scale(${rect.mirrored ? -1 : 1} 1) matrix(1 0 ${-(rect.shear ?? 0)} 1 0 0) rotate(${-rect.rotation}) translate(${-centre.x} ${-centre.y})`;
}

/** Reflects an affine frame across a world-axis line through the selection centre. */
export function flipRectangle(
  rect: RectangleBounds,
  centre: WorldPoint,
  axis: 'horizontal' | 'vertical',
): RectangleBounds {
  const oldCentre = rectangleCentre(rect);
  const x = axis === 'horizontal' ? 2 * centre.x - oldCentre.x : oldCentre.x;
  const y = axis === 'vertical' ? 2 * centre.y - oldCentre.y : oldCentre.y;
  return {
    ...rect,
    x: x - rect.width / 2,
    y: y - rect.height / 2,
    rotation: axis === 'horizontal' ? -rect.rotation : 180 - rect.rotation,
    shear: -(rect.shear ?? 0),
    mirrored: !rect.mirrored,
  };
}

/** Rotates each rectangle and its centre around the selection centre. */
export function rotateGroup(
  rectangles: readonly RectangleBounds[],
  centre: WorldPoint,
  degrees: number,
): RectangleBounds[] {
  return rectangles.map((rect) => {
    const currentCentre = rectangleCentre(rect);
    // Rotating about the object centre does not need coordinate arithmetic.
    if (currentCentre.x === centre.x && currentCentre.y === centre.y)
      return { ...rect, rotation: rect.rotation + degrees };
    const nextCentre = rotatePoint(currentCentre, centre, degrees);
    return {
      ...rect,
      x: nextCentre.x - rect.width / 2,
      y: nextCentre.y - rect.height / 2,
      rotation: rect.rotation + degrees,
    };
  });
}

/** Resizes about the opposite handle, keeping rectangle axes and rotation fixed. */
export function resizeRectangle(
  rect: RectangleBounds,
  handle: number,
  point: WorldPoint,
): RectangleBounds {
  const centre = rectangleCentre(rect);
  const local = rotatePoint(point, centre, -rect.rotation);
  const horizontal = [-1, 0, 1, 1, 1, 0, -1, -1][handle];
  const vertical = [-1, -1, -1, 0, 1, 1, 1, 0][handle];
  const fixedX = horizontal < 0 ? rect.x + rect.width : rect.x;
  const fixedY = vertical < 0 ? rect.y + rect.height : rect.y;
  const left = horizontal ? Math.min(fixedX, local.x) : rect.x;
  const right = horizontal ? Math.max(fixedX, local.x) : rect.x + rect.width;
  const top = vertical ? Math.min(fixedY, local.y) : rect.y;
  const bottom = vertical ? Math.max(fixedY, local.y) : rect.y + rect.height;
  const width = Math.max(right - left, 0.000001),
    height = Math.max(bottom - top, 0.000001);
  const newCentre = rotatePoint(
    { x: (left + right) / 2, y: (top + bottom) / 2 },
    centre,
    rect.rotation,
  );
  return {
    x: newCentre.x - width / 2,
    y: newCentre.y - height / 2,
    width,
    height,
    rotation: rect.rotation,
  };
}

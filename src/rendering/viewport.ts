// Defines DOM-independent viewport math for document and canvas coordinates.

/** A position in document space, measured in millimetres. */
export interface WorldPoint {
  readonly x: number;
  readonly y: number;
}

/** A position relative to the canvas's top-left corner, measured in CSS pixels. */
export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

/** Viewport origin in millimetres and display scale in CSS pixels per millimetre. */
export interface Viewport {
  readonly originX: number;
  readonly originY: number;
  readonly scale: number;
}

/** At 100% one document millimetre occupies ten CSS pixels, independent of device pixels. */
export const BASE_VIEWPORT_SCALE = 10;

/** Default zoom range. Fitting a large work area may temporarily lower the minimum. */
export const MIN_VIEWPORT_SCALE = BASE_VIEWPORT_SCALE * 0.1;
export const MAX_VIEWPORT_SCALE = BASE_VIEWPORT_SCALE * 20;

/** Converts document millimetres to canvas-relative CSS pixels. */
export function worldToScreen(
  point: WorldPoint,
  viewport: Viewport,
): ScreenPoint {
  return {
    x: (point.x - viewport.originX) * viewport.scale,
    y: (point.y - viewport.originY) * viewport.scale,
  };
}

/** Converts canvas-relative CSS pixels to document millimetres. */
export function screenToWorld(
  point: ScreenPoint,
  viewport: Viewport,
): WorldPoint {
  return {
    x: viewport.originX + point.x / viewport.scale,
    y: viewport.originY + point.y / viewport.scale,
  };
}

/** Moves the displayed content by a delta in CSS pixels. */
export function panViewport(viewport: Viewport, delta: ScreenPoint): Viewport {
  return {
    ...viewport,
    originX: viewport.originX - delta.x / viewport.scale,
    originY: viewport.originY - delta.y / viewport.scale,
  };
}

/** Changes scale while keeping the world point under the canvas-relative anchor fixed. */
export function zoomViewportAt(
  viewport: Viewport,
  anchor: ScreenPoint,
  requestedScale: number,
  minimumScale = MIN_VIEWPORT_SCALE,
): Viewport {
  const scale = Math.min(
    MAX_VIEWPORT_SCALE,
    Math.max(minimumScale, requestedScale),
  );
  const world = screenToWorld(anchor, viewport);
  return {
    originX: world.x - anchor.x / scale,
    originY: world.y - anchor.y / scale,
    scale,
  };
}

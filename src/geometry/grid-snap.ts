// Snaps document-space points to the chosen grid independently of the DOM.
import type { GridSettings } from '../app/grid-settings';
import { nearestGridPoint } from './grid-geometry';
import type { WorldPoint } from '../rendering/viewport';

/** Finds the nearest grid vertex within eight CSS pixels. */
export function snapToGrid(
  point: WorldPoint,
  settings: GridSettings,
  scale: number,
): WorldPoint | undefined {
  if (
    !settings.snapEnabled ||
    !Number.isFinite(point.x) ||
    !Number.isFinite(point.y) ||
    !Number.isFinite(scale) ||
    scale <= 0
  )
    return;
  const { x, y } = nearestGridPoint(
    point,
    settings.appearance,
    settings.spacing,
  );
  if (Math.hypot(x - point.x, y - point.y) * scale > 8) return;
  return { x, y };
}

// Stores the selection bar's user-chosen viewport position independently of documents.
import type { ScreenPoint } from '../rendering/viewport';

const STORAGE_KEY = '2d-design-selection-bar-position';
let loaded = false;
let current: ScreenPoint | undefined;
const listeners = new Set<(point: ScreenPoint | undefined) => void>();

/** Reads a valid position in screen pixels, or falls back to automatic placement. */
export function loadSelectionBarPosition(): ScreenPoint | undefined {
  if (loaded) return current;
  loaded = true;
  try {
    const point = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (point && Number.isFinite(point.x) && Number.isFinite(point.y))
      current = { x: point.x, y: point.y };
  } catch {
    // Storage can be unavailable or contain data from an older version.
  }
  return current;
}

/** Saves a chosen position, or clears it when a move is cancelled. */
export function saveSelectionBarPosition(point: ScreenPoint | undefined): void {
  current = point;
  loaded = true;
  try {
    if (point) localStorage.setItem(STORAGE_KEY, JSON.stringify(point));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // The bar remains movable for this session when storage is unavailable.
  }
  listeners.forEach((listener) => listener(point));
}

/** Keeps positions consistent between open documents in the same editor. */
export function subscribeSelectionBarPosition(
  listener: (point: ScreenPoint | undefined) => void,
): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

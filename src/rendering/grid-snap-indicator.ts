// Provides shared object/grid snapping and non-exported workspace feedback.
import type { GridSettingsState } from '../app/grid-settings';
import type { DesignDocument } from '../document/document';
import { snapToGrid } from '../geometry/grid-snap';
import {
  createObjectSnapIndex,
  chooseSnap,
  type SnapCandidate,
} from '../geometry/object-snap';
import type { CanvasNavigation } from './navigation';
import type { WorldPoint } from './viewport';

/** Gesture context identifies excluded moving objects and an established segment start. */
export interface SnapContext {
  readonly start?: WorldPoint;
  readonly excluded?: ReadonlySet<string>;
}
/** Shared snapping service for drawing and transformation gestures. */
export interface GridSnapIndicator {
  enabled(): boolean;
  snap(
    point: WorldPoint,
    accepts?: (candidate: WorldPoint) => boolean,
    context?: SnapContext,
  ): WorldPoint;
  clear(): void;
}
/** Creates a screen-sized marker outside artwork and chooses the closest valid snap. */
export function createGridSnapIndicator(
  svg: SVGSVGElement,
  settings: GridSettingsState,
  document: DesignDocument,
  navigation: CanvasNavigation,
  signal: AbortSignal,
  showIndicator: () => boolean = () => true,
): GridSnapIndicator {
  const ns = 'http://www.w3.org/2000/svg';
  const overlay = window.document.createElementNS(ns, 'g');
  overlay.setAttribute('aria-hidden', 'true');
  overlay.setAttribute('pointer-events', 'none');
  overlay.setAttribute('display', 'none');
  const marker = window.document.createElementNS(ns, 'circle');
  marker.classList.add('grid-snap-indicator');
  const label = window.document.createElementNS(ns, 'text');
  label.classList.add('snap-indicator-label');
  overlay.append(marker, label);
  svg.append(overlay);
  const index = createObjectSnapIndex(document);
  const empty = new Set<string>();
  /** Hides temporary feedback. */
  function clear(): void {
    overlay.setAttribute('display', 'none');
    index.resetGesture();
  }
  /** Reports whether either independently configured snapping mode is enabled. */
  function enabled(): boolean {
    return settings.get().snapEnabled || settings.getObjectSnap().enabled;
  }
  /** Picks the closest candidate; exact ties use SNAP_TYPES order, then Grid. */
  function snap(
    point: WorldPoint,
    accepts?: (candidate: WorldPoint) => boolean,
    context?: SnapContext,
  ): WorldPoint {
    const scale = navigation.getViewport().scale;
    const preference = settings.getObjectSnap();
    const candidates: SnapCandidate[] = preference.enabled
      ? index.query(
          point,
          preference.radius / scale,
          context?.excluded ?? empty,
          preference.types,
          context?.start,
        )
      : [];
    const grid = snapToGrid(point, settings.get(), scale);
    if (grid) candidates.push({ type: 'grid', point: grid });
    const best = chooseSnap(point, scale, candidates, accepts);
    if (!best) {
      overlay.setAttribute('display', 'none');
      return point;
    }
    // Suppressing feedback does not change the stored snap settings or result.
    if (!showIndicator()) {
      overlay.setAttribute('display', 'none');
      return best.point;
    }
    marker.setAttribute('cx', String(best.point.x));
    marker.setAttribute('cy', String(best.point.y));
    marker.setAttribute('r', String(3.5 / scale));
    label.setAttribute('x', String(best.point.x + 7 / scale));
    label.setAttribute('y', String(best.point.y - 7 / scale));
    label.setAttribute('font-size', String(11 / scale));
    label.textContent =
      best.type === 'insertion'
        ? 'Insertion point'
        : best.type.charAt(0).toUpperCase() + best.type.slice(1);
    overlay.removeAttribute('display');
    return best.point;
  }
  const unsubscribe = settings.subscribe(clear);
  signal.addEventListener(
    'abort',
    () => {
      unsubscribe();
      index.dispose();
    },
    { once: true },
  );
  svg.addEventListener('pointerleave', clear, { signal });
  return { enabled, snap, clear };
}

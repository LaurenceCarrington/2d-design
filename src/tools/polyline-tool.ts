// Handles click-by-click creation of open polylines and interpolating splines in millimetres.
import { splineGeometry } from '../geometry/spline';
import { shapePath } from '../geometry/shape-geometry';
import type { KeyboardControls } from '../app/keyboard-controls';
import type { SelectionState } from '../app/selection-state';
import type { ToolState } from '../app/tool-state';
import type { DesignDocument, DocumentPoint } from '../document/document';
import type { CanvasNavigation } from '../rendering/navigation';
import { screenToWorld } from '../rendering/viewport';
import type { GridSnapIndicator } from '../rendering/grid-snap-indicator';

/** Installs the point-by-point drawing tools and returns pending-gesture cleanup functions. */
export function enablePolylineTool(
  svg: SVGSVGElement,
  document: DesignDocument,
  navigation: CanvasNavigation,
  keyboard: KeyboardControls,
  tools: ToolState,
  selection: SelectionState,
  snapping: GridSnapIndicator,
  signal: AbortSignal,
): { cancel: () => void; pause: () => void } {
  const preview = window.document.createElementNS(
    'http://www.w3.org/2000/svg',
    'path',
  );
  preview.classList.add('polyline-preview');
  preview.setAttribute('display', 'none');
  svg.append(preview);
  let vertices: DocumentPoint[] = [];
  let pointer: DocumentPoint | undefined;
  let shift = false;

  let mode = tools.getActive();
  /** Both tools share fit-point placement, snapping, navigation and completion. */
  function isDrawing() {
    return mode === 'polyline' || mode === 'spline';
  }
  /** Converts a client-pixel position into document millimetres. */
  function point(event: MouseEvent): DocumentPoint {
    const bounds = svg.getBoundingClientRect();
    return screenToWorld(
      { x: event.clientX - bounds.left, y: event.clientY - bounds.top },
      navigation.getViewport(),
    );
  }
  /** Constrains the next segment to 45-degree angles when Shift is held. */
  function endpoint(
    target: DocumentPoint,
    constrained: boolean,
  ): DocumentPoint {
    const start = vertices.at(-1);
    target = snapping.snap(
      target,
      (candidate) => {
        if (!start || !constrained) return true;
        const angle = Math.atan2(candidate.y - start.y, candidate.x - start.x);
        const nearest = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
        return (
          Math.abs(Math.sin(angle - nearest)) *
            Math.hypot(candidate.x - start.x, candidate.y - start.y) *
            navigation.getViewport().scale <
          1e-6
        );
      },
      { start },
    );
    if (!start || !constrained) return target;
    const dx = target.x - start.x,
      dy = target.y - start.y;
    const length = Math.hypot(dx, dy),
      angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
    return {
      x: start.x + Math.cos(angle) * length,
      y: start.y + Math.sin(angle) * length,
    };
  }
  /** Draws the pending open path without adding it to the document. */
  function render(): void {
    if (!vertices.length) {
      preview.setAttribute('display', 'none');
      return;
    }
    const points = pointer ? [...vertices, endpoint(pointer, shift)] : vertices;
    const spline = mode === 'spline' && splineGeometry(points);
    preview.setAttribute(
      'd',
      spline
        ? shapePath(spline)
        : points.map((p, i) => `${i ? 'L' : 'M'} ${p.x} ${p.y}`).join(' '),
    );
    preview.removeAttribute('display');
  }
  /** Discards all pending points. */
  function cancel(): void {
    snapping.clear();
    vertices = [];
    pointer = undefined;
    shift = false;
    render();
  }
  /** Clears the moving segment while the viewport is being navigated. */
  function pause(): void {
    snapping.clear();
    pointer = undefined;
    render();
  }
  /** Commits an open path with at least two distinct vertices as one edit. */
  function finish(): void {
    if (vertices.length < 2) return;
    const id =
      mode === 'spline'
        ? document.addSpline(vertices)
        : document.canEditLayer(document.activeLayerId)
          ? document.addPolyline(vertices)
          : undefined;
    cancel();
    if (id) selection.setSelectedId(id);
  }
  svg.addEventListener(
    'pointerdown',
    (event) => {
      if (
        !isDrawing() ||
        !document.canEditLayer(document.activeLayerId) ||
        event.button !== 0 ||
        !event.isPrimary ||
        keyboard.isSpaceHeld()
      )
        return;
      event.preventDefault();
      if (event.detail > 1) return;
      svg.focus();
      const next = endpoint(point(event), event.shiftKey);
      const last = vertices.at(-1);
      if (!last || next.x !== last.x || next.y !== last.y) vertices.push(next);
      pointer = next;
      shift = event.shiftKey;
      render();
    },
    { signal },
  );
  svg.addEventListener(
    'pointermove',
    (event) => {
      if (!isDrawing() || !vertices.length || keyboard.isSpaceHeld()) return;
      pointer = point(event);
      shift = event.shiftKey;
      render();
    },
    { signal },
  );
  svg.addEventListener(
    'dblclick',
    (event) => {
      if (!isDrawing() || event.button !== 0 || keyboard.isSpaceHeld()) return;
      event.preventDefault();
      finish();
    },
    { signal },
  );
  svg.addEventListener('pointercancel', cancel, { signal });
  const unsubscribe = [
    keyboard.onShiftChange((held) => {
      shift = held;
      render();
    }),
    keyboard.onSpaceChange((held) => {
      if (held) pause();
    }),
    keyboard.onFocusLost(cancel),
    tools.subscribe((next) => {
      if (next !== mode) cancel();
      mode = next;
    }),
    keyboard.registerCommand('Enter', () => {
      if (!isDrawing() || !vertices.length) return false;
      finish();
      return true;
    }),
    keyboard.registerCommand('Escape', () => {
      if (!isDrawing()) return false;
      if (vertices.length) cancel();
      else tools.setActive('select');
      return true;
    }),
  ];
  signal.addEventListener(
    'abort',
    () => {
      cancel();
      unsubscribe.forEach((remove) => remove());
    },
    { once: true },
  );
  return { cancel, pause };
}

// Handles repeat drawing of editable shapes independently of the document view.
import type { KeyboardControls } from '../app/keyboard-controls';
import type { SelectionState } from '../app/selection-state';
import { isMeasurement, type ToolState } from '../app/tool-state';
import type { DesignDocument, ShapeType } from '../document/document';
import { dragBounds } from '../geometry/drag-bounds';
import {
  lineFromPoints,
  lineSelectionHandles,
} from '../geometry/line-geometry';
import type { ShapeGeometry } from '../geometry/shape-geometry';
import type { CanvasNavigation } from '../rendering/navigation';
import { screenToWorld, type WorldPoint } from '../rendering/viewport';
import { createShapeSvg } from '../rendering/shape-svg';
import type { GridSnapIndicator } from '../rendering/grid-snap-indicator';

/** Installs repeat shape drawing and returns a gesture cancellation function. */
export function enableRectangleTool(
  svg: SVGSVGElement,
  document: DesignDocument,
  navigation: CanvasNavigation,
  keyboard: KeyboardControls,
  tools: ToolState,
  selection: SelectionState,
  snapping: GridSnapIndicator,
  signal: AbortSignal,
): () => void {
  const preview = window.document.createElementNS(
    'http://www.w3.org/2000/svg',
    'rect',
  );
  preview.classList.add('rectangle-preview');
  preview.setAttribute('display', 'none');
  svg.append(preview);
  const otherPreview = window.document.createElementNS(
    'http://www.w3.org/2000/svg',
    'g',
  );
  otherPreview.classList.add('shape-preview');
  svg.append(otherPreview);
  let hasOtherPreview = false;
  let gesture:
    | {
        pointerId: number;
        type: ShapeType;
        start: WorldPoint;
        startClient: WorldPoint;
        current: WorldPoint;
        square: boolean;
      }
    | undefined;

  /** Converts client CSS pixels to document millimetres. */
  function point(event: PointerEvent): WorldPoint {
    const bounds = svg.getBoundingClientRect();
    return screenToWorld(
      { x: event.clientX - bounds.left, y: event.clientY - bounds.top },
      navigation.getViewport(),
    );
  }
  /** Computes the identical primitive for both preview and commit. */
  function geometry(): ShapeGeometry | undefined {
    if (!gesture) return;
    const { type, start, square } = gesture;
    // Keep constraints exact; accept a grid point only if the actual endpoint can reach it.
    const current = snapping.snap(
      gesture.current,
      (candidate) => {
        if (!square) return true;
        if (type === 'line') {
          const end = lineSelectionHandles(
            lineFromPoints(start, candidate, true),
            1,
          )[1];
          return (
            Math.hypot(end.x - candidate.x, end.y - candidate.y) *
              navigation.getViewport().scale <
            1e-6
          );
        }
        if (type === 'rectangle' || type === 'ellipse')
          return (
            Math.abs(
              Math.abs(candidate.x - start.x) - Math.abs(candidate.y - start.y),
            ) *
              navigation.getViewport().scale <
            1e-6
          );
        return true;
      },
      type === 'line' ? { start } : undefined,
    );
    if (type === 'line')
      return { type, ...lineFromPoints(start, current, square) };
    if (type === 'circle' || type === 'polygon' || type === 'star') {
      const end = current;
      const dx = end.x - start.x,
        dy = end.y - start.y,
        radius = Math.hypot(dx, dy);
      return {
        type,
        x: start.x - radius,
        y: start.y - radius,
        width: radius * 2,
        height: radius * 2,
        rotation: type === 'circle' ? 0 : (Math.atan2(dy, dx) * 180) / Math.PI,
        ...(type === 'polygon' || type === 'star'
          ? { count: tools.getShapeCount(type) }
          : {}),
      };
    }
    return { ...dragBounds(start, current, square), type };
  }
  /** Shows the same full-precision geometry that release will commit. */
  function renderPreview(): void {
    const shape = geometry();
    if (
      !shape ||
      shape.width <= 0 ||
      (shape.type !== 'line' && shape.height <= 0)
    ) {
      preview.setAttribute('display', 'none');
      if (hasOtherPreview) {
        otherPreview.replaceChildren();
        hasOtherPreview = false;
      }
    } else if (shape.type === 'rectangle') {
      for (const key of ['x', 'y', 'width', 'height'] as const)
        preview.setAttribute(key, String(shape[key]));
      preview.removeAttribute('display');
    } else {
      otherPreview.replaceChildren(createShapeSvg(shape));
      hasOtherPreview = true;
    }
  }
  /** Discards the preview and releases any captured pointer. */
  function cancel(): void {
    const pointerId = gesture?.pointerId;
    gesture = undefined;
    snapping.clear();
    preview.setAttribute('display', 'none');
    if (hasOtherPreview) {
      otherPreview.replaceChildren();
      hasOtherPreview = false;
    }
    if (pointerId !== undefined && svg.hasPointerCapture(pointerId))
      svg.releasePointerCapture(pointerId);
  }
  svg.addEventListener(
    'pointerdown',
    (event) => {
      const type = tools.getActive();
      if (
        !type ||
        isMeasurement(type) ||
        type === 'select' ||
        type === 'node-edit' ||
        type === 'click-contour' ||
        type === 'line-delete' ||
        type === 'delete-fill' ||
        type === 'dissect' ||
        type === 'text' ||
        type === 'fill-colour' ||
        type === 'fill-pattern' ||
        type === 'fill-gradient' ||
        type === 'polyline' ||
        type === 'spline' ||
        type === 'freehand' ||
        type === 'arc-centre' ||
        type === 'arc-three-point' ||
        type === 'arc-endpoints' ||
        !document.canEditLayer(document.activeLayerId) ||
        gesture ||
        event.button !== 0 ||
        !event.isPrimary ||
        keyboard.isSpaceHeld()
      )
        return;
      event.preventDefault();
      svg.focus();
      const start = snapping.snap(point(event));
      gesture = {
        pointerId: event.pointerId,
        type,
        start,
        current: start,
        square: event.shiftKey,
        startClient: { x: event.clientX, y: event.clientY },
      };
      svg.setPointerCapture(event.pointerId);
    },
    { signal },
  );
  svg.addEventListener(
    'pointermove',
    (event) => {
      if (!gesture || gesture.pointerId !== event.pointerId) return;
      gesture.current = point(event);
      gesture.square = event.shiftKey;
      renderPreview();
    },
    { signal },
  );
  svg.addEventListener(
    'pointerup',
    (event) => {
      if (!gesture || gesture.pointerId !== event.pointerId) return;
      gesture.current = point(event);
      gesture.square = event.shiftKey;
      const shape = geometry();
      const distance = Math.hypot(
        event.clientX - gesture.startClient.x,
        event.clientY - gesture.startClient.y,
      );
      cancel();
      if (
        shape &&
        distance >= 3 &&
        shape.width > 0 &&
        (shape.type === 'line' || shape.height > 0)
      ) {
        const { type, count, ...bounds } = shape;
        selection.setSelectedId(document.addShape(type, bounds, count));
      }
    },
    { signal },
  );
  /** Cancels only a gesture belonging to the interrupted pointer. */
  function cancelPointer(event: PointerEvent): void {
    if (gesture?.pointerId === event.pointerId) cancel();
  }
  /** Changes the active polygon's sides or star's points within supported limits. */
  function changeCount(event: KeyboardEvent, amount: number): boolean {
    const mode = tools.getActive();
    if (
      (mode !== 'polygon' && mode !== 'star') ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    )
      return false;
    const count = tools.getShapeCount(mode);
    tools.setShapeCount(mode, Math.max(3, Math.min(64, count + amount)));
    return true;
  }
  svg.addEventListener('pointercancel', cancelPointer, { signal });
  svg.addEventListener('lostpointercapture', cancelPointer, { signal });
  const unsubscribers = [
    keyboard.onShiftChange((held) => {
      if (gesture) {
        gesture.square = held;
        renderPreview();
      }
    }),
    keyboard.onSpaceChange((held) => {
      if (held) cancel();
    }),
    keyboard.onFocusLost(cancel),
    tools.subscribe((mode) => {
      if (gesture && mode !== gesture.type) cancel();
      else if (gesture) renderPreview();
    }),
    keyboard.registerCommand('ArrowUp', (event) => changeCount(event, 1), {
      allowRepeat: true,
    }),
    keyboard.registerCommand('ArrowDown', (event) => changeCount(event, -1), {
      allowRepeat: true,
    }),
    keyboard.registerCommand('Escape', () => {
      if (
        !tools.getActive() ||
        isMeasurement(tools.getActive()) ||
        tools.getActive() === 'select' ||
        tools.getActive() === 'node-edit' ||
        tools.getActive() === 'line-delete' ||
        tools.getActive() === 'delete-fill' ||
        tools.getActive() === 'dissect' ||
        tools.getActive() === 'polyline' ||
        tools.getActive() === 'spline' ||
        tools.getActive() === 'freehand' ||
        tools.getActive() === 'arc-centre' ||
        tools.getActive() === 'arc-three-point' ||
        tools.getActive() === 'arc-endpoints'
      )
        return false;
      if (gesture) cancel();
      else tools.setActive('select');
      return true;
    }),
  ];
  signal.addEventListener(
    'abort',
    () => {
      cancel();
      unsubscribers.forEach((unsubscribe) => unsubscribe());
    },
    { once: true },
  );
  return cancel;
}

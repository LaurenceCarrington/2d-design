// Pick snapped points for non-destructive dimension checks in the current workspace.
import type { DesignDocument } from '../document/document';
import { createHoverMeasureOverlay } from '../rendering/hover-measure-overlay';
import type { KeyboardControls } from '../app/keyboard-controls';
import { isMeasurement, type ToolState } from '../app/tool-state';
import type { GridSnapIndicator } from '../rendering/grid-snap-indicator';
import { createMeasurementOverlay } from '../rendering/measurement-overlay';
import type { CanvasNavigation } from '../rendering/navigation';
import { screenToWorld, type WorldPoint } from '../rendering/viewport';

export function enableMeasurementTool(
  svg: SVGSVGElement,
  design: DesignDocument,
  navigation: CanvasNavigation,
  keyboard: KeyboardControls,
  tools: ToolState,
  snapping: GridSnapIndicator,
  signal: AbortSignal,
) {
  const hover = createHoverMeasureOverlay(svg, design, signal);
  svg.addEventListener('pointerleave', hover.clear, { signal });
  svg.addEventListener('pointercancel', hover.clear, { signal });
  const overlay = createMeasurementOverlay(svg);
  let points: WorldPoint[] = [];
  let preview: WorldPoint | undefined;
  let drag: { id: number; x: number; y: number } | undefined;

  function complete() {
    return points.length === (tools.getActive() === 'measure-angle' ? 3 : 2);
  }

  function render() {
    const mode = tools.getActive();
    if (!isMeasurement(mode) || !points.length) return overlay.clear();
    overlay.render(
      mode,
      preview ? [...points, preview] : points,
      navigation.getViewport(),
    );
  }

  function release() {
    const id = drag?.id;
    drag = undefined;
    if (id !== undefined && svg.hasPointerCapture(id))
      svg.releasePointerCapture(id);
  }

  function cancel() {
    hover.clear();
    release();
    points = [];
    preview = undefined;
    overlay.clear();
  }

  function snap(event: PointerEvent) {
    const bounds = svg.getBoundingClientRect();
    const point = screenToWorld(
      { x: event.clientX - bounds.left, y: event.clientY - bounds.top },
      navigation.getViewport(),
    );
    return snapping.snap(point, undefined, { start: points.at(-1) });
  }

  function accept(point: WorldPoint) {
    const previous = points.at(-1);
    if (previous && previous.x === point.x && previous.y === point.y) return;
    points.push(point);
    preview = undefined;
    if (complete()) snapping.clear();
    render();
  }

  svg.addEventListener(
    'pointerdown',
    (event) => {
      const mode = tools.getActive();
      if (
        !isMeasurement(mode) ||
        event.button !== 0 ||
        !event.isPrimary ||
        keyboard.isSpaceHeld()
      )
        return;
      event.preventDefault();
      svg.focus({ preventScroll: true });
      if (mode === 'measure-hover')
        return hover.show(event, navigation.getViewport());
      if (complete()) cancel();
      accept(snap(event));
      if (points.length === 1 && mode !== 'measure-angle') {
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
        svg.setPointerCapture(event.pointerId);
      }
    },
    { signal },
  );

  svg.addEventListener(
    'pointermove',
    (event) => {
      if (
        !isMeasurement(tools.getActive()) ||
        !event.isPrimary ||
        keyboard.isSpaceHeld() ||
        (event.buttons && !drag)
      )
        return;
      if (tools.getActive() === 'measure-hover')
        return hover.show(event, navigation.getViewport());
      const point = snap(event);
      if (points.length && !complete()) {
        preview = point;
        render();
      }
    },
    { signal },
  );

  svg.addEventListener(
    'pointerup',
    (event) => {
      if (drag?.id !== event.pointerId) return;
      const moved =
        Math.hypot(event.clientX - drag.x, event.clientY - drag.y) >= 4;
      release();
      if (moved) accept(snap(event));
    },
    { signal },
  );
  svg.addEventListener(
    'pointercancel',
    (event) => {
      if (drag?.id === event.pointerId) cancel();
    },
    { signal },
  );

  function pause() {
    hover.clear();
    release();
    preview = undefined;
    if (points.length) render();
  }
  const cleanups = [
    tools.subscribe(cancel),
    navigation.subscribe(() => {
      if (tools.getActive() === 'measure-hover')
        hover.refresh(navigation.getViewport());
      else pause();
    }),
    keyboard.onSpaceChange((held) => {
      if (held) pause();
    }),
    keyboard.onFocusLost(pause),
    keyboard.registerCommand('Escape', () => {
      if (!isMeasurement(tools.getActive())) return false;
      if (points.length) {
        cancel();
        snapping.clear();
      } else tools.setActive('select');
      return true;
    }),
  ];
  signal.addEventListener(
    'abort',
    () => {
      cancel();
      cleanups.forEach((remove) => remove());
    },
    { once: true },
  );
  return cancel;
}

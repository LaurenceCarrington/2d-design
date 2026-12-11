// Handles centre-drag, three-point, and start–end arc creation in millimetres.
import type { KeyboardControls } from '../app/keyboard-controls';
import type { SelectionState } from '../app/selection-state';
import type { ArcToolMode, ToolState } from '../app/tool-state';
import type { DesignDocument, DocumentPoint } from '../document/document';
import {
  centreArc,
  endpointArc,
  threePointArc,
} from '../geometry/arc-geometry';
import type { ShapeGeometry } from '../geometry/shape-geometry';
import type { CanvasNavigation } from '../rendering/navigation';
import { screenToWorld } from '../rendering/viewport';
import { createShapeSvg } from '../rendering/shape-svg';
import type { GridSnapIndicator } from '../rendering/grid-snap-indicator';

/** Installs the three arc gestures, retaining their preview outside document state. */
export function enableArcTool(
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
    'g',
  );
  preview.classList.add('shape-preview');
  svg.append(preview);
  let points: DocumentPoint[] = [];
  let pointer: DocumentPoint | undefined;
  let rawPointer: DocumentPoint | undefined;
  let shift = false;
  let drag: { id: number; x: number; y: number } | undefined;
  let modeAtStart: ArcToolMode | undefined;

  /** Recognizes only the three arc tool modes. */
  function active(
    mode: ReturnType<ToolState['getActive']>,
  ): mode is ArcToolMode {
    return (
      mode === 'arc-centre' ||
      mode === 'arc-endpoints' ||
      mode === 'arc-three-point'
    );
  }
  /** Converts client pixels to document millimetres. */
  function point(event: PointerEvent): DocumentPoint {
    const bounds = svg.getBoundingClientRect();
    rawPointer = screenToWorld(
      { x: event.clientX - bounds.left, y: event.clientY - bounds.top },
      navigation.getViewport(),
    );
    return snapPoint(rawPointer, event.shiftKey);
  }
  /** Keeps centre-arc angle constraints exact when accepting a grid point. */
  function snapPoint(
    world: DocumentPoint,
    constrained: boolean,
  ): DocumentPoint {
    return snapping.snap(world, (candidate) => {
      if (tools.getActive() === 'arc-endpoints' && points.length === 2) {
        const arc = endpointArc(points[0], points[1], candidate, constrained);
        if (!arc || arc.arcStart === undefined || arc.arcSweep === undefined)
          return false;
        const cx = arc.x + arc.width / 2,
          cy = arc.y + arc.height / 2;
        const radius = arc.width / 2;
        if (
          Math.abs(Math.hypot(candidate.x - cx, candidate.y - cy) - radius) *
            navigation.getViewport().scale >=
          1e-6
        )
          return false;
        const angle =
          (Math.atan2(candidate.y - cy, candidate.x - cx) * 180) / Math.PI;
        const sign = Math.sign(arc.arcSweep);
        const span = (((sign * (angle - arc.arcStart)) % 360) + 360) % 360;
        return span <= Math.abs(arc.arcSweep) + 1e-8;
      }
      if (tools.getActive() !== 'arc-centre' || !constrained || !points.length)
        return true;
      const dx = candidate.x - points[0].x,
        dy = candidate.y - points[0].y;
      const angle = Math.atan2(dy, dx);
      const nearest = Math.round(angle / (Math.PI / 12)) * (Math.PI / 12);
      return (
        Math.abs(Math.sin(angle - nearest)) *
          Math.hypot(dx, dy) *
          navigation.getViewport().scale <
        1e-6
      );
    });
  }
  /** Derives the exact same geometry for the preview and completed arc. */
  function geometry(): ShapeGeometry | undefined {
    const mode = tools.getActive();
    if (!pointer || !points.length) return;
    if (mode === 'arc-centre') return centreArc(points[0], pointer, shift);
    if (points.length !== 2) return;
    if (mode === 'arc-three-point')
      return threePointArc(points[0], points[1], pointer);
    if (mode === 'arc-endpoints')
      return endpointArc(points[0], points[1], pointer, shift);
    return;
  }
  /** Draws an arc preview or a temporary guide between chosen points. */
  function render(): void {
    const shape = geometry();
    if (shape) {
      preview.replaceChildren(createShapeSvg(shape));
      return;
    }
    const guide = pointer && points.length ? [...points, pointer] : points;
    if (guide.length < 2) {
      preview.replaceChildren();
      return;
    }
    const path = window.document.createElementNS(
      'http://www.w3.org/2000/svg',
      'path',
    );
    path.setAttribute(
      'd',
      guide.map((p, i) => `${i ? 'L' : 'M'} ${p.x} ${p.y}`).join(' '),
    );
    preview.replaceChildren(path);
  }
  /** Discards pending geometry and releases centre-drag capture. */
  function cancel(): void {
    snapping.clear();
    const id = drag?.id;
    drag = undefined;
    points = [];
    pointer = undefined;
    rawPointer = undefined;
    shift = false;
    modeAtStart = undefined;
    preview.replaceChildren();
    if (id !== undefined && svg.hasPointerCapture(id))
      svg.releasePointerCapture(id);
  }
  /** Cancels a drag and pauses a multi-click guide before navigating. */
  function pause(): void {
    snapping.clear();
    if (drag) cancel();
    else {
      pointer = undefined;
      rawPointer = undefined;
      render();
    }
  }
  /** Records one arc and selects it without changing the active drawing tool. */
  function finish(shape: ShapeGeometry | undefined): void {
    if (!shape || shape.arcStart === undefined || shape.arcSweep === undefined)
      return;
    const id = document.addArc(shape, shape.arcStart, shape.arcSweep);
    cancel();
    selection.setSelectedId(id);
  }
  svg.addEventListener(
    'pointerdown',
    (event) => {
      const mode = tools.getActive();
      if (
        !active(mode) ||
        !document.canEditLayer(document.activeLayerId) ||
        event.button !== 0 ||
        !event.isPrimary ||
        keyboard.isSpaceHeld()
      )
        return;
      event.preventDefault();
      svg.focus();
      const next = point(event);
      if (mode === 'arc-centre') {
        if (drag) return;
        points = [next];
        pointer = next;
        shift = event.shiftKey;
        modeAtStart = mode;
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
        svg.setPointerCapture(event.pointerId);
        render();
      } else {
        if (event.detail > 1) return;
        pointer = next;
        shift = event.shiftKey;
        modeAtStart = mode;
        if (points.length < 2) {
          if (!points.some((p) => p.x === next.x && p.y === next.y))
            points.push(next);
          render();
        } else {
          finish(geometry());
        }
      }
    },
    { signal },
  );
  svg.addEventListener(
    'pointermove',
    (event) => {
      if (
        !active(tools.getActive()) ||
        !points.length ||
        keyboard.isSpaceHeld() ||
        (drag && drag.id !== event.pointerId)
      )
        return;
      pointer = point(event);
      shift = event.shiftKey;
      render();
    },
    { signal },
  );
  svg.addEventListener(
    'pointerup',
    (event) => {
      if (!drag || drag.id !== event.pointerId) return;
      pointer = point(event);
      shift = event.shiftKey;
      const shape = geometry();
      const distance = Math.hypot(
        event.clientX - drag.x,
        event.clientY - drag.y,
      );
      if (distance >= 3) finish(shape);
      cancel();
    },
    { signal },
  );
  /** Discards a cancelled centre drag or interrupted click gesture. */
  function cancelPointer(event: PointerEvent): void {
    if (!drag || drag.id === event.pointerId) cancel();
  }
  svg.addEventListener('pointercancel', cancelPointer, { signal });
  // Navigation also releases capture on this SVG; do not discard a pending
  // multi-click arc when a separate pan gesture ends.
  svg.addEventListener(
    'lostpointercapture',
    (event) => {
      if (drag?.id === event.pointerId) cancel();
    },
    { signal },
  );
  const unsubscribe = [
    keyboard.onShiftChange((held) => {
      shift = held;
      if (rawPointer && pointer) pointer = snapPoint(rawPointer, held);
      render();
    }),
    keyboard.onSpaceChange((held) => {
      if (held) pause();
    }),
    keyboard.onFocusLost(cancel),
    tools.subscribe((mode) => {
      if (!active(mode) || (modeAtStart && mode !== modeAtStart)) cancel();
    }),
    keyboard.registerCommand('Escape', () => {
      if (!active(tools.getActive())) return false;
      if (points.length) cancel();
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

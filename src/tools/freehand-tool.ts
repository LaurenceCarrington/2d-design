// Captures freehand strokes as unsmoothed document-space point sequences.
import type { KeyboardControls } from '../app/keyboard-controls';
import type { SelectionState } from '../app/selection-state';
import type { ToolState } from '../app/tool-state';
import type { DesignDocument, DocumentPoint } from '../document/document';
import type { CanvasNavigation } from '../rendering/navigation';
import { screenToWorld } from '../rendering/viewport';
import type { GridSnapIndicator } from '../rendering/grid-snap-indicator';

/** Installs captured freehand drawing and returns a cancellation function. */
export function enableFreehandTool(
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
    'path',
  );
  preview.classList.add('freehand-preview');
  preview.setAttribute('display', 'none');
  svg.append(preview);
  let gesture:
    | {
        pointerId: number;
        points: DocumentPoint[];
        path: string;
        startX: number;
        startY: number;
        moved: boolean;
      }
    | undefined;
  let frame: number | undefined;

  /** Converts client CSS pixels into document millimetres. */
  function point(event: PointerEvent): DocumentPoint {
    const bounds = svg.getBoundingClientRect();
    return snapping.snap(
      screenToWorld(
        { x: event.clientX - bounds.left, y: event.clientY - bounds.top },
        navigation.getViewport(),
      ),
    );
  }
  /** Adds each distinct pointer sample without rounding or resampling. */
  function append(event: PointerEvent): void {
    if (!gesture) return;
    const next = point(event),
      last = gesture.points.at(-1)!;
    if (next.x === last.x && next.y === last.y) return;
    gesture.points.push(next);
    gesture.path += ` L ${next.x} ${next.y}`;
    if (
      Math.hypot(
        event.clientX - gesture.startX,
        event.clientY - gesture.startY,
      ) >= 3
    )
      gesture.moved = true;
  }
  /** Updates the preview once per display frame while collecting every sample. */
  function schedulePreview(): void {
    if (frame !== undefined) return;
    frame = window.requestAnimationFrame(() => {
      frame = undefined;
      if (gesture) {
        preview.setAttribute('d', gesture.path);
        preview.removeAttribute('display');
      }
    });
  }
  /** Discards an unfinished stroke and releases its captured pointer. */
  function cancel(): void {
    snapping.clear();
    const current = gesture;
    gesture = undefined;
    if (frame !== undefined) window.cancelAnimationFrame(frame);
    frame = undefined;
    preview.setAttribute('display', 'none');
    if (current && svg.hasPointerCapture(current.pointerId))
      svg.releasePointerCapture(current.pointerId);
  }
  svg.addEventListener(
    'pointerdown',
    (event) => {
      if (
        tools.getActive() !== 'freehand' ||
        !document.canEditLayer(document.activeLayerId) ||
        gesture ||
        event.button !== 0 ||
        !event.isPrimary ||
        keyboard.isSpaceHeld()
      )
        return;
      event.preventDefault();
      svg.focus();
      const start = point(event);
      gesture = {
        pointerId: event.pointerId,
        points: [start],
        path: `M ${start.x} ${start.y}`,
        startX: event.clientX,
        startY: event.clientY,
        moved: false,
      };
      svg.setPointerCapture(event.pointerId);
    },
    { signal },
  );
  svg.addEventListener(
    'pointermove',
    (event) => {
      if (!gesture || gesture.pointerId !== event.pointerId) return;
      // Coalesced pen samples retain the detail that a single pointermove can omit.
      for (const sample of event.getCoalescedEvents?.() ?? []) append(sample);
      append(event);
      schedulePreview();
    },
    { signal },
  );
  svg.addEventListener(
    'pointerup',
    (event) => {
      if (!gesture || gesture.pointerId !== event.pointerId) return;
      append(event);
      const { points, moved } = gesture;
      cancel();
      if (moved && points.length > 1)
        selection.setSelectedId(document.addFreehand(points));
    },
    { signal },
  );
  /** Cancels only the interrupted captured pointer. */
  function cancelPointer(event: PointerEvent): void {
    if (gesture?.pointerId === event.pointerId) cancel();
  }
  svg.addEventListener('pointercancel', cancelPointer, { signal });
  svg.addEventListener('lostpointercapture', cancelPointer, { signal });
  const unsubscribe = [
    keyboard.onSpaceChange((held) => {
      if (held) cancel();
    }),
    keyboard.onFocusLost(cancel),
    tools.subscribe((mode) => {
      if (mode !== 'freehand') cancel();
    }),
    keyboard.registerCommand('Escape', () => {
      if (tools.getActive() !== 'freehand') return false;
      if (gesture) cancel();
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
  return cancel;
}

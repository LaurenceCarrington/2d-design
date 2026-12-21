// Highlights and removes one exact outline segment without using SVG measurements.
import type { KeyboardControls } from '../app/keyboard-controls';
import type { ToolState } from '../app/tool-state';
import { objectsInPaintOrder, type DesignDocument } from '../document/document';
import { findLineDeleteHit, type LineDeleteHit } from '../geometry/line-delete';
import { curvedPreview, wholePathSegment } from '../geometry/curved-dissect';
import { createShapeSvg } from '../rendering/shape-svg';
import type { CanvasNavigation } from '../rendering/navigation';
import { screenToWorld } from '../rendering/viewport';

/** Installs repeatable deletion and exposes cancellation for editor navigation. */
export function enableLineDeleteTool(
  svg: SVGSVGElement,
  document: DesignDocument,
  navigation: CanvasNavigation,
  keyboard: KeyboardControls,
  tools: ToolState,
  signal: AbortSignal,
): { cancel: () => void; pause: () => void } {
  const ns = 'http://www.w3.org/2000/svg';
  const preview = window.document.createElementNS(ns, 'g');
  preview.classList.add('line-delete-preview');
  preview.setAttribute('aria-hidden', 'true');
  svg.append(preview);
  let pointer: { x: number; y: number } | undefined;
  let gesture:
    | {
        pointerId: number;
        x: number;
        y: number;
        id: string;
        segment: number | null;
      }
    | undefined;

  /** Finds the topmost editable outline within four CSS pixels of the pointer. */
  function hitAt(clientX: number, clientY: number): LineDeleteHit | undefined {
    const bounds = svg.getBoundingClientRect();
    if (
      clientX < bounds.left ||
      clientX > bounds.right ||
      clientY < bounds.top ||
      clientY > bounds.bottom
    )
      return;
    const viewport = navigation.getViewport();
    const point = screenToWorld(
      { x: clientX - bounds.left, y: clientY - bounds.top },
      viewport,
    );
    return findLineDeleteHit(
      objectsInPaintOrder(document).filter((object) =>
        document.canEditLayer(object.layerId),
      ),
      point,
      4 / viewport.scale,
    );
  }
  /** Draws the candidate in red using document geometry, above artwork. */
  function renderHover(): void {
    if (
      tools.getActive() !== 'line-delete' ||
      keyboard.isSpaceHeld() ||
      !pointer
    ) {
      preview.replaceChildren();
      return;
    }
    const hit = hitAt(pointer.x, pointer.y);
    if (!hit) {
      preview.replaceChildren();
      return;
    }
    let element: SVGElement;
    if (hit.start && hit.end) {
      const line = window.document.createElementNS(ns, 'line');
      line.setAttribute('x1', String(hit.start.x));
      line.setAttribute('y1', String(hit.start.y));
      line.setAttribute('x2', String(hit.end.x));
      line.setAttribute('y2', String(hit.end.y));
      element = line;
    } else if (hit.segment !== null) {
      const section = wholePathSegment(hit.object, hit.segment);
      if (!section) return;
      element = createShapeSvg(curvedPreview(section));
    } else element = createShapeSvg(hit.object);
    preview.replaceChildren(element);
  }
  /** Discards hover and pending clicks and releases any captured pointer. */
  function cancel(): void {
    const pointerId = gesture?.pointerId;
    gesture = undefined;
    pointer = undefined;
    preview.replaceChildren();
    if (pointerId !== undefined && svg.hasPointerCapture(pointerId))
      svg.releasePointerCapture(pointerId);
  }
  svg.addEventListener(
    'pointermove',
    (event) => {
      if (tools.getActive() !== 'line-delete' || keyboard.isSpaceHeld()) return;
      pointer = { x: event.clientX, y: event.clientY };
      renderHover();
    },
    { signal },
  );
  svg.addEventListener(
    'pointerleave',
    () => {
      pointer = undefined;
      preview.replaceChildren();
    },
    { signal },
  );
  svg.addEventListener(
    'pointerdown',
    (event) => {
      if (
        tools.getActive() !== 'line-delete' ||
        keyboard.isSpaceHeld() ||
        gesture ||
        event.button !== 0 ||
        !event.isPrimary
      )
        return;
      const hit = hitAt(event.clientX, event.clientY);
      if (!hit) return;
      event.preventDefault();
      svg.focus();
      gesture = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        id: hit.object.id,
        segment: hit.segment,
      };
      svg.setPointerCapture(event.pointerId);
    },
    { signal },
  );
  svg.addEventListener(
    'pointerup',
    (event) => {
      const current = gesture;
      if (!current || current.pointerId !== event.pointerId) return;
      const hit = hitAt(event.clientX, event.clientY);
      const clicked =
        Math.hypot(event.clientX - current.x, event.clientY - current.y) < 3;
      cancel();
      if (
        clicked &&
        !keyboard.isSpaceHeld() &&
        hit?.object.id === current.id &&
        hit.segment === current.segment
      )
        document.deleteLineSegment(current.id, current.segment);
    },
    { signal },
  );
  /** Clears an interrupted captured pointer without deleting anything. */
  function cancelPointer(event: PointerEvent): void {
    if (gesture?.pointerId === event.pointerId) cancel();
  }
  svg.addEventListener('pointercancel', cancelPointer, { signal });
  svg.addEventListener('lostpointercapture', cancelPointer, { signal });
  const unsubscribers = [
    navigation.subscribe(renderHover),
    document.subscribe(renderHover),
    keyboard.onSpaceChange((held) => {
      if (held) cancel();
    }),
    keyboard.onFocusLost(cancel),
    tools.subscribe((mode) => {
      if (mode !== 'line-delete') cancel();
    }),
    keyboard.registerCommand('Escape', () => {
      if (tools.getActive() !== 'line-delete') return false;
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
  return {
    cancel,
    /** Cancels a pending click while allowing zoom to refresh the current hover. */
    pause() {
      const lastPointer = pointer;
      cancel();
      pointer = lastPointer;
    },
  };
}

// Deletes the highlighted outline section between nodes or intersections.
import type { KeyboardControls } from '../app/keyboard-controls';
import type { ToolState } from '../app/tool-state';
import { objectsInPaintOrder, type DesignDocument } from '../document/document';
import { findDissectSection, type DissectSection } from '../geometry/dissect';
import {
  curvedPreview,
  type CurvedDissectSection,
} from '../geometry/curved-dissect';
import { createShapeSvg } from '../rendering/shape-svg';
import type { CanvasNavigation } from '../rendering/navigation';
import { screenToWorld } from '../rendering/viewport';

/** Installs the section hover and a single undoable click operation. */
export function enableDissectTool(
  svg: SVGSVGElement,
  document: DesignDocument,
  navigation: CanvasNavigation,
  keyboard: KeyboardControls,
  tools: ToolState,
  signal: AbortSignal,
): { cancel: () => void; pause: () => void } {
  const preview = window.document.createElementNS(
    'http://www.w3.org/2000/svg',
    'g',
  );
  preview.classList.add('line-delete-preview');
  preview.dataset.tool = 'dissect';
  preview.setAttribute('aria-hidden', 'true');
  svg.append(preview);
  let pointer: { x: number; y: number } | undefined;
  let gesture:
    | {
        pointerId: number;
        x: number;
        y: number;
        hit: DissectSection | CurvedDissectSection;
      }
    | undefined;

  /** Locates editable sections within six screen pixels of the pointer. */
  function hitAt(
    x: number,
    y: number,
  ): DissectSection | CurvedDissectSection | undefined {
    const bounds = svg.getBoundingClientRect();
    if (
      x < bounds.left ||
      x > bounds.right ||
      y < bounds.top ||
      y > bounds.bottom
    )
      return;
    const viewport = navigation.getViewport();
    const visible = objectsInPaintOrder(document).filter((object) =>
      document.isLayerVisible(object.layerId),
    );
    return findDissectSection(
      visible,
      visible.filter((object) => document.canEditLayer(object.layerId)),
      screenToWorld({ x: x - bounds.left, y: y - bounds.top }, viewport),
      6 / viewport.scale,
    );
  }
  /** Draws the section that would be removed using Line Delete's red style. */
  function renderHover(): void {
    if (tools.getActive() !== 'dissect' || keyboard.isSpaceHeld() || !pointer) {
      preview.replaceChildren();
      return;
    }
    const hit = hitAt(pointer.x, pointer.y);
    if (!hit) {
      preview.replaceChildren();
      return;
    }
    if (hit.kind !== 'straight') {
      preview.replaceChildren(createShapeSvg(curvedPreview(hit)));
      return;
    }
    const line = window.document.createElementNS(
      'http://www.w3.org/2000/svg',
      'line',
    );
    line.setAttribute('x1', String(hit.start.x));
    line.setAttribute('y1', String(hit.start.y));
    line.setAttribute('x2', String(hit.end.x));
    line.setAttribute('y2', String(hit.end.y));
    preview.replaceChildren(line);
  }
  /** Clears a pending pointer and hover without modifying geometry. */
  function cancel(): void {
    const id = gesture?.pointerId;
    gesture = undefined;
    pointer = undefined;
    preview.replaceChildren();
    if (id !== undefined && svg.hasPointerCapture(id))
      svg.releasePointerCapture(id);
  }
  svg.addEventListener(
    'pointermove',
    (event) => {
      if (tools.getActive() !== 'dissect' || keyboard.isSpaceHeld()) return;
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
        tools.getActive() !== 'dissect' ||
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
        hit,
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
        hit &&
        hit.object === current.hit.object &&
        hit.kind === current.hit.kind &&
        hit.segment === current.hit.segment &&
        hit.from === current.hit.from &&
        hit.to === current.hit.to
      )
        document.deleteDissectSection(hit);
    },
    { signal },
  );
  /** Cancels interrupted pointer gestures. */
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
      if (mode !== 'dissect') cancel();
    }),
    keyboard.registerCommand('Escape', () => {
      if (tools.getActive() !== 'dissect') return false;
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
    pause() {
      const lastPointer = pointer;
      cancel();
      pointer = lastPointer;
    },
  };
}

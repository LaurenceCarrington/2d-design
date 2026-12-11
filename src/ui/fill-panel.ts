// Provides the shared movable non-modal surface for the fill tools.
import closeIcon from '@phosphor-icons/core/regular/x.svg?raw';
import { createIcon } from './icons/icon';

/** Creates a screen-space fill panel with pointer and keyboard movement. */
export function createFillPanel(
  title: string,
  signal: AbortSignal,
  onClose?: () => void,
) {
  const panel = document.createElement('section');
  panel.className = 'fill-colour-panel';
  panel.hidden = true;
  panel.setAttribute('aria-label', title);
  const header = document.createElement('div');
  header.className = 'fill-colour-header';
  header.tabIndex = 0;
  header.setAttribute('role', 'group');
  header.setAttribute('aria-label', `Move ${title} panel`);
  header.setAttribute(
    'aria-description',
    'Drag or use the arrow keys to move this panel.',
  );
  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'fill-colour-close';
  closeButton.setAttribute('aria-label', `Close ${title}`);
  closeButton.title = 'Close';
  closeButton.append(createIcon(closeIcon, { size: 16 }));
  header.append(closeButton);
  const content = document.createElement('div');
  content.className = 'fill-colour-content';
  panel.append(header, content);
  let position: { x: number; y: number } | undefined;
  let drag:
    | { id: number; x: number; y: number; originX: number; originY: number }
    | undefined;
  let opener: HTMLElement | undefined;

  /** Clamps screen-pixel coordinates so the panel remains reachable after resizing. */
  function place(x: number, y: number): void {
    const bounds = panel.getBoundingClientRect();
    const inset = 8;
    position = {
      x: Math.max(inset, Math.min(x, window.innerWidth - bounds.width - inset)),
      y: Math.max(
        inset,
        Math.min(y, window.innerHeight - bounds.height - inset),
      ),
    };
    // CSS also clamps before the asynchronous resize event is delivered.
    panel.style.left = `clamp(8px, ${position.x}px, calc(100vw - var(--fill-panel-width) - 8px))`;
    panel.style.top = `clamp(8px, ${position.y}px, calc(100dvh - min(${bounds.height}px, 100dvh - 16px) - 8px))`;
  }
  /** Closes the panel and returns focus when it was inside the panel. */
  function close(): void {
    if (panel.hidden) return;
    const restoreFocus = panel.contains(document.activeElement);
    onClose?.();
    panel.hidden = true;
    drag = undefined;
    if (restoreFocus && opener?.isConnected)
      opener.focus({ preventScroll: true });
  }
  /** Opens at the viewport's centre-right, retaining a user-selected position thereafter. */
  function open(anchor: HTMLElement): void {
    opener = anchor;
    panel.hidden = false;
    const bounds = panel.getBoundingClientRect();
    const rightControls = panel
      .closest('.document-editor')
      ?.querySelector<HTMLElement>('.right-controls');
    // Reserve a screen-pixel gap beside the right-hand toolbar when it is present.
    const rightEdge = rightControls
      ? rightControls.getBoundingClientRect().left - 8
      : window.innerWidth - 12;
    place(
      position?.x ?? rightEdge - bounds.width,
      position?.y ?? (window.innerHeight - bounds.height) / 2,
    );
    header.focus({ preventScroll: true });
  }
  header.addEventListener(
    'pointerdown',
    (event) => {
      if (
        event.button !== 0 ||
        (event.target instanceof Element && event.target.closest('button'))
      )
        return;
      event.preventDefault();
      header.focus({ preventScroll: true });
      const bounds = panel.getBoundingClientRect();
      drag = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        originX: bounds.left,
        originY: bounds.top,
      };
      header.setPointerCapture(event.pointerId);
      header.classList.add('is-dragging');
    },
    { signal },
  );
  header.addEventListener(
    'pointermove',
    (event) => {
      if (drag?.id === event.pointerId)
        place(
          drag.originX + event.clientX - drag.x,
          drag.originY + event.clientY - drag.y,
        );
    },
    { signal },
  );
  /** Ends a pointer move when capture is released or interrupted. */
  function endDrag(event: PointerEvent): void {
    if (drag?.id !== event.pointerId) return;
    drag = undefined;
    header.classList.remove('is-dragging');
    if (header.hasPointerCapture(event.pointerId))
      header.releasePointerCapture(event.pointerId);
  }
  header.addEventListener('pointerup', endDrag, { signal });
  header.addEventListener('pointercancel', endDrag, { signal });
  header.addEventListener('lostpointercapture', endDrag, { signal });
  header.addEventListener(
    'keydown',
    (event) => {
      if (
        event.target !== header ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey
      )
        return;
      const direction: Record<string, [number, number]> = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      };
      const delta = direction[event.key];
      if (!delta || !position) return;
      event.preventDefault();
      event.stopPropagation();
      const step = event.shiftKey ? 10 : 1;
      place(position.x + delta[0] * step, position.y + delta[1] * step);
    },
    { signal },
  );
  panel.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close();
      }
    },
    { signal },
  );
  closeButton.addEventListener('click', close, { signal });
  window.addEventListener(
    'resize',
    () => {
      if (!panel.hidden && position) place(position.x, position.y);
    },
    { signal },
  );
  signal.addEventListener('abort', close, { once: true });
  return { element: panel, content, header, open, close };
}

// Places dismissible menus in the browser top layer without changing their DOM ownership.
import type { KeyboardControls } from '../app/keyboard-controls';

/** Direction of a menu relative to its trigger button. */
export type MenuPlacement = 'right' | 'below' | 'below-auto' | 'left';

/** A menu closer also supports document teardown. */
export type MenuCloser = (() => void) & { forceClose: () => void };

/** Persistent panels use a draggable header and a dedicated close button. */
export interface MovablePanel {
  readonly handle: HTMLElement;
  readonly close: HTMLButtonElement;
}

// Native popovers stack in opening order, independently of CSS z-index.
let frontMenu: HTMLElement | undefined;

/** Creates a consistently styled, non-interactive title for a popout. */
export function createMenuHeading(label: string): HTMLHeadingElement {
  const heading = document.createElement('h2');
  heading.className = 'menu-heading';
  heading.textContent = label;
  return heading;
}

/** Converts a base UI dimension to CSS pixels for top-layer positioning. */
export function uiSpacing(size: number): number {
  const style = getComputedStyle(document.documentElement);
  return size * (Number(style.getPropertyValue('--ui-window-scale')) || 1);
}

/** Connects a menu to its trigger and returns a function that closes it. */
export function attachFloatingMenu(
  button: HTMLButtonElement,
  menu: HTMLElement,
  placement: MenuPlacement,
  registerOpen: (close: () => void) => void,
  keyboard: KeyboardControls | (() => KeyboardControls),
  signal: AbortSignal,
  allowsCommand?: (event: KeyboardEvent) => boolean,
  movable?: MovablePanel,
  boundary?: HTMLElement,
): MenuCloser {
  menu.setAttribute('popover', 'manual');
  menu.inert = true;
  menu.setAttribute('aria-hidden', 'true');
  button.setAttribute('aria-controls', menu.id);
  button.setAttribute('aria-expanded', 'false');
  let unregisterEscape: (() => void) | undefined;
  let manualPosition: { x: number; y: number } | undefined;
  let drag:
    | {
        pointerId: number;
        x: number;
        y: number;
        originX: number;
        originY: number;
      }
    | undefined;

  /** Gives transient menus their normal Escape dismissal. */
  function registerEscape(): void {
    if (movable || unregisterEscape) return;
    const activeKeyboard =
      typeof keyboard === 'function' ? keyboard() : keyboard;
    unregisterEscape = activeKeyboard.pushEscapeOverlay({
      allowsCommand,
      dismiss: () => {
        closeMenu();
        button.focus();
      },
    });
  }

  /** Raises a persistent panel in the native top layer without changing its position. */
  function bringForward(): void {
    if (!movable || frontMenu === menu || !menu.matches(':popover-open'))
      return;
    const focused = menu.contains(document.activeElement)
      ? (document.activeElement as HTMLElement)
      : undefined;
    menu.hidePopover();
    menu.showPopover();
    frontMenu = menu;
    focused?.focus({ preventScroll: true });
  }

  /** Positions the top-layer menu against the trigger in viewport CSS pixels. */
  function updatePosition(): void {
    if (button.getAttribute('aria-expanded') !== 'true') return;
    const anchor = button.getBoundingClientRect();
    // A modal-owned popout stays inside its dialog and scrolls when necessary.
    if (boundary) {
      const frame = boundary.getBoundingClientRect();
      const edge = uiSpacing(12),
        gap = uiSpacing(8);
      const left = Math.max(edge, frame.left + edge);
      const right = Math.min(window.innerWidth - edge, frame.right - edge);
      const top = Math.max(edge, frame.top + edge);
      const bottom = Math.min(window.innerHeight - edge, frame.bottom - edge);
      menu.style.maxWidth = `${Math.max(0, right - left)}px`;
      const below = Math.max(0, bottom - Math.max(anchor.bottom, top) - gap);
      const above = Math.max(0, Math.min(anchor.top, bottom) - top - gap);
      const useAbove = menu.scrollHeight > below && above > below;
      const available = useAbove ? above : below;
      // Very small windows can require overlapping the trigger to remain reachable.
      const maxHeight = available > 0 ? available : Math.max(0, bottom - top);
      menu.style.maxHeight = `${maxHeight}px`;
      const size = menu.getBoundingClientRect();
      const desiredY = useAbove
        ? anchor.top - gap - size.height
        : anchor.bottom + gap;
      menu.style.left = `${Math.max(left, Math.min(anchor.left, right - size.width))}px`;
      menu.style.top = `${Math.max(top, Math.min(desiredY, bottom - size.height))}px`;
      // Keep the focused option visible if resizing changes the scrollable height.
      const focused = document.activeElement;
      if (focused instanceof HTMLElement && menu.contains(focused)) {
        const visible = menu.getBoundingClientRect();
        const item = focused.getBoundingClientRect();
        if (item.bottom > visible.bottom)
          menu.scrollTop += item.bottom - visible.bottom;
        else if (item.top < visible.top)
          menu.scrollTop -= visible.top - item.top;
      }
      return;
    }
    let bounds = menu.getBoundingClientRect();
    if (movable && manualPosition) {
      const edge = uiSpacing(12);
      manualPosition = {
        x: Math.max(
          edge,
          Math.min(manualPosition.x, window.innerWidth - bounds.width - edge),
        ),
        y: Math.max(
          edge,
          Math.min(manualPosition.y, window.innerHeight - bounds.height - edge),
        ),
      };
      menu.style.left = `${manualPosition.x}px`;
      menu.style.top = `${manualPosition.y}px`;
      return;
    }
    // All menus remain visually separate from their trigger.
    const gap = uiSpacing(8);
    const edge = uiSpacing(12);
    const desiredLeft =
      placement === 'left'
        ? anchor.left - bounds.width - gap
        : placement === 'below' || placement === 'below-auto'
          ? anchor.left
          : anchor.right + gap;
    let desiredTop =
      placement === 'below' || placement === 'below-auto'
        ? anchor.bottom + gap
        : anchor.top;
    // Keep field dropdowns separated and scrollable even in short viewports.
    if (placement === 'below-auto') {
      const belowSpace = Math.max(
        0,
        window.innerHeight - edge - anchor.bottom - gap,
      );
      const aboveSpace = Math.max(0, anchor.top - edge - gap);
      const above = menu.scrollHeight > belowSpace && aboveSpace > belowSpace;
      const available = above ? aboveSpace : belowSpace;
      button.dataset.placement = above ? 'above' : 'below';
      menu.dataset.placement = button.dataset.placement;
      menu.style.maxHeight = `${available}px`;
      bounds = menu.getBoundingClientRect();
      desiredTop = above
        ? anchor.top - gap - bounds.height
        : anchor.bottom + gap;
    }
    // Keep tall menus reachable when browser zoom leaves less viewport space.
    const left = Math.max(
      edge,
      Math.min(desiredLeft, window.innerWidth - bounds.width - edge),
    );
    const top = Math.max(
      edge,
      Math.min(desiredTop, window.innerHeight - bounds.height - edge),
    );
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
  }

  /** Closes the menu without moving focus. */
  function closeMenu(): void {
    setMenuOpen(false);
  }

  /** Closes a panel when its document is deactivated. */
  function forceClose(): void {
    endDrag();
    setMenuOpen(false);
  }

  /** Synchronizes the top-layer, interaction, and accessibility states. */
  function setMenuOpen(open: boolean): void {
    if ((button.getAttribute('aria-expanded') === 'true') === open) return;
    if (open) {
      // Persistent panels coexist with other panels and transient menus.
      registerOpen(movable ? () => {} : closeMenu);
      menu.inert = false;
      menu.setAttribute('aria-hidden', 'false');
      button.setAttribute('aria-expanded', 'true');
      menu.showPopover();
      frontMenu = menu;
      registerEscape();
      updatePosition();
    } else {
      unregisterEscape?.();
      unregisterEscape = undefined;
      button.setAttribute('aria-expanded', 'false');
      delete button.dataset.placement;
      delete menu.dataset.placement;
      menu.inert = true;
      menu.setAttribute('aria-hidden', 'true');
      menu.hidePopover();
      if (frontMenu === menu) frontMenu = undefined;
    }
  }

  button.addEventListener(
    'click',
    () => {
      if (movable && button.getAttribute('aria-expanded') === 'true')
        bringForward();
      else setMenuOpen(button.getAttribute('aria-expanded') !== 'true');
    },
    { signal },
  );
  /** Releases a panel drag without changing its current screen position. */
  function endDrag(): void {
    if (!drag || !movable) return;
    const id = drag.pointerId;
    drag = undefined;
    movable.handle.classList.remove('is-dragging');
    if (movable.handle.hasPointerCapture(id))
      movable.handle.releasePointerCapture(id);
  }
  if (movable) {
    movable.close.addEventListener(
      'click',
      () => {
        forceClose();
        button.focus({ preventScroll: true });
      },
      { signal },
    );
    movable.handle.addEventListener(
      'pointerdown',
      (event) => {
        if (
          event.button !== 0 ||
          (event.target instanceof Element && event.target.closest('button'))
        )
          return;
        event.preventDefault();
        bringForward();
        movable.handle.focus({ preventScroll: true });
        const bounds = menu.getBoundingClientRect();
        drag = {
          pointerId: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          originX: bounds.left,
          originY: bounds.top,
        };
        movable.handle.setPointerCapture(event.pointerId);
        movable.handle.classList.add('is-dragging');
      },
      { signal },
    );
    movable.handle.addEventListener(
      'pointermove',
      (event) => {
        if (drag?.pointerId !== event.pointerId) return;
        manualPosition = {
          x: drag.originX + event.clientX - drag.x,
          y: drag.originY + event.clientY - drag.y,
        };
        updatePosition();
      },
      { signal },
    );
    movable.handle.addEventListener('pointerup', endDrag, { signal });
    movable.handle.addEventListener('pointercancel', endDrag, { signal });
    movable.handle.addEventListener('lostpointercapture', endDrag, { signal });
    movable.handle.addEventListener(
      'keydown',
      (event) => {
        if (
          event.target !== movable.handle ||
          event.ctrlKey ||
          event.altKey ||
          event.metaKey
        )
          return;
        const directions: Record<string, [number, number]> = {
          ArrowLeft: [-1, 0],
          ArrowRight: [1, 0],
          ArrowUp: [0, -1],
          ArrowDown: [0, 1],
        };
        const direction = directions[event.key];
        if (!direction) return;
        event.preventDefault();
        event.stopPropagation();
        const bounds = menu.getBoundingClientRect();
        const step = event.shiftKey ? 10 : 1;
        manualPosition = {
          x: bounds.left + direction[0] * step,
          y: bounds.top + direction[1] * step,
        };
        updatePosition();
      },
      { signal },
    );
    menu.addEventListener(
      'keydown',
      (event) => {
        if (
          event.key !== 'Escape' ||
          event.defaultPrevented ||
          menu.querySelector('[popover]:popover-open')
        )
          return;
        event.preventDefault();
        event.stopPropagation();
        forceClose();
        button.focus({ preventScroll: true });
      },
      { signal },
    );
    menu.addEventListener('pointerdown', bringForward, { signal });
    menu.addEventListener('focusin', bringForward, { signal });
  }
  // A top-layer menu retains its DOM ancestry, so its own clicks are not outside clicks.
  document.addEventListener(
    'pointerdown',
    (event) => {
      // A modal confirmation sits above the menu and must not dismiss its parent.
      if (
        event.target instanceof Element &&
        event.target.closest('dialog[open]')
      )
        return;
      if (
        button.getAttribute('aria-expanded') === 'true' &&
        event.target instanceof Node &&
        !button.contains(event.target) &&
        !menu.contains(event.target)
      ) {
        if (!movable) closeMenu();
      }
    },
    { signal },
  );

  // Viewport changes and scrolling containers can move an anchor independently of the menu.
  window.addEventListener('resize', updatePosition, { signal });
  document.addEventListener('scroll', (event) => {
    if (event.target instanceof Node && event.target.contains(button)) updatePosition();
  }, { capture: true, signal });
  const observer = new ResizeObserver(updatePosition);
  observer.observe(button);
  // Boundary-constrained menus set their own size during positioning; observing
  // that size would feed those writes back into the same ResizeObserver.
  if (boundary) observer.observe(boundary);
  else observer.observe(menu);
  signal.addEventListener(
    'abort',
    () => {
      forceClose();
      observer.disconnect();
    },
    { once: true },
  );
  return Object.assign(closeMenu, { forceClose });
}

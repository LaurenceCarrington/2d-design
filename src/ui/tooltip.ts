// Displays consistent tooltips for existing titled buttons without changing their names.

/** Installs one delegated, top-layer tooltip for the editor's button controls. */
export function installTooltips(signal: AbortSignal): void {
  const tooltip = document.createElement('div');
  tooltip.id = 'editor-tooltip';
  tooltip.className = 'editor-tooltip';
  tooltip.setAttribute('role', 'tooltip');
  tooltip.setAttribute('popover', 'manual');
  let target: HTMLButtonElement | undefined;
  let originalTitle = '';
  let showTimer: ReturnType<typeof setTimeout> | undefined;
  let hideTimer: ReturnType<typeof setTimeout> | undefined;
  let described = false;

  /** Removes only the tooltip's own description reference. */
  function removeDescription(button: HTMLButtonElement): void {
    const ids = (button.getAttribute('aria-describedby') ?? '')
      .split(/\s+/)
      .filter((id) => id && id !== tooltip.id);
    if (ids.length) button.setAttribute('aria-describedby', ids.join(' '));
    else button.removeAttribute('aria-describedby');
  }

  /** Hides the tooltip and restores a title unless the control updated it. */
  function hide(): void {
    clearTimeout(showTimer);
    clearTimeout(hideTimer);
    if (tooltip.matches(':popover-open')) tooltip.hidePopover();
    if (target) {
      if (described) removeDescription(target);
      if (!target.hasAttribute('title')) target.title = originalTitle;
    }
    target = undefined;
    originalTitle = '';
    described = false;
    tooltip.remove();
  }

  /** Positions the tooltip within the viewport, preferring above its trigger. */
  function position(): void {
    if (!target || !tooltip.matches(':popover-open')) return;
    const anchor = target.getBoundingClientRect();
    const box = tooltip.getBoundingClientRect();
    const edge = 8;
    const gap = 6;
    const left = Math.max(
      edge,
      Math.min(
        anchor.left + (anchor.width - box.width) / 2,
        window.innerWidth - box.width - edge,
      ),
    );
    const above = anchor.top - box.height - gap;
    const top =
      above >= edge
        ? above
        : Math.min(anchor.bottom + gap, window.innerHeight - box.height - edge);
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${Math.max(edge, top)}px`;
  }

  /** Shows a title after a pointer delay or immediately for keyboard focus. */
  function prepare(button: HTMLButtonElement, delay: number): void {
    if (target === button) {
      clearTimeout(hideTimer);
      return;
    }
    hide();
    const title = button.getAttribute('title')?.trim();
    if (!title || !button.isConnected) return;
    target = button;
    originalTitle = title;
    // Suppress the browser's native tooltip while this trigger is being handled.
    button.removeAttribute('title');
    showTimer = setTimeout(() => {
      if (target !== button || !button.isConnected) return hide();
      tooltip.textContent = title;
      const dialog = button.closest<HTMLDialogElement>('dialog[open]');
      (dialog ?? document.body).append(tooltip);
      if (title !== button.getAttribute('aria-label')) {
        const ids = (button.getAttribute('aria-describedby') ?? '')
          .split(/\s+/)
          .filter(Boolean);
        button.setAttribute('aria-describedby', [...ids, tooltip.id].join(' '));
        described = true;
      }
      tooltip.showPopover();
      position();
    }, delay);
  }

  document.addEventListener(
    'pointerover',
    (event) => {
      if (event.pointerType === 'touch' || !(event.target instanceof Element))
        return;
      if (tooltip.contains(event.target) || target?.contains(event.target)) {
        clearTimeout(hideTimer);
        return;
      }
      const button = event.target.closest<HTMLButtonElement>('button[title]');
      if (button) prepare(button, 350);
      else hide();
    },
    { signal },
  );
  document.addEventListener(
    'pointerout',
    (event) => {
      if (!(event.target instanceof Node) || !target) return;
      if (!target.contains(event.target) && !tooltip.contains(event.target))
        return;
      if (
        event.relatedTarget instanceof Node &&
        (target.contains(event.relatedTarget) ||
          tooltip.contains(event.relatedTarget))
      )
        return;
      if (
        document.activeElement === target &&
        document.documentElement.dataset.inputModality === 'keyboard'
      )
        return;
      clearTimeout(hideTimer);
      hideTimer = setTimeout(hide, 120);
    },
    { signal },
  );
  document.addEventListener('pointerdown', hide, { capture: true, signal });
  document.addEventListener(
    'focusin',
    (event) => {
      if (
        document.documentElement.dataset.inputModality !== 'keyboard' ||
        !(event.target instanceof HTMLButtonElement)
      )
        return;
      prepare(event.target, 0);
    },
    { signal },
  );
  document.addEventListener(
    'focusout',
    (event) => {
      if (event.target === target && !target.matches(':hover')) hide();
    },
    { signal },
  );
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape') hide();
    },
    { capture: true, signal },
  );
  // Scrolling the trigger out of a menu must also clear its pending or visible hint.
  document.addEventListener('scroll', (event) => {
    if (target && event.target instanceof Node && event.target.contains(target)) hide();
  }, { capture: true, signal });
  window.addEventListener('resize', position, { signal });
  window.addEventListener('blur', hide, { signal });
  signal.addEventListener('abort', hide, { once: true });
}

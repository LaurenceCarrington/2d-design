// Animates one decorative indicator between tabs without changing their layout.

/** Keeps a shared indicator aligned with a tab, including during rapid changes. */
export function createTabIndicator(
  container: HTMLElement,
  signal: AbortSignal,
): {
  observe(tab: HTMLElement): void;
  select(tab: HTMLElement, animate?: boolean): void;
} {
  const indicator = document.createElement('span');
  indicator.className = 'tab-selection-indicator';
  indicator.setAttribute('aria-hidden', 'true');
  container.prepend(indicator);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let selected: HTMLElement | undefined;
  let animation: Animation | undefined;

  /** Retargets from the current visual rectangle so interrupted motion stays continuous. */
  function position(animate: boolean): void {
    if (!selected || !container.offsetWidth || !selected.offsetWidth) {
      animation?.cancel();
      container.classList.remove('has-indicator');
      return;
    }
    const containerBounds = container.getBoundingClientRect();
    const scaleX = containerBounds.width / container.offsetWidth;
    const scaleY = containerBounds.height / container.offsetHeight;
    const targetBounds = selected.getBoundingClientRect();
    const previous = container.classList.contains('has-indicator')
      ? indicator.getBoundingClientRect()
      : undefined;
    const x = (targetBounds.left - containerBounds.left) / scaleX;
    const y = (targetBounds.top - containerBounds.top) / scaleY;
    const width = targetBounds.width / scaleX;
    const height = targetBounds.height / scaleY;
    const startX = previous
      ? (previous.left - containerBounds.left) / scaleX
      : x;
    const startY = previous ? (previous.top - containerBounds.top) / scaleY : y;
    const startWidth = previous ? previous.width / scaleX : width;
    const startHeight = previous ? previous.height / scaleY : height;
    animation?.cancel();
    indicator.style.width = `${width}px`;
    indicator.style.height = `${height}px`;
    indicator.style.transform = `translate(${x}px, ${y}px)`;
    container.classList.add('has-indicator');
    if (!previous || !animate || reducedMotion.matches) return;
    if (Math.abs(startX - x) < 0.1 && Math.abs(startY - y) < 0.1) return;
    // A small stretch at mid-flight suggests a soft shape without bouncing.
    const middleX = startX + (x - startX) * 0.65;
    const middleY = startY + (y - startY) * 0.65;
    animation = indicator.animate(
      [
        {
          transform: `translate(${startX}px, ${startY}px) scale(${startWidth / width}, ${startHeight / height})`,
        },
        {
          transform: `translate(${middleX}px, ${middleY}px) scale(${((startWidth / width) * 0.35 + 0.65) * 1.05}, 0.96)`,
          offset: 0.55,
        },
        { transform: `translate(${x}px, ${y}px) scale(1, 1)` },
      ],
      { duration: 240, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
    );
  }

  const observer = new ResizeObserver(() => position(false));
  observer.observe(container);
  reducedMotion.addEventListener(
    'change',
    () => {
      if (reducedMotion.matches) position(false);
    },
    { signal },
  );
  signal.addEventListener(
    'abort',
    () => {
      animation?.cancel();
      observer.disconnect();
    },
    { once: true },
  );
  return {
    /** Repositions when text or tab dimensions change. */
    observe: (tab) => observer.observe(tab),
    /** Sets the current tab and optionally animates its indicator. */
    select(tab, animate = true) {
      selected = tab;
      position(animate);
    },
  };
}

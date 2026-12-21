// Connects canvas pointer and wheel input to the independent viewport state.
import {
  isEditableTarget,
  type KeyboardControls,
} from '../app/keyboard-controls';
import {
  BASE_VIEWPORT_SCALE,
  MAX_VIEWPORT_SCALE,
  MIN_VIEWPORT_SCALE,
  panViewport,
  zoomViewportAt,
  type ScreenPoint,
  type Viewport,
} from './viewport';

/** Converts browser client coordinates to CSS pixels relative to the SVG canvas. */
function canvasPoint(
  svg: SVGSVGElement,
  clientX: number,
  clientY: number,
): ScreenPoint {
  const bounds = svg.getBoundingClientRect();
  return { x: clientX - bounds.left, y: clientY - bounds.top };
}

/** Exposes the current viewport for future tools without exposing mutable state. */
export interface CanvasNavigation {
  getViewport(): Viewport;
  getMinimumScale(): number;
  setWorkArea(area: { width: number; height: number } | undefined): void;
  fitWorkArea(): void;
  zoomBy(factor: number): void;
  zoomTo(scale: number): void;
  subscribe(listener: () => void): () => void;
}

/** Applies direct pan and zoom input to an SVG without changing the document model. */
export function enableCanvasNavigation(
  svg: SVGSVGElement,
  keyboard: KeyboardControls,
  signal: AbortSignal,
  beforeNavigate: () => void = () => {},
): CanvasNavigation {
  let viewport: Viewport = {
    originX: 0,
    originY: 0,
    scale: BASE_VIEWPORT_SCALE,
  };
  let workArea: { width: number; height: number } | undefined;
  let pendingFit = false;
  let minimumScale = MIN_VIEWPORT_SCALE;
  let spaceHeld = false;
  let drag: { pointerId: number; x: number; y: number } | undefined;
  let pinchScale: number | undefined;
  const viewportListeners = new Set<() => void>();

  /** Updates only the visible SVG region; document coordinates remain in millimetres. */
  function renderViewport(): void {
    const bounds = svg.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return;
    // A new or inactive tab may not have any layout until it becomes visible.
    if (pendingFit && workArea) {
      pendingFit = false;
      const { width, height } = workArea;
      const scale = Math.min(
        MAX_VIEWPORT_SCALE,
        (bounds.width - Math.min(160, bounds.width * 0.35)) / width,
        (bounds.height - Math.min(180, bounds.height * 0.35)) / height,
      );
      // Large laser beds can require a wider view than the normal 10% limit.
      minimumScale = Math.min(MIN_VIEWPORT_SCALE, scale);
      viewport = {
        originX: (width - bounds.width / scale) / 2,
        originY: (height - bounds.height / scale) / 2,
        scale,
      };
    }
    svg.setAttribute(
      'viewBox',
      `${viewport.originX} ${viewport.originY} ${bounds.width / viewport.scale} ${bounds.height / viewport.scale}`,
    );
    viewportListeners.forEach((listener) => listener());
  }

  /** Displays the current pan cursor without affecting controls over the canvas. */
  function updateCursor(): void {
    svg.classList.toggle('is-pan-ready', spaceHeld);
    svg.classList.toggle('is-panning', drag !== undefined);
  }

  /** Ends a captured drag and clears the active pointer state. */
  function stopDragging(): void {
    const pointerId = drag?.pointerId;
    drag = undefined;
    if (pointerId !== undefined && svg.hasPointerCapture(pointerId)) {
      svg.releasePointerCapture(pointerId);
    }
    updateCursor();
  }

  // Resizing changes only the visible extent, preserving the origin and zoom.
  const observer = new ResizeObserver(renderViewport);
  observer.observe(svg);
  signal.addEventListener('abort', () => observer.disconnect(), { once: true });
  const unsubscribeSpace = keyboard.onSpaceChange((held) => {
    spaceHeld = held;
    if (!held && drag) stopDragging();
    updateCursor();
  });
  signal.addEventListener('abort', unsubscribeSpace, { once: true });

  svg.addEventListener(
    'pointerdown',
    (event) => {
      if (drag || isEditableTarget(document.activeElement)) return;
      if (event.button !== 0 || !spaceHeld) return;
      event.preventDefault();
      beforeNavigate();
      drag = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
      };
      svg.setPointerCapture(event.pointerId);
      updateCursor();
    },
    { signal },
  );

  svg.addEventListener(
    'pointermove',
    (event) => {
      if (!drag || drag.pointerId !== event.pointerId) return;
      viewport = panViewport(viewport, {
        x: event.clientX - drag.x,
        y: event.clientY - drag.y,
      });
      drag.x = event.clientX;
      drag.y = event.clientY;
      renderViewport();
    },
    { signal },
  );

  // Pointer capture preserves the drag outside the canvas; cancellation and lost capture end it.
  svg.addEventListener(
    'pointerup',
    (event) => {
      if (drag?.pointerId === event.pointerId) stopDragging();
    },
    { signal },
  );
  svg.addEventListener(
    'pointercancel',
    (event) => {
      if (drag?.pointerId === event.pointerId) {
        stopDragging();
      }
    },
    { signal },
  );
  svg.addEventListener(
    'lostpointercapture',
    (event) => {
      if (drag?.pointerId === event.pointerId) {
        stopDragging();
      }
    },
    { signal },
  );
  // Wheel scrolling and Chromium-style trackpad pinches both arrive as wheel events.
  svg.addEventListener(
    'wheel',
    (event) => {
      if (isEditableTarget(document.activeElement)) return;
      event.preventDefault();
      // Safari may emit wheel events during a separate gesture; avoid applying both.
      if (pinchScale !== undefined) return;
      beforeNavigate();
      const multiplier =
        event.deltaMode === WheelEvent.DOM_DELTA_LINE
          ? 16
          : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
            ? svg.clientHeight
            : 1;
      // Horizontal-only trackpad scrolling also zooms instead of panning.
      const delta = (event.deltaY || event.deltaX) * multiplier;
      const factor = Math.exp(-Math.max(-1000, Math.min(1000, delta)) * 0.002);
      viewport = zoomViewportAt(
        viewport,
        canvasPoint(svg, event.clientX, event.clientY),
        viewport.scale * factor,
        minimumScale,
      );
      renderViewport();
    },
    { passive: false, signal },
  );

  // Safari exposes trackpad pinches through non-standard gesture events.
  svg.addEventListener(
    'gesturestart',
    (event) => {
      if (isEditableTarget(document.activeElement)) return;
      event.preventDefault();
      beforeNavigate();
      pinchScale = 1;
    },
    { passive: false, signal },
  );
  svg.addEventListener(
    'gesturechange',
    (event) => {
      if (pinchScale === undefined) return;
      event.preventDefault();
      const gesture = event as Event & {
        scale: number;
        clientX: number;
        clientY: number;
      };
      if (!Number.isFinite(gesture.scale) || gesture.scale <= 0) return;
      const bounds = svg.getBoundingClientRect();
      const x = Number.isFinite(gesture.clientX)
        ? gesture.clientX
        : bounds.left + bounds.width / 2;
      const y = Number.isFinite(gesture.clientY)
        ? gesture.clientY
        : bounds.top + bounds.height / 2;
      viewport = zoomViewportAt(
        viewport,
        canvasPoint(svg, x, y),
        (viewport.scale * gesture.scale) / pinchScale,
        minimumScale,
      );
      pinchScale = gesture.scale;
      renderViewport();
    },
    { passive: false, signal },
  );
  // Clear the pinch even if it ends outside the canvas.
  window.addEventListener(
    'gestureend',
    () => {
      pinchScale = undefined;
    },
    { signal },
  );

  const unsubscribeFocus = keyboard.onFocusLost(() => {
    pinchScale = undefined;
    stopDragging();
  });
  signal.addEventListener('abort', unsubscribeFocus, { once: true });
  signal.addEventListener(
    'abort',
    () => {
      spaceHeld = false;
      stopDragging();
    },
    { once: true },
  );

  /** Returns a snapshot suitable for the shared coordinate conversion functions. */
  function getViewport(): Viewport {
    return { ...viewport };
  }

  /** Sets the scale about the canvas centre while preserving its world position. */
  function zoomTo(scale: number): void {
    if (!Number.isFinite(scale) || scale <= 0 || scale === viewport.scale)
      return;
    const bounds = svg.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return;
    beforeNavigate();
    viewport = zoomViewportAt(
      viewport,
      { x: bounds.width / 2, y: bounds.height / 2 },
      scale,
      minimumScale,
    );
    renderViewport();
  }

  /** Reframe on request or when a new guide size is committed. */
  function fitWorkArea(): void {
    if (!workArea) return;
    beforeNavigate();
    pendingFit = true;
    renderViewport();
  }

  return {
    getViewport,
    getMinimumScale: () => minimumScale,
    fitWorkArea,
    setWorkArea(area) {
      workArea = area;
      if (area) fitWorkArea();
      else {
        pendingFit = false;
        minimumScale = MIN_VIEWPORT_SCALE;
        if (viewport.scale < minimumScale) zoomTo(minimumScale);
        else renderViewport();
      }
    },
    /** Zooms about the canvas centre while preserving its world position. */
    zoomBy(factor) {
      if (!Number.isFinite(factor) || factor <= 0 || factor === 1) return;
      zoomTo(viewport.scale * factor);
    },
    zoomTo,
    /** Observes viewport changes, including zoom-dependent overlay sizing. */
    subscribe(listener) {
      viewportListeners.add(listener);
      return () => viewportListeners.delete(listener);
    },
  };
}

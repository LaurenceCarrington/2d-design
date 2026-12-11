// Draws selection feedback separately from document artwork.
import {
  ROTATION_HANDLE_OFFSET,
  selectionHandleVisible,
} from '../geometry/rectangle-transform';
import { shapeBounds } from '../geometry/shape-geometry';
import type { SelectionState } from '../app/selection-state';
import type { ToolState } from '../app/tool-state';
import type { DesignDocument, RectangleObject } from '../document/document';
import type { RectangleBounds } from '../document/rectangle';
import type { CanvasNavigation } from './navigation';
import { arcHandles, circularArc } from '../geometry/arc-edit';
import { lineSelectionHandles } from '../geometry/line-geometry';

/** Creates the non-interactive selection outline and constant-screen-size handles. */
export function createSelectionOverlay(
  document: DesignDocument,
  navigation: CanvasNavigation,
  tools: ToolState,
  selection: SelectionState,
  signal: AbortSignal,
): SVGGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const overlay = window.document.createElementNS(ns, 'g');
  overlay.classList.add('selection-overlay');
  overlay.setAttribute('aria-hidden', 'true');
  const objectOutlines = window.document.createElementNS(ns, 'g');
  objectOutlines.classList.add('selection-object-outlines');
  const boxes = new Map<
    string,
    { element: SVGElement; object: RectangleObject }
  >();
  const cachedBounds = new WeakMap<RectangleObject, RectangleBounds>();
  /** Reuses exact bounds while an immutable object has not changed. */
  function boundsFor(object: RectangleObject): RectangleBounds {
    let bounds = cachedBounds.get(object);
    if (!bounds) {
      bounds = shapeBounds(object);
      cachedBounds.set(object, bounds);
    }
    return bounds;
  }
  /** Reconciles lightweight individual outlines without recreating unchanged nodes. */
  function renderObjectOutlines(
    selected: readonly RectangleObject[],
    show: boolean,
  ): void {
    const wanted = new Set(show ? selected.map((item) => item.id) : []);
    for (const [id, box] of boxes) {
      if (!wanted.has(id)) {
        box.element.remove();
        boxes.delete(id);
      }
    }
    if (!show) return;
    const additions = window.document.createDocumentFragment();
    for (const item of selected) {
      let entry = boxes.get(item.id);
      if (entry?.object === item) continue;
      const bounds = boundsFor(item);
      const previousBounds = entry ? boundsFor(entry.object) : undefined;
      const degenerate = bounds.width === 0 || bounds.height === 0;
      const tag = degenerate ? 'line' : 'rect';
      if (!entry || entry.element.localName !== tag) {
        entry?.element.remove();
        const element = window.document.createElementNS(ns, tag);
        element.classList.add('selection-object-outline');
        element.dataset.objectId = item.id;
        entry = { element, object: item };
        boxes.set(item.id, entry);
        additions.append(element);
      }
      const dimensions = degenerate
        ? {
            x1: bounds.x,
            y1: bounds.y,
            x2: bounds.x + bounds.width,
            y2: bounds.y + bounds.height,
          }
        : {
            x: bounds.x,
            y: bounds.y,
            width: bounds.width,
            height: bounds.height,
          };
      const oldDimensions =
        previousBounds && entry.element.isConnected
          ? degenerate
            ? {
                x1: previousBounds.x,
                y1: previousBounds.y,
                x2: previousBounds.x + previousBounds.width,
                y2: previousBounds.y + previousBounds.height,
              }
            : {
                x: previousBounds.x,
                y: previousBounds.y,
                width: previousBounds.width,
                height: previousBounds.height,
              }
          : undefined;
      for (const [key, value] of Object.entries(dimensions))
        if (
          !oldDimensions ||
          oldDimensions[key as keyof typeof oldDimensions] !== value
        )
          entry.element.setAttribute(key, String(value));
      entry.object = item;
    }
    objectOutlines.append(additions);
  }
  const single = window.document.createElementNS(ns, 'g');
  const outline = window.document.createElementNS(ns, 'rect');
  outline.classList.add('selection-outline');
  const stem = window.document.createElementNS(ns, 'line');
  stem.classList.add('selection-stem');
  const squares = Array.from({ length: 8 }, (_, index) => {
    const square = window.document.createElementNS(ns, 'rect');
    square.classList.add('selection-handle');
    square.dataset.handle = String(index);
    return square;
  });
  const rotation = window.document.createElementNS(ns, 'circle');
  rotation.classList.add('selection-handle');
  rotation.dataset.handle = 'rotation';
  const lineCentre = window.document.createElementNS(ns, 'rect');
  lineCentre.classList.add('selection-handle');
  lineCentre.dataset.handle = 'line-centre';
  // The stem precedes the squares so the top midpoint stays clean.
  single.append(outline, stem, ...squares, rotation);
  const arcControls = window.document.createElementNS(ns, 'g');
  arcControls.classList.add('arc-controls');
  overlay.append(objectOutlines, single, arcControls);

  /** Repositions feedback from document geometry and the current pixel scale. */
  function render(): void {
    const previewIds = selection.getPreviewIds();
    const ids = previewIds ?? selection.getSelectedIds();
    const selectedIds = new Set(ids);
    const selected = document.objects.filter(
      (item) => selectedIds.has(item.id) && document.canEditLayer(item.layerId),
    );
    // Selection decorations belong only to Select mode, never to drawing tools.
    if (tools.getActive() !== 'select' || !selected.length) {
      renderObjectOutlines([], false);
      overlay.setAttribute('display', 'none');
      return;
    }
    overlay.removeAttribute('display');
    overlay.classList.toggle('is-marquee-preview', previewIds !== null);
    // Individual canvas-aligned bounds supplement the group frame and marquee.
    renderObjectOutlines(selected, selected.length > 1 || previewIds !== null);
    if (previewIds !== null) {
      single.setAttribute('display', 'none');
      arcControls.setAttribute('display', 'none');
      return;
    }
    const arc = selected.length === 1 ? circularArc(selected[0]) : undefined;
    const scale = navigation.getViewport().scale;
    // SVG labels stay screen-sized while following the shared, relative UI type size.
    overlay.style.setProperty('--canvas-view-scale', String(scale));
    if (arc && selection.getArcTransformId() !== selected[0].id) {
      single.setAttribute('display', 'none');
      arcControls.removeAttribute('display');
      const points = arcHandles(arc);
      const guide = window.document.createElementNS(ns, 'path');
      guide.classList.add('arc-guide');
      guide.setAttribute(
        'd',
        `M ${points[1].x} ${points[1].y} L ${points[0].x} ${points[0].y} L ${points[2].x} ${points[2].y}`,
      );
      const children: SVGElement[] = [guide];
      const size = 9 / scale;
      points.forEach((point, index) => {
        const handle = window.document.createElementNS(
          ns,
          index === 0 ? 'circle' : 'rect',
        );
        handle.classList.add('arc-control');
        handle.dataset.arcHandle = ['move', 'rotate', 'sweep', 'radius'][index];
        if (index === 0) {
          handle.setAttribute('cx', String(point.x));
          handle.setAttribute('cy', String(point.y));
          handle.setAttribute('r', String(size / 2));
        } else {
          handle.setAttribute('x', String(point.x - size / 2));
          handle.setAttribute('y', String(point.y - size / 2));
          handle.setAttribute('width', String(size));
          handle.setAttribute('height', String(size));
          // Keep the radius diamond at a fixed screen angle as the arc rotates.
          if (index === 3)
            handle.setAttribute(
              'transform',
              `rotate(45 ${point.x} ${point.y})`,
            );
        }
        const label = window.document.createElementNS(ns, 'text');
        label.classList.add('arc-control-label');
        label.setAttribute('x', String(point.x + 12 / scale));
        label.setAttribute('y', String(point.y + 4 / scale));
        label.textContent = ['Move', 'Rotate', 'Sweep', 'Radius'][index];
        children.push(handle, label);
      });
      arcControls.replaceChildren(...children);
      return;
    }
    arcControls.setAttribute('display', 'none');
    single.removeAttribute('display');
    let x = Infinity,
      y = Infinity,
      right = -Infinity,
      bottom = -Infinity;
    for (const item of selected) {
      const bounds = boundsFor(item);
      x = Math.min(x, bounds.x);
      y = Math.min(y, bounds.y);
      right = Math.max(right, bounds.x + bounds.width);
      bottom = Math.max(bottom, bounds.y + bounds.height);
    }
    const object = { x, y, width: right - x, height: bottom - y, rotation: 0 };
    const singleLine = selected.length === 1 && selected[0].type === 'line';
    if (singleLine) {
      const [start, end, centre, rotate] = lineSelectionHandles(
        selected[0],
        scale,
      );
      const size = 8 / scale;
      outline.setAttribute('display', 'none');
      squares.forEach((square, index) => {
        if (index !== 0 && index !== 1) {
          square.setAttribute('display', 'none');
          return;
        }
        square.removeAttribute('display');
        const point = index === 0 ? start : end;
        for (const [key, value] of Object.entries({
          x: point.x - size / 2,
          y: point.y - size / 2,
          width: size,
          height: size,
        }))
          square.setAttribute(key, String(value));
      });
      if (lineCentre.parentNode !== single) single.append(lineCentre);
      for (const [key, value] of Object.entries({
        x: centre.x - size / 2,
        y: centre.y - size / 2,
        width: size,
        height: size,
      }))
        lineCentre.setAttribute(key, String(value));
      for (const [key, value] of Object.entries({
        x1: centre.x,
        y1: centre.y,
        x2: rotate.x,
        y2: rotate.y,
      }))
        stem.setAttribute(key, String(value));
      rotation.setAttribute('cx', String(rotate.x));
      rotation.setAttribute('cy', String(rotate.y));
      rotation.setAttribute('r', String(5 / scale));
      return;
    }
    outline.removeAttribute('display');
    lineCentre.remove();
    const { width, height } = object;
    single.removeAttribute('transform');
    for (const [key, value] of Object.entries({ x, y, width, height }))
      outline.setAttribute(key, String(value));
    // Dimensions below are screen pixels converted into document millimetres.
    const size = 8 / scale;
    const midX = x + width / 2;
    const midY = y + height / 2;
    const handleY = y - ROTATION_HANDLE_OFFSET / scale;
    for (const [key, value] of Object.entries({
      x1: midX,
      y1: y,
      x2: midX,
      y2: handleY,
    }))
      stem.setAttribute(key, String(value));
    const positions = [
      [x, y],
      [midX, y],
      [x + width, y],
      [x + width, midY],
      [x + width, y + height],
      [midX, y + height],
      [x, y + height],
      [x, midY],
    ];
    squares.forEach((square, index) => {
      if (selectionHandleVisible(object, index, scale))
        square.removeAttribute('display');
      else square.setAttribute('display', 'none');
      const [cx, cy] = positions[index];
      for (const [key, value] of Object.entries({
        x: cx - size / 2,
        y: cy - size / 2,
        width: size,
        height: size,
      }))
        square.setAttribute(key, String(value));
    });
    rotation.setAttribute('cx', String(midX));
    rotation.setAttribute('cy', String(handleY));
    rotation.setAttribute('r', String(5 / scale));
  }

  const unsubscribe = [
    selection.subscribe(render),
    tools.subscribe(render),
    navigation.subscribe(render),
    document.subscribe(render),
  ];
  signal.addEventListener(
    'abort',
    () => unsubscribe.forEach((remove) => remove()),
    { once: true },
  );
  render();
  return overlay;
}

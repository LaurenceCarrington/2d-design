// Applies or removes solid, pattern and gradient fill on closed shapes and previews the targeted interior.
import type { KeyboardControls } from '../app/keyboard-controls';
import { isPaintTool, type ToolState } from '../app/tool-state';
import {
  objectsInPaintOrder,
  type DesignDocument,
  type RectangleObject,
  type DocumentPoint,
} from '../document/document';
import {
  containsVisibleFill,
  containsFillPoint,
  independentFillArea,
  fillBoundaries,
  findEnclosedFillTarget,
  shapeFills,
  sameFillRegion,
} from '../geometry/fill-hit';
import { isClosedFillShape } from '../geometry/shape-geometry';
import {
  buildFillRegion,
  type FillRegionGeometry,
} from '../geometry/fill-region';
import type { CanvasNavigation } from '../rendering/navigation';
import { createShapeSvg } from '../rendering/shape-svg';
import { createFillPaintSvg, fillPaintOpacity } from '../rendering/fill-paint-svg';
import { createFillMask } from '../rendering/fill-mask';
import { screenToWorld } from '../rendering/viewport';

/** Installs the fill and delete-fill tools' hover previews and undoable click actions. */
export function enableFillColourTool(
  svg: SVGSVGElement,
  document: DesignDocument,
  navigation: CanvasNavigation,
  keyboard: KeyboardControls,
  tools: ToolState,
  signal: AbortSignal,
): { cancel: () => void } {
  const preview = window.document.createElementNS(
    'http://www.w3.org/2000/svg',
    'g',
  );
  preview.classList.add('fill-colour-preview');
  preview.setAttribute('aria-hidden', 'true');
  const definitions = window.document.createElementNS(
    'http://www.w3.org/2000/svg',
    'defs',
  );
  const maskId = `fill-hover-${crypto.randomUUID()}`;
  svg.append(definitions);
  svg.append(preview);
  let pointer: { x: number; y: number } | undefined;
  let gesture:
    | {
        id: string;
        pointerId: number;
        x: number;
        y: number;
        area?: RectangleObject;
      }
    | undefined;
  let cachedRegion:
    | { key: string; geometry: FillRegionGeometry; area: RectangleObject }
    | undefined;
  /** Chooses the paint settings without coupling region geometry to the panel. */
  function activeFill() {
    const mode = tools.getActive();
    return mode === 'fill-pattern'
      ? tools.getPatternFill()
      : mode === 'fill-gradient'
        ? tools.getGradientFill()
        : tools.getFill();
  }
  /** Resolves and reuses the precise connected area until the pointer leaves it. */
  function resolveRegion(
    target: RectangleObject,
    boundaries: { inclusions: string[]; exclusions: string[] },
    visible: readonly RectangleObject[],
    point: DocumentPoint,
  ) {
    const key = JSON.stringify([
      target.id,
      boundaries.inclusions,
      boundaries.exclusions,
    ]);
    if (
      cachedRegion?.key === key &&
      containsFillPoint(cachedRegion.area, point)
    )
      return cachedRegion;
    const inclusions = visible.filter((shape) =>
      boundaries.inclusions.includes(shape.id),
    );
    const exclusions = visible.filter((shape) =>
      boundaries.exclusions.includes(shape.id),
    );
    const geometry = buildFillRegion(target, inclusions, exclusions, point);
    if (!geometry) return;
    const { bounds, contours } = geometry;
    const area: RectangleObject = {
      id: target.id,
      layerId: target.layerId,
      name: target.name,
      type: 'fill-region',
      ...bounds,
      basis: {
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height,
      },
      contours,
    };
    cachedRegion = { key, geometry, area };
    return cachedRegion;
  }
  /** Finds the editable connected area under the actual pointer in document coordinates. */
  function hitAt(x: number, y: number) {
    const bounds = svg.getBoundingClientRect();
    if (
      x < bounds.left ||
      x > bounds.right ||
      y < bounds.top ||
      y > bounds.bottom
    )
      return;
    const visible = objectsInPaintOrder(document).filter((shape) =>
      document.isLayerVisible(shape.layerId),
    );
    const point = screenToWorld(
      { x: x - bounds.left, y: y - bounds.top },
      navigation.getViewport(),
    );
    const existingFills = [...visible]
      .reverse()
      .filter(
        (shape) =>
          shape.type === 'fill-region' &&
          document.canEditLayer(shape.layerId) &&
          containsVisibleFill(shape, point, visible),
      );
    if (tools.getActive() === 'delete-fill') {
      const existing = existingFills[0];
      if (existing)
        return {
          shape: existing,
          exclusions: [],
          inclusions: [],
          index: 0,
          point,
        };
      for (const shape of [...visible].reverse()) {
        if (!document.canEditLayer(shape.layerId)) continue;
        const fills = shapeFills(shape);
        for (let index = fills.length - 1; index >= 0; index--) {
          const fill = fills[index];
          if (containsVisibleFill({ ...shape, fill }, point, visible))
            return {
              shape,
              exclusions: fill.exclusions ?? [],
              inclusions: fill.inclusions ?? [],
              index,
              point,
            };
        }
        if (
          shape.type === 'text' &&
          shape.fill === undefined &&
          containsVisibleFill(shape, point, visible)
        )
          return { shape, exclusions: [], inclusions: [], index: -1, point };
      }
      return;
    }
    const existing = existingFills.reduce<RectangleObject | undefined>(
      (best, shape) =>
        !best || independentFillArea(shape) < independentFillArea(best)
          ? shape
          : best,
      undefined,
    );
    const target = findEnclosedFillTarget(visible, point);
    if (!target || !document.canEditLayer(target.layerId))
      return existing
        ? { shape: existing, exclusions: [], inclusions: [], index: 0, point }
        : undefined;
    const boundaries = fillBoundaries(target, visible, point);
    const region = resolveRegion(target, boundaries, visible, point);
    if (!region) return;
    if (existing) {
      const currentArea = independentFillArea(existing);
      const targetArea = independentFillArea(region.area);
      // A smaller enclosed detail takes priority over a fill covering the background.
      if (targetArea >= currentArea * (1 - 1e-9))
        return {
          shape: existing,
          exclusions: [],
          inclusions: [],
          index: 0,
          point,
        };
    }
    const candidate = { color: '', opacity: 1, ...boundaries };
    for (const shape of [...visible].reverse()) {
      if (shape.type === 'fill-region' || !document.canEditLayer(shape.layerId))
        continue;
      const fills = shapeFills(shape);
      const index = fills.findIndex((fill) =>
        sameFillRegion(target, candidate, shape, fill),
      );
      if (index >= 0)
        return {
          shape,
          exclusions: fills[index].exclusions ?? [],
          inclusions: fills[index].inclusions ?? [],
          index,
          point,
          previewShape: region.area,
        };
    }
    return {
      shape: target,
      ...boundaries,
      index: -1,
      point,
      previewShape: region.area,
      geometry: region.geometry,
    };
  }
  /** Draws the targeted interior in the active tool's feedback colour. */
  function render(): void {
    const mode = tools.getActive();
    const hit =
      (isPaintTool(mode) || mode === 'delete-fill') &&
      !keyboard.isSpaceHeld() &&
      pointer
        ? hitAt(pointer.x, pointer.y)
        : undefined;
    preview.classList.toggle('is-delete-fill', mode === 'delete-fill');
    definitions.replaceChildren();
    if (hit) {
      const element = createShapeSvg(hit.previewShape ?? hit.shape);
      const exclusions = document.objects.filter(
        (object) =>
          hit.exclusions.includes(object.id) &&
          document.isLayerVisible(object.layerId) &&
          isClosedFillShape(object),
      );
      const inclusions = document.objects.filter(
        (object) =>
          hit.inclusions.includes(object.id) &&
          document.isLayerVisible(object.layerId) &&
          isClosedFillShape(object),
      );
      if (!hit.previewShape && (exclusions.length || inclusions.length)) {
        definitions.append(
          createFillMask(maskId, hit.shape, exclusions, inclusions),
        );
        element.setAttribute('mask', `url(#${maskId})`);
      }
      preview.replaceChildren(element);
      if (mode === 'fill-pattern' || mode === 'fill-gradient') {
        const fill = activeFill();
        const target = hit.previewShape ?? hit.shape;
        const id = `paint-hover-${maskId}`;
        const paint = createFillPaintSvg(id, fill, target);
        if (paint) {
          definitions.append(paint);
          const painted = element.cloneNode(true) as SVGElement;
          painted.setAttribute('fill', `url(#${id})`);
          painted.setAttribute('fill-opacity', String(fillPaintOpacity(fill)));
          preview.append(painted);
        }
      }
    } else preview.replaceChildren();
    if (hit) preview.dataset.objectId = hit.shape.id;
    else delete preview.dataset.objectId;
  }
  /** Clears temporary interaction state when the tool or navigation changes. */
  function cancel(): void {
    const id = gesture?.pointerId;
    gesture = undefined;
    pointer = undefined;
    preview.replaceChildren();
    definitions.replaceChildren();
    delete preview.dataset.objectId;
    if (id !== undefined && svg.hasPointerCapture(id))
      svg.releasePointerCapture(id);
  }
  svg.addEventListener(
    'pointermove',
    (event) => {
      if (
        (!isPaintTool(tools.getActive()) &&
          tools.getActive() !== 'delete-fill') ||
        keyboard.isSpaceHeld()
      )
        return;
      pointer = { x: event.clientX, y: event.clientY };
      render();
    },
    { signal },
  );
  svg.addEventListener(
    'pointerleave',
    () => {
      if (!gesture) {
        pointer = undefined;
        render();
      }
    },
    { signal },
  );
  svg.addEventListener(
    'pointerdown',
    (event) => {
      if (
        (!isPaintTool(tools.getActive()) &&
          tools.getActive() !== 'delete-fill') ||
        keyboard.isSpaceHeld() ||
        event.button !== 0 ||
        !event.isPrimary ||
        gesture
      )
        return;
      const hit = hitAt(event.clientX, event.clientY);
      if (!hit) return;
      event.preventDefault();
      svg.focus();
      gesture = {
        id: hit.shape.id,
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        area: hit.previewShape,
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
      gesture = undefined;
      if (svg.hasPointerCapture(event.pointerId))
        svg.releasePointerCapture(event.pointerId);
      if (
        clicked &&
        hit?.shape.id === current.id &&
        (!current.area || containsFillPoint(current.area, hit.point)) &&
        !keyboard.isSpaceHeld()
      ) {
        const { shape } = hit;
        if (shape.type === 'fill-region') {
          if (tools.getActive() === 'delete-fill')
            document.removeObject(shape.id);
          else
            document.updateObject(shape.id, {
              ...shape,
              fill: activeFill(),
            });
          pointer = { x: event.clientX, y: event.clientY };
          render();
          return;
        }
        if (
          isPaintTool(tools.getActive()) &&
          hit.index < 0 &&
          'point' in hit &&
          hit.point
        ) {
          const region = 'geometry' in hit ? hit.geometry : undefined;
          if (region)
            document.addFillRegion(
              region.bounds,
              region.contours,
              activeFill(),
              shape.layerId,
            );
          pointer = { x: event.clientX, y: event.clientY };
          render();
          return;
        }
        const fills = shapeFills(shape);
        if (tools.getActive() === 'delete-fill') {
          if (hit.index >= 0) fills.splice(hit.index, 1);
        } else {
          const fill = {
            ...activeFill(),
            ...(hit.exclusions.length ? { exclusions: hit.exclusions } : {}),
            ...(hit.inclusions.length ? { inclusions: hit.inclusions } : {}),
          };
          if (hit.index >= 0) fills[hit.index] = fill;
          else fills.push(fill);
        }
        const { fill: _fill, fillRegions: _regions, ...outline } = shape;
        const next = {
          ...outline,
          ...(fills.length
            ? { fill: fills[0] }
            : shape.type === 'text'
              ? { fill: null }
              : {}),
          ...(fills.length > 1 ? { fillRegions: fills.slice(1) } : {}),
        };
        if (JSON.stringify(next) !== JSON.stringify(shape))
          document.updateObject(shape.id, next);
      }
      pointer = { x: event.clientX, y: event.clientY };
      render();
    },
    { signal },
  );
  svg.addEventListener('pointercancel', cancel, { signal });
  svg.addEventListener(
    'lostpointercapture',
    () => {
      if (gesture) cancel();
    },
    { signal },
  );
  const unsubscribers = [
    tools.subscribe(cancel),
    keyboard.onSpaceChange((held) => {
      if (held) cancel();
    }),
    keyboard.onFocusLost(cancel),
    keyboard.registerCommand('Escape', () => {
      if (tools.getActive() !== 'delete-fill') return false;
      if (gesture) cancel();
      else tools.setActive('select');
      return true;
    }),
    document.subscribe(() => {
      cachedRegion = undefined;
      render();
    }),
    navigation.subscribe(render),
  ];
  signal.addEventListener(
    'abort',
    () => {
      cancel();
      unsubscribers.forEach((unsubscribe) => unsubscribe());
    },
    { once: true },
  );
  return { cancel };
}

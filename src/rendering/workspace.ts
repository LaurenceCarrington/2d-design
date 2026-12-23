// Renders the visible document and selection overlay in an SVG workspace.
import { objectsInPaintOrder, type DesignDocument } from '../document/document';
import { historyAction, type KeyboardControls } from '../app/keyboard-controls';
import { enableMeasurementTool } from '../tools/measurement-tool';
import { isMeasurement, isPaintTool, type ToolState } from '../app/tool-state';
import type { SelectionState } from '../app/selection-state';
import type { GuideSettingsState } from '../app/guide-settings';
import { attachWorkArea } from './work-area';
import type { GridSettingsState } from '../app/grid-settings';
import { createGridOverlay } from './grid-overlay';
import { createGridSnapIndicator } from './grid-snap-indicator';
import { screenToWorld } from './viewport';
import { enableCanvasNavigation, type CanvasNavigation } from './navigation';
import { createSelectionOverlay } from './selection-overlay';
import { enableSelectTool, type GroupMovePreview } from '../tools/select-tool';
import { enableRectangleTool } from '../tools/rectangle-tool';
import { enablePolylineTool } from '../tools/polyline-tool';
import { enableFreehandTool } from '../tools/freehand-tool';
import { enableArcTool } from '../tools/arc-tool';
import {
  enableNodeEditTool,
  type NodeEditControls,
} from '../tools/node-edit-tool';
import { enableLineDeleteTool } from '../tools/line-delete-tool';
import { enableDissectTool } from '../tools/dissect-tool';
import { enableTextGuide } from '../tools/text-guide-tool';
import { enableTextTool } from '../tools/text-tool';
import { enableFillColourTool } from '../tools/fill-colour-tool';
import fillCursor from '@phosphor-icons/core/regular/paint-bucket.svg?raw';
import deleteFillCursor from '@phosphor-icons/core/regular/eraser.svg?raw';
import { createShapeSvg, updateShapeSvg } from './shape-svg';
import { createFillPaintSvg, fillPaintOpacity } from './fill-paint-svg';
import { createFillMask } from './fill-mask';
import { isClosedFillShape } from '../geometry/shape-geometry';
import type { RectangleObject, ShapeFill } from '../document/document';

/** Workspace element exposed to the application. */
export interface Workspace {
  readonly element: SVGSVGElement;
  readonly navigation: CanvasNavigation;
  readonly guides: GuideSettingsState;
  readonly nodeEditing: NodeEditControls;
  undo(): void;
  redo(): void;
  cancelGesture(): void;
}

/** Creates an SVG workspace with independent viewport navigation. */
export function createWorkspace(
  document: DesignDocument,
  keyboard: KeyboardControls,
  tools: ToolState,
  selection: SelectionState,
  gridSettings: GridSettingsState,
  guides: GuideSettingsState,
  signal: AbortSignal,
): Workspace {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = window.document.createElementNS(ns, 'svg');
  svg.setAttribute('role', 'img');
  svg.setAttribute(
    'aria-label',
    `Drawing canvas, coordinates in ${document.unit}`,
  );
  // Programmatic focus lets drawing shortcuts work without adding a Tab stop.
  svg.setAttribute('tabindex', '-1');
  svg.classList.add('workspace');
  // Mirror the bucket and leave room for a white outline. The droplet tip at
  // (24, 160) maps to approximately (3, 15) CSS pixels in the padded viewBox.
  const cursorSvg = fillCursor
    .replace(
      'viewBox="0 0 256 256"',
      'width="24" height="24" viewBox="-12 -12 280 280"',
    )
    .replace(
      '<path ',
      '<g transform="translate(256 0) scale(-1 1)" stroke="white" stroke-width="24" stroke-linejoin="round" paint-order="stroke fill"><path ',
    )
    .replace('</svg>', '</g></svg>')
    .replace('currentColor', '#171717');
  svg.style.setProperty(
    '--fill-cursor',
    `url("data:image/svg+xml,${encodeURIComponent(cursorSvg)}") 3 15, crosshair`,
  );
  const eraserSvg = deleteFillCursor
    .replace('<svg ', '<svg width="32" height="32" ')
    .replace('currentColor', '#171717');
  svg.style.setProperty(
    '--delete-fill-cursor',
    `url("data:image/svg+xml,${encodeURIComponent(eraserSvg)}") 4 27, crosshair`,
  );
  const grid = createGridOverlay();
  svg.append(grid.element);
  const fillDefinitions = window.document.createElementNS(ns, 'defs');
  svg.append(fillDefinitions);
  const artwork = window.document.createElementNS(ns, 'g');
  artwork.classList.add('artwork');
  svg.append(artwork);
  const extraFills = window.document.createElementNS(ns, 'g');
  extraFills.setAttribute('pointer-events', 'none');
  svg.append(extraFills);
  // Masked fills need their original outlines drawn independently of the mask.
  const fillOutlines = window.document.createElementNS(ns, 'g');
  fillOutlines.classList.add('fill-boundary-outlines');
  svg.append(fillOutlines);
  const shapes = new Map<
    string,
    { object: RectangleObject; element: SVGElement; color: string | undefined }
  >();
  let highlightedIds = new Set<string>();

  /** Keeps live and committed selection highlights independent of artwork data. */
  function updateSelectionHighlights(): void {
    const candidates =
      tools.getActive() === 'select'
        ? (selection.getPreviewIds() ?? selection.getSelectedIds())
        : [];
    const next = new Set(
      candidates.filter((id) => {
        const entry = shapes.get(id);
        return entry && document.canEditLayer(entry.object.layerId);
      }),
    );
    for (const id of highlightedIds)
      if (!next.has(id))
        shapes.get(id)?.element.classList.remove('is-selected');
    for (const id of next)
      if (!highlightedIds.has(id))
        shapes.get(id)?.element.classList.add('is-selected');
    highlightedIds = next;
    for (const outline of fillOutlines.children)
      outline.classList.toggle(
        'is-selected',
        next.has((outline as SVGElement).dataset.outlineId ?? ''),
      );
  }

  /** Registers an SVG paint definition for patterned and gradient fills. */
  function fillPaint(object: RectangleObject, fill: ShapeFill): string {
    if (!fill.pattern && !fill.gradient) return fill.color;
    const id = `fill-paint-${crypto.randomUUID()}`;
    const paint = createFillPaintSvg(id, fill, object);
    if (!paint) return fill.color;
    fillDefinitions.append(paint);
    return `url(#${id})`;
  }

  /** Reuses unchanged SVG nodes while reconciling visibility, geometry and paint order. */
  function renderArtwork(): void {
    const layers = new Map(document.layers.map((layer) => [layer.id, layer]));
    const ordered = objectsInPaintOrder(document).filter(
      (object) => layers.get(object.layerId)?.visible !== false,
    );
    const present = new Set(ordered.map((object) => object.id));
    const visibleObjects = new Map(
      ordered.map((object) => [object.id, object]),
    );
    fillDefinitions.replaceChildren();
    fillOutlines.replaceChildren();
    extraFills.replaceChildren();
    for (const [id, entry] of shapes) {
      if (!present.has(id)) {
        entry.element.remove();
        shapes.delete(id);
      }
    }
    const hasExtraFills = ordered.some((object) => object.fillRegions?.length);
    let next = artwork.firstElementChild;
    for (const object of ordered) {
      const color = layers.get(object.layerId)?.color;
      let entry = shapes.get(object.id);
      if (!entry || entry.object.type !== object.type) {
        const element = createShapeSvg(object);
        element.dataset.objectId = object.id;
        element.dataset.objectType = object.type;
        if (highlightedIds.has(object.id)) element.classList.add('is-selected');
        if (entry) {
          if (next === entry.element) next = entry.element.nextElementSibling;
          entry.element.remove();
        }
        entry = { object, element, color: undefined };
        shapes.set(object.id, entry);
      } else if (entry.object !== object) {
        updateShapeSvg(entry.element, object, entry.object);
        entry.object = object;
      }
      if (object.fill) {
        entry.element.dataset.hasFill = 'true';
        entry.element.style.setProperty(
          '--object-fill',
          fillPaint(object, object.fill),
        );
        entry.element.style.setProperty(
          '--object-fill-opacity',
          String(fillPaintOpacity(object.fill)),
        );
        const exclusions = (object.fill.exclusions ?? []).flatMap((id) => {
          const shape = visibleObjects.get(id);
          return shape && isClosedFillShape(shape) ? [shape] : [];
        });
        const inclusions = (object.fill.inclusions ?? []).flatMap((id) => {
          const shape = visibleObjects.get(id);
          return shape && isClosedFillShape(shape) ? [shape] : [];
        });
        if (exclusions.length || object.fill.inclusions?.length) {
          const id = `fill-mask-${crypto.randomUUID()}`;
          fillDefinitions.append(
            createFillMask(
              id,
              object,
              exclusions,
              inclusions,
              inclusions.length !== (object.fill.inclusions?.length ?? 0),
            ),
          );
          entry.element.setAttribute('mask', `url(#${id})`);
          if (object.type !== 'text') {
            const outline = createShapeSvg(object);
            outline.dataset.outlineId = object.id;
            if (color) outline.style.setProperty('--artwork-stroke', color);
            outline.classList.toggle(
              'is-selected',
              highlightedIds.has(object.id),
            );
            fillOutlines.append(outline);
          }
        } else entry.element.removeAttribute('mask');
      } else {
        delete entry.element.dataset.hasFill;
        entry.element.style.removeProperty('--object-fill');
        entry.element.style.removeProperty('--object-fill-opacity');
        entry.element.removeAttribute('mask');
      }
      for (const fill of object.fillRegions ?? []) {
        const element = createShapeSvg(object);
        element.setAttribute('fill', fillPaint(object, fill));
        element.setAttribute('fill-opacity', String(fillPaintOpacity(fill)));
        element.setAttribute('fill-rule', 'evenodd');
        element.setAttribute('stroke', 'none');
        const exclusions = (fill.exclusions ?? []).flatMap((id) => {
          const boundary = visibleObjects.get(id);
          return boundary && isClosedFillShape(boundary) ? [boundary] : [];
        });
        const inclusions = (fill.inclusions ?? []).flatMap((id) => {
          const boundary = visibleObjects.get(id);
          return boundary && isClosedFillShape(boundary) ? [boundary] : [];
        });
        if (exclusions.length || fill.inclusions?.length) {
          const id = `fill-mask-${crypto.randomUUID()}`;
          fillDefinitions.append(
            createFillMask(
              id,
              object,
              exclusions,
              inclusions,
              inclusions.length !== (fill.inclusions?.length ?? 0),
            ),
          );
          element.setAttribute('mask', `url(#${id})`);
        }
        extraFills.append(element);
      }
      if (
        hasExtraFills &&
        object.type !== 'text' &&
        object.type !== 'image' &&
        !fillOutlines.querySelector(
          `[data-outline-id="${CSS.escape(object.id)}"]`,
        )
      ) {
        const outline = createShapeSvg(object);
        outline.dataset.outlineId = object.id;
        if (color) outline.style.setProperty('--artwork-stroke', color);
        outline.classList.toggle('is-selected', highlightedIds.has(object.id));
        fillOutlines.append(outline);
      }
      entry.element.toggleAttribute(
        'data-unfilled-text',
        object.type === 'text' && object.fill === null,
      );
      if (entry.color !== color) {
        if (color) entry.element.style.setProperty('--artwork-stroke', color);
        else entry.element.style.removeProperty('--artwork-stroke');
        entry.color = color;
      }
      if (entry.element !== next) artwork.insertBefore(entry.element, next);
      next = entry.element.nextElementSibling;
    }
  }
  /** Reflects the active drawing tool without affecting pan cursors. */
  function updateToolCursor(): void {
    const mode = tools.getActive();
    svg.classList.toggle(
      'is-drawing',
      mode !== null && mode !== 'select' && mode !== 'node-edit',
    );
    svg.classList.toggle('is-freehand', mode === 'freehand');
    svg.classList.toggle(
      'is-fill-colour',
      isPaintTool(mode),
    );
    svg.classList.toggle('is-delete-fill', mode === 'delete-fill');
  }
  const unsubscribeCursor = tools.subscribe(updateToolCursor);
  const unsubscribeHighlightTool = tools.subscribe(updateSelectionHighlights);
  const unsubscribeHighlights = selection.subscribe(updateSelectionHighlights);
  signal.addEventListener('abort', unsubscribeCursor, { once: true });
  signal.addEventListener('abort', unsubscribeHighlightTool, { once: true });
  signal.addEventListener('abort', unsubscribeHighlights, { once: true });
  updateToolCursor();
  const unsubscribe = document.subscribe(renderArtwork);
  signal.addEventListener('abort', unsubscribe, { once: true });
  renderArtwork();
  let cancelSelect: (() => void) | undefined;
  let cancelRectangle: (() => void) | undefined;
  let polyline: ReturnType<typeof enablePolylineTool> | undefined;
  let cancelFreehand: (() => void) | undefined;
  let arc: ReturnType<typeof enableArcTool> | undefined;
  let lineDelete: ReturnType<typeof enableLineDeleteTool> | undefined;
  let dissect: ReturnType<typeof enableDissectTool> | undefined;
  let cancelNodes: (() => void) | undefined;
  let textTool: ReturnType<typeof enableTextTool> | undefined;
  let cancelTextGuide: (() => void) | undefined;
  let clearSnap = () => {};
  const navigation = enableCanvasNavigation(svg, keyboard, signal, () => {
    cancelTextGuide?.();
    clearSnap();
    cancelSelect?.();
    cancelNodes?.();
    cancelRectangle?.();
    polyline?.pause();
    cancelFreehand?.();
    arc?.pause();
    lineDelete?.pause();
    dissect?.pause();
  });
  /** Updates the view-only grid when preferences or the viewport change. */
  function updateGrid(): void {
    const bounds = svg.getBoundingClientRect();
    grid.update(
      gridSettings.get(),
      guides.get(),
      navigation.getViewport(),
      bounds.width,
      bounds.height,
    );
  }
  const unsubscribeGridSettings = gridSettings.subscribe(updateGrid);
  const unsubscribeGridViewport = navigation.subscribe(updateGrid);
  /** Keeps physical stroke styles in screen pixels without re-rendering each object. */
  function updateStrokeScale(): void {
    svg.style.setProperty(
      '--viewport-scale',
      String(navigation.getViewport().scale),
    );
  }
  const unsubscribeStrokeScale = navigation.subscribe(updateStrokeScale);
  signal.addEventListener('abort', unsubscribeStrokeScale, { once: true });
  updateStrokeScale();
  signal.addEventListener('abort', unsubscribeGridSettings, { once: true });
  signal.addEventListener('abort', unsubscribeGridViewport, { once: true });
  updateGrid();
  attachWorkArea(svg, navigation, guides, signal);
  const snapping = createGridSnapIndicator(
    svg,
    gridSettings,
    document,
    navigation,
    signal,
    () =>
      !isPaintTool(tools.getActive()) &&
      tools.getActive() !== 'delete-fill',
  );
  clearSnap = snapping.clear;
  // Show drawing candidates under the idle pointer without affecting canvas input.
  svg.addEventListener(
    'pointermove',
    (event) => {
      const mode = tools.getActive();
      if (
        !mode ||
        isMeasurement(mode) ||
        mode === 'select' ||
        mode === 'node-edit' ||
        mode === 'click-contour' ||
        mode === 'line-delete' ||
        mode === 'dissect' ||
        isPaintTool(mode) ||
        mode === 'delete-fill' ||
        keyboard.isSpaceHeld() ||
        event.buttons !== 0
      )
        return;
      const bounds = svg.getBoundingClientRect();
      snapping.snap(
        screenToWorld(
          { x: event.clientX - bounds.left, y: event.clientY - bounds.top },
          navigation.getViewport(),
        ),
      );
    },
    { signal },
  );
  const clearSnapOnTool = tools.subscribe(snapping.clear);
  const clearSnapOnFocusLoss = keyboard.onFocusLost(snapping.clear);
  signal.addEventListener('abort', clearSnapOnTool, { once: true });
  signal.addEventListener('abort', clearSnapOnFocusLoss, { once: true });
  let movingOverlay: SVGGElement | null = null;
  let movingGroups: SVGGElement[] = [];
  const groupMovePreview: GroupMovePreview = {
    /** Consecutive selected artwork can share translations without changing paint order. */
    begin(ids) {
      if (ids.length < 256 || ids.some((id) => !shapes.has(id))) return false;
      // An open Properties panel needs individual live document values.
      if (
        window.document.querySelector(
          '.floating-menu[aria-label="Properties menu"]:popover-open',
        )
      )
        return false;
      movingOverlay = svg.querySelector<SVGGElement>('.selection-overlay');
      if (!movingOverlay) return false;
      if (ids.length === shapes.size) return true;
      const selected = new Set(ids);
      const children = Array.from(artwork.children) as SVGElement[];
      let runs = 0;
      let previousSelected = false;
      for (const child of children) {
        const currentSelected = selected.has(child.dataset.objectId ?? '');
        if (currentSelected && !previousSelected) runs++;
        previousSelected = currentSelected;
      }
      // Highly interleaved selections retain the regular renderer and exact paint order.
      if (runs > 32) {
        movingOverlay = null;
        return false;
      }
      let group: SVGGElement | undefined;
      for (const child of children) {
        if (!selected.has(child.dataset.objectId ?? '')) {
          group = undefined;
          continue;
        }
        if (!group) {
          group = window.document.createElementNS(ns, 'g');
          group.dataset.groupPreview = '';
          artwork.insertBefore(group, child);
          movingGroups.push(group);
        }
        group.append(child);
      }
      return true;
    },
    /** Translates both artwork and non-interactive feedback in document millimetres. */
    update(dx, dy) {
      const transform = `translate(${dx} ${dy})`;
      if (movingGroups.length)
        movingGroups.forEach((group) =>
          group.setAttribute('transform', transform),
        );
      else artwork.setAttribute('transform', transform);
      movingOverlay?.setAttribute('transform', transform);
    },
    /** Clears the temporary translation before returning to normal rendering. */
    end() {
      artwork.removeAttribute('transform');
      for (const group of movingGroups) {
        while (group.firstChild) artwork.insertBefore(group.firstChild, group);
        group.remove();
      }
      movingGroups = [];
      movingOverlay?.removeAttribute('transform');
      movingOverlay = null;
    },
  };
  cancelSelect = enableSelectTool(
    svg,
    document,
    navigation,
    keyboard,
    tools,
    selection,
    snapping,
    signal,
    groupMovePreview,
  );
  cancelRectangle = enableRectangleTool(
    svg,
    document,
    navigation,
    keyboard,
    tools,
    selection,
    snapping,
    signal,
  );
  polyline = enablePolylineTool(
    svg,
    document,
    navigation,
    keyboard,
    tools,
    selection,
    snapping,
    signal,
  );
  cancelFreehand = enableFreehandTool(
    svg,
    document,
    navigation,
    keyboard,
    tools,
    selection,
    snapping,
    signal,
  );
  arc = enableArcTool(
    svg,
    document,
    navigation,
    keyboard,
    tools,
    selection,
    snapping,
    signal,
  );
  const cancelMeasurement = enableMeasurementTool(
    svg,
    document,
    navigation,
    keyboard,
    tools,
    snapping,
    signal,
  );
  const nodeEditing = enableNodeEditTool(
    svg,
    document,
    navigation,
    keyboard,
    tools,
    selection,
    snapping,
    signal,
  );
  cancelNodes = nodeEditing.cancel;
  textTool = enableTextTool(
    svg,
    document,
    navigation,
    keyboard,
    tools,
    selection,
    snapping,
    signal,
  );
  lineDelete = enableLineDeleteTool(
    svg,
    document,
    navigation,
    keyboard,
    tools,
    signal,
  );
  dissect = enableDissectTool(
    svg,
    document,
    navigation,
    keyboard,
    tools,
    signal,
  );
  const fillColour = enableFillColourTool(
    svg,
    document,
    navigation,
    keyboard,
    tools,
    signal,
  );
  cancelTextGuide = enableTextGuide(
    svg,
    document,
    navigation,
    keyboard,
    tools,
    selection,
    signal,
  );
  svg.append(
    createSelectionOverlay(document, navigation, tools, selection, signal),
  );
  /** Reverts unfinished gestures so snapshots contain committed geometry. */
  function cancelGesture(): void {
    cancelTextGuide?.();
    cancelSelect?.();
    cancelNodes?.();
    textTool?.cancel();
    cancelRectangle?.();
    polyline?.cancel();
    cancelFreehand?.();
    arc?.cancel();
    cancelMeasurement();
    lineDelete?.cancel();
    dissect?.cancel();
    fillColour.cancel();
  }
  /** Reverts an unfinished gesture before changing committed history. */
  function undo(): void {
    cancelGesture();
    selection.setGroupRotation(0);
    document.undo();
  }
  /** Reverts an unfinished gesture before replaying committed history. */
  function redo(): void {
    cancelGesture();
    selection.setGroupRotation(0);
    document.redo();
  }
  const historySelection = document.subscribe(() => {
    const ids = selection.getSelectedIds();
    if (!ids.length) return;
    const editable = new Set(
      document.objects
        .filter((object) => document.canEditLayer(object.layerId))
        .map((object) => object.id),
    );
    const remaining = ids.filter((id) => editable.has(id));
    if (remaining.length !== ids.length) selection.setSelectedIds(remaining);
  });
  /** Dispatches a history shortcut while keeping the shortcut rules shared. */
  function handleHistory(event: KeyboardEvent): boolean {
    const action = historyAction(event);
    if (!action) return false;
    if (action === 'undo') undo();
    else redo();
    return true;
  }
  const unregisterUndo = keyboard.registerCommand('KeyZ', handleHistory);
  const unregisterRedo = keyboard.registerCommand('KeyY', handleHistory);
  signal.addEventListener(
    'abort',
    () => {
      historySelection();
      unregisterUndo();
      unregisterRedo();
    },
    { once: true },
  );
  return {
    element: svg,
    navigation,
    guides,
    nodeEditing,
    undo,
    redo,
    cancelGesture,
  };
}

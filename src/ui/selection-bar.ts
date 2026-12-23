// Positions and moves a screen-space selection bar without changing document geometry.
import type { KeyboardControls } from '../app/keyboard-controls';
import type { SelectionState } from '../app/selection-state';
import type { ToolState } from '../app/tool-state';
import type { DesignDocument } from '../document/document';
import {
  DEFAULT_STROKE,
  MIN_STROKE_WIDTH,
  MAX_STROKE_WIDTH,
  type StrokePattern,
  type StrokeStyle,
} from '../document/stroke-style';
import type { Workspace } from '../rendering/workspace';
import type { ScreenPoint } from '../rendering/viewport';
import {
  loadSelectionBarPosition,
  saveSelectionBarPosition,
  subscribeSelectionBarPosition,
} from '../storage/selection-bar-position';
import pathIcon from '@phosphor-icons/core/regular/path.svg?raw';
import flipHorizontalIcon from '@phosphor-icons/core/regular/flip-horizontal.svg?raw';
import flipVerticalIcon from '@phosphor-icons/core/regular/flip-vertical.svg?raw';
import contourIcon from '@phosphor-icons/core/regular/target.svg?raw';
import { canContour, contourTargets } from '../geometry/contour';
import { createContourDialog } from './contour-dialog';
import { createArrayDialog } from './array-dialog';
import { layoutPathText, textBaseline } from '../geometry/text-on-path';
import { loadTextFont } from '../app/text-fonts';
import textPathIcon from '@phosphor-icons/core/regular/text-italic.svg?raw';
import arrayIcon from '@phosphor-icons/core/regular/squares-four.svg?raw';
import { selectionBounds } from '../geometry/shape-geometry';
import {
  flipRectangle,
  rectangleCentre,
} from '../geometry/rectangle-transform';
import cornerIcon from './icons/custom/node-corner.svg?raw';
import smoothIcon from './icons/custom/node-smooth.svg?raw';
import splitIcon from './icons/custom/node-split.svg?raw';
import deleteNodeIcon from './icons/custom/node-delete.svg?raw';
import symmetricIcon from './icons/custom/node-symmetric.svg?raw';
import straightenIcon from './icons/custom/node-straighten.svg?raw';
import reverseIcon from './icons/custom/node-reverse.svg?raw';
import selectAllIcon from './icons/custom/node-select-all.svg?raw';
import type { DeleteConfirmation } from './delete-confirmation';
import { createNodeCornerDialog } from './node-corner-dialog';
import filletIcon from './icons/custom/node-fillet.svg?raw';
import chamferIcon from './icons/custom/node-chamfer.svg?raw';
import closePathIcon from './icons/custom/close-path.svg?raw';
import {
  canClosePath,
  openPathEndpoints,
  pendingEndpointConnections,
} from '../geometry/close-path';
import gripIcon from '@phosphor-icons/core/regular/dots-six-vertical.svg?raw';
import { createIcon } from './icons/icon';
import { SELECTABLE_TEXT_FONTS, textFont } from '../app/text-fonts';
import { prepareTextStyle } from '../app/text-style';
import { createEditorDropdown } from './editor-dropdown';
import type { NodeEditAction } from '../tools/node-edit-tool';

const VIEWPORT_INSET = 8;
// Align the default position with the editor's top controls in screen pixels.
const DEFAULT_TOP = 12;

/** Creates a keyboard-movable bar for the current selection. */
export function createSelectionBar(
  document: DesignDocument,
  selection: SelectionState,
  tools: ToolState,
  workspace: Workspace,
  keyboard: KeyboardControls,
  deleteConfirmation: DeleteConfirmation,
  signal: AbortSignal,
): HTMLElement {
  const bar = window.document.createElement('div');
  bar.className = 'selection-bar';
  bar.hidden = true;
  bar.tabIndex = 0;
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Selection bar');
  bar.setAttribute(
    'aria-description',
    'Use arrow keys to move the bar; press Escape to cancel the move.',
  );
  const grip = window.document.createElement('span');
  grip.className = 'selection-bar-grip';
  grip.setAttribute('aria-hidden', 'true');
  grip.append(createIcon(gripIcon, { size: 16 }));
  bar.append(grip);
  const error = window.document.createElement('div');
  error.className = 'selection-bar-error';
  error.setAttribute('role', 'status');
  error.hidden = true;
  let fontRequest = 0;
  let fontObjectId: string | null = null;
  /** Changes text style only if the original object is still the current selection. */
  async function changeTextStyle(fontId: string, size: number): Promise<void> {
    const request = ++fontRequest;
    const id = selection.getSelectedId();
    const original = document.objects.find(
      (item) =>
        item.id === id &&
        item.type === 'text' &&
        document.canEditLayer(item.layerId),
    );
    if (
      !original ||
      !original.fontSize ||
      !Number.isFinite(size) ||
      size < 0.1 ||
      size > 1000 ||
      ((original.fontId ?? 'montserrat') === fontId &&
        original.fontSize === size)
    )
      return;
    error.hidden = true;
    try {
      const updated = await prepareTextStyle(original, fontId, size);
      if (
        signal.aborted ||
        request !== fontRequest ||
        selection.getSelectedId() !== id ||
        !document.objects.includes(original) ||
        !document.canEditLayer(original.layerId)
      )
        return;
      document.updateObject(original.id, updated);
    } catch (cause) {
      if (
        !signal.aborted &&
        request === fontRequest &&
        selection.getSelectedId() === id
      ) {
        error.textContent =
          cause instanceof Error
            ? cause.message
            : 'Could not update the text font.';
        error.hidden = false;
        sizeInput.value = String(original.fontSize);
      }
    } finally {
      if (!signal.aborted && request === fontRequest) {
        render();
      }
    }
  }
  const fontDropdown = createEditorDropdown({
    id: `selection-font-${crypto.randomUUID()}`,
    label: 'Font',
    values: SELECTABLE_TEXT_FONTS.map(({ id, name }) => ({
      value: id,
      label: name,
    })),
    dialog: bar,
    keyboard,
    signal,
    onChange: (id) => void changeTextStyle(id, sizeInput.valueAsNumber),
    onTabOut: (backward) =>
      (backward ? bar : sizeInput).focus({ preventScroll: true }),
  });
  fontDropdown.element.classList.add('selection-bar-font');
  fontDropdown.element.hidden = true;
  bar.append(fontDropdown.element);
  const sizeControl = window.document.createElement('div');
  sizeControl.className = 'selection-bar-size';
  sizeControl.hidden = true;
  const sizeInput = window.document.createElement('input');
  sizeInput.type = 'number';
  sizeInput.min = '0.1';
  sizeInput.max = '1000';
  sizeInput.step = 'any';
  sizeInput.setAttribute('aria-label', 'Font size (mm)');
  sizeInput.title = 'Font size (mm)';
  const unit = window.document.createElement('span');
  unit.textContent = 'mm';
  unit.setAttribute('aria-hidden', 'true');
  sizeControl.append(sizeInput, unit);
  bar.append(sizeControl);
  /** Applies valid typed millimetres without snapping or rounding. */
  function commitSize(): void {
    const object = document.objects.find(
      (item) => item.id === selection.getSelectedId() && item.type === 'text',
    );
    if (!object || !sizeInput.validity.valid || !sizeInput.value) {
      if (object) sizeInput.value = String(object.fontSize);
      return;
    }
    void changeTextStyle(fontDropdown.getValue(), sizeInput.valueAsNumber);
  }
  sizeInput.addEventListener('change', commitSize, { signal });
  sizeInput.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Enter' && !event.isComposing) {
        event.preventDefault();
        commitSize();
      }
    },
    { signal },
  );
  /** Returns selected editable outlines; images, live text and fill regions have no line style. */
  function selectedOutlines() {
    const ids = new Set(selection.getSelectedIds());
    return document.objects.filter(
      (item) =>
        ids.has(item.id) &&
        document.canEditLayer(item.layerId) &&
        !['image', 'text', 'fill-region'].includes(item.type),
    );
  }
  /** Applies one appearance change to all eligible objects as a single history entry. */
  function changeStroke(patch: Partial<StrokeStyle>): void {
    if (tools.getActive() !== 'select') return;
    workspace.cancelGesture();
    const selected = selectedOutlines();
    const updates = selected.flatMap((item) => {
      const current = item.stroke ?? DEFAULT_STROKE;
      const next = { ...current, ...patch };
      return current.width === next.width &&
        current.pattern === next.pattern &&
        (item.stroke !== undefined || patch.width === undefined)
        ? []
        : [{ ...item, stroke: next }];
    });
    document.replaceObjects(updates);
  }
  const strokeWidthControl = window.document.createElement('div');
  strokeWidthControl.className =
    'selection-bar-size selection-bar-stroke-width';
  strokeWidthControl.hidden = true;
  const strokeWidth = window.document.createElement('input');
  strokeWidth.type = 'number';
  strokeWidth.min = String(MIN_STROKE_WIDTH);
  strokeWidth.max = String(MAX_STROKE_WIDTH);
  strokeWidth.step = 'any';
  strokeWidth.setAttribute('aria-label', 'Line weight (mm)');
  strokeWidth.title = 'Line weight (mm)';
  const strokeUnit = window.document.createElement('span');
  strokeUnit.textContent = 'mm';
  strokeUnit.setAttribute('aria-hidden', 'true');
  strokeWidthControl.append(strokeWidth, strokeUnit);
  /** Applies typed width without rounding or snapping. */
  function commitStrokeWidth(): void {
    const value = strokeWidth.valueAsNumber;
    if (!strokeWidth.validity.valid || !Number.isFinite(value)) {
      render();
      return;
    }
    changeStroke({ width: value });
  }
  strokeWidth.addEventListener('change', commitStrokeWidth, { signal });
  strokeWidth.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Enter' && !event.isComposing) {
        event.preventDefault();
        commitStrokeWidth();
      }
    },
    { signal },
  );
  const strokeDropdown = createEditorDropdown<StrokePattern | 'mixed'>({
    id: `selection-stroke-${crypto.randomUUID()}`,
    label: 'Line style',
    values: [
      { value: 'solid', label: 'Solid' },
      { value: 'dashed', label: 'Dashed' },
      { value: 'dotted', label: 'Dotted' },
    ],
    dialog: bar,
    keyboard,
    signal,
    onChange: (pattern) => {
      if (pattern !== 'mixed') changeStroke({ pattern });
    },
    onTabOut: (backward) =>
      (backward ? strokeWidth : flipHorizontal).focus({ preventScroll: true }),
  });
  strokeDropdown.element.classList.add('selection-bar-stroke-style');
  strokeDropdown.element.hidden = true;
  bar.append(strokeWidthControl, strokeDropdown.element);
  const convert = window.document.createElement('button');
  convert.type = 'button';
  convert.className = 'selection-bar-action';
  convert.setAttribute('aria-label', 'Convert to path');
  convert.title = 'Convert to path';
  convert.hidden = true;
  convert.append(createIcon(pathIcon, { size: 16 }));
  const alongPath = window.document.createElement('button');
  alongPath.type = 'button';
  alongPath.className = 'selection-bar-action';
  alongPath.title = 'Text along a path';
  alongPath.setAttribute('aria-label', alongPath.title);
  alongPath.hidden = true;
  alongPath.append(createIcon(textPathIcon, { size: 16 }));
  /** Places the selected text on the guide as one undoable, independently editable object. */
  alongPath.addEventListener(
    'click',
    async () => {
      const ids = new Set(selection.getSelectedIds());
      const objects = document.objects.filter((o) => ids.has(o.id));
      const text = objects.find((o) => o.type === 'text'),
        guide = objects.find((o) => o.type !== 'text');
      if (!text?.text || !text.fontSize || !guide || objects.length !== 2)
        return;
      const request = ++fontRequest;
      error.hidden = true;
      try {
        const loaded = await loadTextFont(text.fontId ?? 'montserrat');
        if (
          signal.aborted ||
          request !== fontRequest ||
          tools.getActive() !== 'select' ||
          selection.getSelectedIds().length !== 2 ||
          !selection.getSelectedIds().every((id) => ids.has(id)) ||
          !objects.every((o) => document.objects.includes(o)) ||
          !document.canEditLayer(text.layerId)
        )
          return;
        const baseline = textBaseline(guide);
        const { outline, strokes } = layoutPathText(
          loaded,
          text.text,
          text.fontSize,
          baseline,
        );
        const {
          strokePaths: old,
          textGuidePosition: oldPosition,
          shear,
          mirrored,
          ...base
        } = text;
        const { x, y, width, height } = outline.bounds;
        document.updateObject(text.id, {
          ...base,
          ...outline.bounds,
          basis: { x, y, width, height },
          contours: outline.contours,
          textBaseline: baseline,
          ...(strokes ? { strokePaths: strokes } : {}),
        });
        selection.setSelectedId(text.id);
      } catch (cause) {
        if (signal.aborted || request !== fontRequest) return;
        error.textContent =
          cause instanceof Error ? cause.message : 'Could not place the text.';
        error.hidden = false;
      }
    },
    { signal },
  );
  const closePath = window.document.createElement('button');
  closePath.type = 'button';
  closePath.className = 'selection-bar-action';
  closePath.setAttribute('aria-label', 'Close path');
  closePath.title = 'Close path';
  closePath.hidden = true;
  closePath.append(createIcon(closePathIcon, { size: 16 }));
  const contourButton = window.document.createElement('button');
  contourButton.type = 'button';
  contourButton.className = 'selection-bar-action';
  contourButton.setAttribute('aria-label', 'Contour');
  contourButton.title = 'Contour';
  contourButton.hidden = true;
  contourButton.append(createIcon(contourIcon, { size: 16 }));
  const contourDialog = createContourDialog(
    keyboard,
    (sources, objects) => {
      const ids = new Set(selection.getSelectedIds());
      const current = document.objects.filter((item) => ids.has(item.id));
      if (
        ids.size !== sources.length ||
        sources.some(
          (source, i) =>
            current[i] !== source || !document.canEditLayer(source.layerId),
        )
      )
        throw new Error('Select the shapes again.');
      document.insertGeneratedArtwork({ objects, layers: [] });
      selection.setSelectedIds(objects.map((item) => item.id));
    },
    signal,
  );
  bar.append(contourDialog.element);
  contourButton.addEventListener(
    'click',
    () => {
      workspace.cancelGesture();
      const ids = new Set(selection.getSelectedIds());
      const sources = document.objects.filter((item) => ids.has(item.id));
      if (sources.length && contourTargets(sources).every(canContour))
        contourDialog.open(sources);
    },
    { signal },
  );

  const arrayButton = window.document.createElement('button');
  arrayButton.type = 'button';
  arrayButton.className = 'selection-bar-action';
  arrayButton.setAttribute('aria-label', 'Array');
  arrayButton.title = 'Array';
  arrayButton.disabled = true;
  arrayButton.hidden = true;
  arrayButton.append(createIcon(arrayIcon, { size: 16 }));
  const arrayDialog = createArrayDialog(
    keyboard,
    (options) => {
      const ids = selection.getSelectedIds();
      const result = document.createArray(ids, options);
      if ('error' in result) return result.error;
      selection.setSelectedIds([...ids, ...result.ids]);
    },
    signal,
  );
  bar.append(arrayDialog.element);
  arrayButton.addEventListener(
    'click',
    () => {
      workspace.cancelGesture();
      arrayDialog.open();
    },
    { signal },
  );
  /** Creates a selection-wide flip action with a keyboard-accessible name. */
  function flipButton(
    label: string,
    icon: string,
    axis: 'horizontal' | 'vertical',
  ): HTMLButtonElement {
    const button = window.document.createElement('button');
    button.type = 'button';
    button.className = 'selection-bar-action';
    button.setAttribute('aria-label', label);
    button.title = label;
    button.hidden = true;
    button.append(createIcon(icon, { size: 16 }));
    button.addEventListener(
      'click',
      () => {
        if (tools.getActive() !== 'select') return;
        workspace.cancelGesture();
        const ids = new Set(selection.getSelectedIds());
        const selected = document.objects.filter(
          (item) => ids.has(item.id) && document.canEditLayer(item.layerId),
        );
        if (!selected.length) return;
        const centre = rectangleCentre(selectionBounds(selected));
        document.replaceObjects(
          selected.map((item) => ({
            ...item,
            ...flipRectangle(item, centre, axis),
          })),
        );
        workspace.element.focus({ preventScroll: true });
      },
      { signal },
    );
    return button;
  }
  const flipHorizontal = flipButton(
    'Flip horizontal',
    flipHorizontalIcon,
    'horizontal',
  );
  const flipVertical = flipButton(
    'Flip vertical',
    flipVerticalIcon,
    'vertical',
  );
  const feedback = window.document.createElement('div');
  feedback.className = 'selection-bar-feedback';
  feedback.setAttribute('role', 'status');
  feedback.setAttribute('aria-live', 'polite');
  let feedbackTimer: ReturnType<typeof setTimeout> | undefined;
  /** Clears the temporary confirmation after the selection or document changes. */
  function clearFeedback(): void {
    clearTimeout(feedbackTimer);
    feedbackTimer = undefined;
    feedback.textContent = '';
  }
  /** Announces the actual result without obscuring the selection controls. */
  function showFeedback(message: string): void {
    clearFeedback();
    feedback.textContent = message;
    feedbackTimer = setTimeout(clearFeedback, 2600);
  }
  const nodeOptions = window.document.createElement('div');
  nodeOptions.className = 'selection-bar-node-options';
  nodeOptions.hidden = true;
  /** Creates an icon action that retains keyboard focus while editing nodes. */
  function nodeButton(
    label: string,
    icon: string,
    action: NodeEditAction,
  ): HTMLButtonElement {
    const button = window.document.createElement('button');
    button.type = 'button';
    button.className = 'selection-bar-action';
    button.setAttribute('aria-label', label);
    button.title = label;
    button.append(createIcon(icon, { size: 16 }));
    button.addEventListener(
      'click',
      () => workspace.nodeEditing.execute(action),
      { signal },
    );
    return button;
  }
  const corner = nodeButton('Make nodes corner', cornerIcon, 'corner');
  const smooth = nodeButton('Make nodes smooth', smoothIcon, 'smooth');
  const filletDialog = createNodeCornerDialog(
    'fillet',
    keyboard,
    workspace.nodeEditing,
    signal,
  );
  const chamferDialog = createNodeCornerDialog(
    'chamfer',
    keyboard,
    workspace.nodeEditing,
    signal,
  );
  bar.append(chamferDialog.element, filletDialog.element);
  const nodeEntries: {
    action: NodeEditAction | 'chamfer' | 'fillet';
    button: HTMLButtonElement;
  }[] = [];
  for (const [action, label, icon] of [
    ['chamfer', 'Chamfer', chamferIcon],
    ['fillet', 'Fillet', filletIcon],
    ['split', 'Split path', splitIcon],
    ['delete', 'Delete node', deleteNodeIcon],
    ['symmetric', 'Make nodes symmetric', symmetricIcon],
    ['straighten', 'Straighten selected segments', straightenIcon],
    ['reverse', 'Reverse path direction', reverseIcon],
    ['select-all', 'Select all nodes', selectAllIcon],
  ] as const) {
    const button = window.document.createElement('button');
    button.type = 'button';
    button.className = 'selection-bar-action';
    button.setAttribute('aria-label', label);
    button.title = label;
    button.append(createIcon(icon, { size: 16 }));
    if (action === 'delete') button.classList.add('node-action-destructive');
    button.addEventListener(
      'click',
      () => {
        if (action === 'chamfer' || action === 'fillet') {
          (action === 'fillet' ? filletDialog : chamferDialog).open(button);
          return;
        }
        if (action === 'delete') {
          deleteConfirmation.open(
            button,
            keyboard,
            'Delete the selected nodes?',
            () => {
              workspace.nodeEditing.execute('delete');
              if (button.disabled) bar.focus({ preventScroll: true });
              else button.focus({ preventScroll: true });
            },
          );
          return;
        }
        workspace.nodeEditing.execute(action);
        if (button.disabled) bar.focus({ preventScroll: true });
      },
      { signal },
    );
    nodeOptions.append(button);
    nodeEntries.push({ action, button });
  }
  // Keep the existing corner and smooth controls at the start of the group.
  nodeOptions.prepend(corner, smooth);
  // A mouse wheel can reach clipped controls in compact windows.
  nodeOptions.addEventListener(
    'wheel',
    (event) => {
      if (nodeOptions.scrollWidth <= nodeOptions.clientWidth) return;
      const delta = event.deltaX || event.deltaY;
      if (!delta) return;
      event.preventDefault();
      event.stopPropagation();
      nodeOptions.scrollLeft += delta;
    },
    { signal, passive: false },
  );
  // The close action stays at the right end of the Select controls.
  bar.append(
    convert,
    alongPath,
    flipHorizontal,
    flipVertical,
    arrayButton,
    contourButton,
    closePath,
    nodeOptions,
    error,
    feedback,
  );
  closePath.addEventListener(
    'click',
    () => {
      const result = document.closePaths(selection.getSelectedIds());
      if (result === 'closed') showFeedback('Path closed');
      else if (result === 'connected') showFeedback('Paths connected');
      else if (result === 'already-connected')
        showFeedback('Endpoints already connected');
      workspace.element.focus({ preventScroll: true });
    },
    { signal },
  );
  convert.addEventListener(
    'click',
    () => {
      const ids = document.convertTextToPaths(selection.getSelectedIds());
      if (!ids.length) return;
      tools.setActive('select');
      selection.setSelectedIds(ids);
      workspace.element.focus({ preventScroll: true });
    },
    { signal },
  );
  let manual: ScreenPoint | undefined = loadSelectionBarPosition();
  let controlLayout = '';
  let position: ScreenPoint = { x: VIEWPORT_INSET, y: VIEWPORT_INSET };
  let drag:
    | {
        pointerId: number;
        start: ScreenPoint;
        origin: ScreenPoint;
        previous: ScreenPoint | undefined;
      }
    | undefined;
  let keyboardMove:
    { previous: ScreenPoint | undefined; unregister: () => void } | undefined;

  /** Fits the entire bar within the current viewport, including on narrow screens. */
  function clamp(point: ScreenPoint): ScreenPoint {
    const { width, height } = bar.getBoundingClientRect();
    const insetX = Math.min(VIEWPORT_INSET, (window.innerWidth - width) / 2);
    const insetY = Math.min(VIEWPORT_INSET, (window.innerHeight - height) / 2);
    const maxX = window.innerWidth - insetX - width;
    const maxY = window.innerHeight - insetY - height;
    return {
      x: Math.min(maxX, Math.max(insetX, point.x)),
      y: Math.min(maxY, Math.max(insetY, point.y)),
    };
  }
  /** Applies screen-pixel coordinates without transforming or modifying artwork. */
  function place(point: ScreenPoint): void {
    position = clamp(point);
    bar.style.left = `${position.x}px`;
    bar.style.top = `${position.y}px`;
    bar.dataset.feedbackPlacement =
      window.innerHeight - position.y - bar.getBoundingClientRect().height < 48
        ? 'above'
        : 'below';
  }
  /** Ends a keyboard move, restoring its previous automatic or manual position on cancel. */
  function finishKeyboard(cancel: boolean): void {
    if (!keyboardMove) return;
    const previous = keyboardMove.previous;
    keyboardMove.unregister();
    keyboardMove = undefined;
    if (cancel) {
      manual = previous;
      saveSelectionBarPosition(manual);
      render();
    } else if (manual) saveSelectionBarPosition(manual);
  }
  /** Releases pointer capture and restores the starting position if interrupted. */
  function finishDrag(cancel: boolean): void {
    if (!drag) return;
    const { pointerId, previous } = drag;
    drag = undefined;
    bar.classList.remove('is-dragging');
    if (bar.hasPointerCapture(pointerId)) bar.releasePointerCapture(pointerId);
    if (cancel) {
      manual = previous;
      render();
    } else if (manual) saveSelectionBarPosition(manual);
  }
  /** Includes every visible control, gap and outer inset in the bar's screen width. */
  function fitControls(): void {
    // Safari can omit the outer padding from an intrinsically sized flex container.
    bar.style.width = '';
    const style = getComputedStyle(bar);
    const children = Array.from(bar.children).filter(
      (child): child is HTMLElement => {
        if (!(child instanceof HTMLElement)) return false;
        const itemStyle = getComputedStyle(child);
        return (
          itemStyle.display !== 'none' &&
          itemStyle.position !== 'absolute' &&
          itemStyle.position !== 'fixed'
        );
      },
    );
    const gap = Number.parseFloat(style.columnGap) || 0;
    const padding =
      (Number.parseFloat(style.paddingLeft) || 0) +
      (Number.parseFloat(style.paddingRight) || 0);
    const width =
      children.reduce((sum, child) => {
        const visibleWidth = child.getBoundingClientRect().width;
        // The scrolling group may already be clipped during intrinsic sizing,
        // particularly in Safari. Measure its full contents before clamping.
        return (
          sum +
          (child === nodeOptions
            ? Math.max(visibleWidth, child.scrollWidth)
            : visibleWidth)
        );
      }, 0) +
      Math.max(0, children.length - 1) * gap +
      padding;
    bar.style.width = `${Math.min(width, Math.max(0, window.innerWidth - 2 * VIEWPORT_INSET))}px`;
  }
  /** Shows the bar at the top centre until the user chooses a position. */
  function render(): void {
    const active = tools.getActive();
    if (active !== 'select' && active !== 'node-edit') {
      fontDropdown.close();
      strokeDropdown.close();
      finishDrag(true);
      finishKeyboard(false);
      bar.hidden = true;
      return;
    }
    const ids = new Set(selection.getSelectedIds());
    const objects = document.objects.filter(
      (item) => ids.has(item.id) && document.isLayerVisible(item.layerId),
    );
    if (!objects.length) {
      fontDropdown.close();
      strokeDropdown.close();
      finishDrag(true);
      finishKeyboard(false);
      bar.hidden = true;
      return;
    }
    bar.hidden = false;
    const nodeState = workspace.nodeEditing.getState();
    const nodeMode = active === 'node-edit' && nodeState.available;
    nodeOptions.hidden = !nodeMode;
    corner.disabled = !nodeState.selectedCount;
    smooth.disabled = !nodeState.selectedCount;
    corner.setAttribute('aria-pressed', String(nodeState.kind === 'corner'));
    smooth.setAttribute('aria-pressed', String(nodeState.kind === 'smooth'));
    for (const { action, button } of nodeEntries)
      button.disabled =
        action === 'symmetric'
          ? !nodeState.selectedCount
          : action === 'straighten'
            ? !nodeState.canStraighten
            : action === 'chamfer' || action === 'fillet'
              ? !nodeState.canChamfer
              : action === 'split'
                ? !nodeState.canSplit
                : action === 'delete'
                  ? !nodeState.canDelete
                  : !nodeState.available;
    const symmetric = nodeEntries.find(
      (entry) => entry.action === 'symmetric',
    )?.button;
    symmetric?.setAttribute(
      'aria-pressed',
      String(nodeState.kind === 'symmetric'),
    );
    const text =
      objects.length === 1 &&
      objects[0].type === 'text' &&
      document.canEditLayer(objects[0].layerId)
        ? objects[0]
        : undefined;
    alongPath.hidden =
      active !== 'select' ||
      objects.length !== 2 ||
      !objects.some(
        (o) => o.type === 'text' && document.canEditLayer(o.layerId),
      ) ||
      !objects.some((o) => !['text', 'image', 'fill-region'].includes(o.type));
    const changedText = (text?.id ?? null) !== fontObjectId;
    if (changedText) {
      fontDropdown.close();
      fontObjectId = text?.id ?? null;
      error.hidden = true;
    }
    const outlines = active === 'select' ? selectedOutlines() : [];
    strokeWidthControl.hidden = !outlines.length;
    strokeDropdown.element.hidden = !outlines.length;
    if (!outlines.length) strokeDropdown.close();
    if (outlines.length) {
      const first = outlines[0].stroke ?? DEFAULT_STROKE;
      const firstWidth = outlines[0].stroke?.width;
      const sameWidth = outlines.every(
        (item) => item.stroke?.width === firstWidth,
      );
      const samePattern = outlines.every(
        (item) => (item.stroke ?? DEFAULT_STROKE).pattern === first.pattern,
      );
      if (window.document.activeElement !== strokeWidth)
        strokeWidth.value =
          sameWidth && firstWidth !== undefined ? String(firstWidth) : '';
      strokeWidth.placeholder = sameWidth
        ? firstWidth === undefined
          ? 'Auto'
          : ''
        : 'Mixed';
      strokeDropdown.setValue(samePattern ? first.pattern : 'mixed', 'Mixed');
    }
    fontDropdown.element.hidden = !text;
    sizeControl.hidden = !text;
    if (text) {
      const fontId = text.fontId ?? 'montserrat';
      fontDropdown.setValue(fontId, textFont(fontId)?.name);
      if (changedText || window.document.activeElement !== sizeInput)
        sizeInput.value = String(text.fontSize);
    }
    convert.hidden = !objects.some(
      (item) => item.type === 'text' && document.canEditLayer(item.layerId),
    );
    const editable = objects.filter((item) =>
      document.canEditLayer(item.layerId),
    );
    const openPaths = editable.filter((item) => openPathEndpoints(item));
    const closable =
      openPaths.length > 1
        ? pendingEndpointConnections(openPaths, document.objects, true).length >
          0
        : openPaths.some(canClosePath);
    // Text has its own controls; retain Close path for selections containing shapes.
    closePath.hidden =
      active !== 'select' || objects.every((object) => object.type === 'text');
    closePath.disabled = !closable;
    flipHorizontal.hidden = active !== 'select';
    flipVertical.hidden = active !== 'select';
    contourButton.hidden =
      active !== 'select' ||
      !ids.size ||
      editable.length !== ids.size ||
      !contourTargets(editable).every(canContour);
    arrayButton.hidden = active !== 'select';
    arrayButton.disabled = editable.length !== ids.size;
    flipHorizontal.disabled = editable.length === 0;
    flipVertical.disabled = editable.length === 0;
    // Only measure when controls or viewport width change, not on every canvas drag.
    const layout = `${window.innerWidth}:${nodeMode}:${Boolean(text)}:${convert.hidden}:${alongPath.hidden}:${contourButton.hidden}:${closePath.hidden}:${flipHorizontal.hidden}:${strokeWidthControl.hidden}`;
    if (layout !== controlLayout) {
      controlLayout = layout;
      fitControls();
    }
    if (manual) {
      place(manual);
      return;
    }
    const { width, height } = bar.getBoundingClientRect();
    const x = (window.innerWidth - width) / 2;
    let y = DEFAULT_TOP;
    {
      // Keep the bar clear of the top controls on narrow screens.
      const controls =
        bar
          .closest('.document-editor')
          ?.querySelectorAll<HTMLElement>(
            '.top-controls, .top-right-controls',
          ) ?? [];
      for (const control of controls) {
        const bounds = control.getBoundingClientRect();
        if (
          bounds.width > 0 &&
          bounds.height > 0 &&
          x < bounds.right &&
          x + width > bounds.left &&
          y < bounds.bottom &&
          y + height > bounds.top
        )
          y = Math.max(y, bounds.bottom + VIEWPORT_INSET);
      }
    }
    place({ x, y });
  }
  bar.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button !== 0 || drag || event.target !== bar) return;
      event.preventDefault();
      event.stopPropagation();
      finishKeyboard(false);
      bar.focus({ preventScroll: true });
      drag = {
        pointerId: event.pointerId,
        start: { x: event.clientX, y: event.clientY },
        origin: position,
        previous: manual,
      };
      bar.classList.add('is-dragging');
      bar.setPointerCapture(event.pointerId);
    },
    { signal },
  );
  bar.addEventListener(
    'pointermove',
    (event) => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      event.preventDefault();
      const dx = event.clientX - drag.start.x;
      const dy = event.clientY - drag.start.y;
      if (dx === 0 && dy === 0) return;
      manual = clamp({ x: drag.origin.x + dx, y: drag.origin.y + dy });
      place(manual);
    },
    { signal },
  );
  bar.addEventListener(
    'pointerup',
    (event) => {
      if (drag?.pointerId === event.pointerId) finishDrag(false);
    },
    { signal },
  );
  bar.addEventListener(
    'pointercancel',
    (event) => {
      if (drag?.pointerId === event.pointerId) finishDrag(true);
    },
    { signal },
  );
  bar.addEventListener(
    'lostpointercapture',
    (event) => {
      if (drag?.pointerId === event.pointerId) finishDrag(true);
    },
    { signal },
  );
  bar.addEventListener(
    'keydown',
    (event) => {
      if (
        event.target !== bar ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey
      )
        return;
      const directions: Record<string, ScreenPoint> = {
        ArrowLeft: { x: -1, y: 0 },
        ArrowRight: { x: 1, y: 0 },
        ArrowUp: { x: 0, y: -1 },
        ArrowDown: { x: 0, y: 1 },
      };
      const direction = directions[event.key];
      if (!direction) return;
      event.preventDefault();
      event.stopPropagation();
      if (!keyboardMove) {
        const previous = manual;
        const unregister = keyboard.pushEscapeOverlay({
          dismiss: () => finishKeyboard(true),
        });
        keyboardMove = { previous, unregister };
      }
      const step = event.shiftKey ? 1 : 8;
      manual = clamp({
        x: position.x + direction.x * step,
        y: position.y + direction.y * step,
      });
      place(manual);
      saveSelectionBarPosition(manual);
    },
    { signal },
  );
  bar.addEventListener('blur', () => finishKeyboard(false), { signal });
  window.addEventListener(
    'blur',
    () => {
      finishDrag(true);
      finishKeyboard(true);
    },
    { signal },
  );
  window.addEventListener('resize', render, { signal });
  let measuredHeight = 0;
  // Button scale changes the height and the intrinsic widths of the controls.
  const sizeObserver = new ResizeObserver(([entry]) => {
    const height = entry.borderBoxSize[0].blockSize;
    if (height === measuredHeight) return;
    measuredHeight = height;
    controlLayout = '';
    if (height > 0) render();
  });
  sizeObserver.observe(bar, { box: 'border-box' });
  signal.addEventListener('abort', () => sizeObserver.disconnect(), {
    once: true,
  });
  const unsubscribers = [
    subscribeSelectionBarPosition((point) => {
      manual = point;
      render();
    }),
    document.subscribe(() => {
      clearFeedback();
      render();
    }),
    selection.subscribe(() => {
      clearFeedback();
      render();
    }),
    tools.subscribe(() => {
      clearFeedback();
      render();
    }),
    workspace.navigation.subscribe(render),
    workspace.nodeEditing.subscribe(render),
  ];
  signal.addEventListener(
    'abort',
    () => {
      clearFeedback();
      finishDrag(false);
      finishKeyboard(false);
      unsubscribers.forEach((unsubscribe) => unsubscribe());
    },
    { once: true },
  );
  render();
  return bar;
}

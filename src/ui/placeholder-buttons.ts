// Creates the floating editor buttons and placeholder menu entries.
import shapesIcon from '@phosphor-icons/core/regular/shapes.svg?raw';
import linesIcon from '@phosphor-icons/core/regular/line-segment.svg?raw';
import rulerIcon from '@phosphor-icons/core/regular/ruler.svg?raw';
import arcsIcon from '@phosphor-icons/core/regular/circle-notch.svg?raw';
import generatorsIcon from '@phosphor-icons/core/regular/magic-wand.svg?raw';
import textIcon from '@phosphor-icons/core/regular/text-t.svg?raw';
import fillIcon from '@phosphor-icons/core/regular/paint-bucket.svg?raw';
import fileIcon from '@phosphor-icons/core/regular/file.svg?raw';
import undoIcon from '@phosphor-icons/core/regular/arrow-u-up-left.svg?raw';
import redoIcon from '@phosphor-icons/core/regular/arrow-u-up-right.svg?raw';
import newIcon from '@phosphor-icons/core/regular/file-plus.svg?raw';
import openIcon from '@phosphor-icons/core/regular/folder-open.svg?raw';
import saveIcon from '@phosphor-icons/core/regular/floppy-disk.svg?raw';
import saveAsIcon from '@phosphor-icons/core/regular/floppy-disk-back.svg?raw';
import exportIcon from '@phosphor-icons/core/regular/export.svg?raw';
import layersIcon from '@phosphor-icons/core/regular/stack.svg?raw';
import propertiesIcon from '@phosphor-icons/core/regular/sliders-horizontal.svg?raw';
import settingsIcon from '@phosphor-icons/core/regular/gear.svg?raw';
import searchIcon from '@phosphor-icons/core/regular/magnifying-glass.svg?raw';
import helpIcon from '@phosphor-icons/core/regular/question.svg?raw';
import cubeIcon from '@phosphor-icons/core/regular/cube.svg?raw';
import eyeIcon from '@phosphor-icons/core/regular/eye.svg?raw';
import eyeSlashIcon from '@phosphor-icons/core/regular/eye-slash.svg?raw';
import lockIcon from '@phosphor-icons/core/regular/lock.svg?raw';
import lockOpenIcon from '@phosphor-icons/core/regular/lock-open.svg?raw';
import deleteIcon from '@phosphor-icons/core/regular/trash.svg?raw';
import eraserIcon from '@phosphor-icons/core/regular/eraser.svg?raw';
import plusIcon from '@phosphor-icons/core/regular/plus.svg?raw';
import chevronIcon from '@phosphor-icons/core/regular/caret-right.svg?raw';
import caretUpIcon from '@phosphor-icons/core/regular/caret-up.svg?raw';
import caretDownIcon from '@phosphor-icons/core/regular/caret-down.svg?raw';
import closeIcon from '@phosphor-icons/core/regular/x.svg?raw';
import heartIcon from '@phosphor-icons/core/regular/heart.svg?raw';
import type {
  DesignDocument,
  DocumentLayer,
  RectangleObject,
  ShapeType,
} from '../document/document';
import { selectionBounds, shapeBounds } from '../geometry/shape-geometry';
import { createSelectionBar } from './selection-bar';
import { arcEditGeometry, circularArc } from '../geometry/arc-edit';
import {
  rectangleCentre,
  rotateGroup,
  scaleGroup,
} from '../geometry/rectangle-transform';
import { isPaintTool, type ToolState } from '../app/tool-state';
import type { ProjectRecovery } from '../app/project-recovery';
import type { GeneratorHost } from './generator-surface';
import { screenToWorld } from '../rendering/viewport';
import {
  GENERATOR_TOOLS,
  isGenerator,
  TOOL_CATALOG,
  type ToolDefinition,
} from './tool-catalog';
import { createRasterToVectorDialog } from './raster-to-vector-dialog';
import { createImageImporter } from './image-importer';
import type { SelectionState } from '../app/selection-state';
import type { Workspace } from '../rendering/workspace';
import type { GridSettingsState } from '../app/grid-settings';
import type { ThemeSettingsState } from '../app/theme-settings';
import type { InterfaceSettings } from '../app/interface-settings';
import type { RectangleBounds } from '../document/rectangle';
import { historyAction, type KeyboardControls } from '../app/keyboard-controls';
import { createIcon } from './icons/icon';
import { createHelpDialog } from './help-dialog';
import { createSettingsDialog } from './settings-dialog';
import {
  attachFloatingMenu,
  createMenuHeading,
  uiSpacing,
  type MenuCloser,
  type MenuPlacement,
} from './floating-menu';
import type { DeleteConfirmation } from './delete-confirmation';
import { createExportDialog } from './export-dialog';
import { createSaveAsDialog } from './save-as-dialog';
import { createCanvasStatus } from './canvas-status';
import { createFillColourPanel } from './fill-colour-panel';
import { createClickContour } from './click-contour';
import { createFillPatternPanel } from './fill-pattern-panel';
import { createFillGradientPanel } from './fill-gradient-panel';
import { createPreview3dDialog } from './preview-3d-dialog';
import {
  createLayerPropertiesDialog,
  type LayerPropertiesDialog,
} from './layer-properties-dialog';

/** Stored arc geometry does not identify which of the arc tools created it. */
const OBJECT_ICONS: Readonly<Record<ShapeType, string>> = {
  'fill-region': fillIcon,
  image: TOOL_CATALOG['insert-image'].icon,
  rectangle: TOOL_CATALOG.rectangle.icon,
  ellipse: TOOL_CATALOG.ellipse.icon,
  circle: TOOL_CATALOG.circle.icon,
  polygon: TOOL_CATALOG.polygon.icon,
  star: TOOL_CATALOG.star.icon,
  heart: heartIcon,
  path: TOOL_CATALOG.spline.icon,
  line: TOOL_CATALOG.line.icon,
  polyline: TOOL_CATALOG.polyline.icon,
  freehand: TOOL_CATALOG.freehand.icon,
  arc: TOOL_CATALOG['arc-centre'].icon,
  text: TOOL_CATALOG.text.icon,
};

/** Creates an independent button with a decorative icon. */
function createPlaceholderButton(
  label: string,
  iconSource: string,
): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'placeholder-button';
  button.setAttribute('aria-label', label);
  button.title = label;
  button.append(createIcon(iconSource, { size: 16 }));
  return button;
}

/** Creates an inactive menu entry with a decorative icon and visible label. */
function createMenuEntry(label: string, iconSource: string): HTMLButtonElement {
  const entry = document.createElement('button');
  entry.type = 'button';
  entry.className = 'menu-entry';
  entry.append(
    createIcon(iconSource, { size: 16 }),
    document.createTextNode(label),
  );
  return entry;
}

/** Creates an inactive, accessible layer action with a decorative icon. */
function createLayerAction(
  label: string,
  iconSource: string,
): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'layer-action';
  button.setAttribute('aria-label', label);
  button.title = label;
  button.append(createIcon(iconSource, { size: 16 }));
  return button;
}

/** Creates per-layer controls, object lists, and the Add layer action. */
function createLayersContents(
  design: DesignDocument,
  tools: ToolState,
  selection: SelectionState,
  workspace: Workspace,
  keyboard: KeyboardControls,
  deleteConfirmation: DeleteConfirmation,
  propertiesDialog: LayerPropertiesDialog,
  signal: AbortSignal,
): DocumentFragment {
  const contents = document.createDocumentFragment();
  const heading = document.createElement('h2');
  heading.className = 'menu-heading layers-total';
  const total = heading;
  const layerList = document.createElement('div');
  layerList.className = 'layer-list';
  const add = createMenuEntry('Add layer', plusIcon);
  add.classList.add('layer-add');
  const views = new Map<
    string,
    {
      element: HTMLElement;
      render: (
        layer: DocumentLayer,
        objects: readonly RectangleObject[],
        selected: ReadonlySet<string>,
      ) => void;
      reveal: (objectId: string, focus: boolean) => void;
      refresh: () => void;
      destroy: () => void;
    }
  >();
  let draggedIds: readonly string[] = [];
  let draggedObjectId: string | undefined;
  let draggedLayerId: string | undefined;
  let dropRow: HTMLElement | undefined;

  /** Clears the current drop highlight without changing the drag payload. */
  function clearDropHighlight(): void {
    dropRow?.removeAttribute('data-drop-target');
    dropRow?.removeAttribute('data-drop-position');
    dropRow = undefined;
  }
  /** Clears the internal payload after a drop or cancelled drag. */
  function clearDrag(): void {
    clearDropHighlight();
    draggedIds = [];
    draggedObjectId = undefined;
    draggedLayerId = undefined;
    views.forEach((view) => view.refresh());
  }
  /** Allows only editable objects and an editable, different destination layer. */
  function canDrop(layerId: string): boolean {
    if (!draggedIds.length || !design.canEditLayer(layerId)) return false;
    const ids = new Set(draggedIds);
    const objects = design.objects.filter((object) => ids.has(object.id));
    return (
      objects.length === ids.size &&
      objects.every((object) => design.canEditLayer(object.layerId)) &&
      objects.some((object) => object.layerId !== layerId)
    );
  }
  /** Determines the insertion edge from screen-space pointer position. */
  function dropPlacement(
    event: DragEvent,
    target: HTMLElement,
  ): 'before' | 'after' {
    const box = target.getBoundingClientRect();
    return event.clientY < box.top + box.height / 2 ? 'before' : 'after';
  }
  /** Shows one insertion marker or layer-transfer highlight. */
  function highlightDrop(
    target: HTMLElement,
    position?: 'before' | 'after',
  ): void {
    if (dropRow !== target) clearDropHighlight();
    dropRow = target;
    if (position) {
      target.removeAttribute('data-drop-target');
      target.dataset.dropPosition = position;
    } else {
      target.removeAttribute('data-drop-position');
      target.dataset.dropTarget = 'true';
    }
  }
  /** Uses the current multi-selection when it contains the dragged object. */
  function selectForTransfer(objectId: string): readonly string[] {
    workspace.cancelGesture();
    tools.setActive('select');
    if (!selection.getSelectedIds().includes(objectId))
      selection.setSelectedId(objectId);
    return selection.getSelectedIds();
  }

  /** Creates controls tied to one stable layer ID. */
  function createLayerView(id: string) {
    const lifetime = new AbortController();
    const rowSignal = lifetime.signal;
    const group = document.createElement('div');
    group.className = 'layer-group';
    group.dataset.layerId = id;
    const row = document.createElement('div');
    row.className = 'layer-row';
    row.dataset.layerId = id;
    const objectList = document.createElement('div');
    // IDs remain unique even when a layer is restored in another document.
    objectList.id = `layer-objects-${crypto.randomUUID()}`;
    objectList.className = 'layer-object-list';
    objectList.dataset.layerId = id;
    objectList.hidden = true;
    const objectButtons = new Map<string, HTMLButtonElement>();
    // Long expanded lists render a small window; spacers retain their full scroll height.
    const topSpacer = document.createElement('div');
    const bottomSpacer = document.createElement('div');
    topSpacer.setAttribute('aria-hidden', 'true');
    bottomSpacer.setAttribute('aria-hidden', 'true');
    let virtual = false;
    let virtualCount = -1;
    let virtualStart = 0;
    let virtualEnd = 0;
    let virtualRowHeight = 28;
    let virtualPaddingTop = 2;
    const empty = document.createElement('span');
    empty.textContent = 'No objects';
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'layer-toggle';
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-controls', objectList.id);
    const chevron = createIcon(chevronIcon, { size: 16 });
    chevron.classList.add('layer-chevron');
    toggle.append(chevron);
    const name = document.createElement('button');
    name.type = 'button';
    name.className = 'layer-name';
    name.draggable = true;
    const nameText = document.createElement('span');
    nameText.className = 'layer-name-text';
    const count = document.createElement('span');
    count.className = 'layer-object-count';
    count.setAttribute('aria-hidden', 'true');
    name.append(nameText, count);
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'layer-name-input';
    input.setAttribute('aria-label', 'Layer name');
    const visibility = createLayerAction('', eyeIcon);
    const properties = createLayerAction('', propertiesIcon);
    properties.setAttribute('aria-haspopup', 'dialog');
    properties.setAttribute('aria-controls', propertiesDialog.element.id);
    const lock = createLayerAction('', lockIcon);
    const moveUp = createLayerAction('', caretUpIcon);
    const moveDown = createLayerAction('', caretDownIcon);
    moveUp.classList.add('layer-order-action');
    moveDown.classList.add('layer-order-action');
    const remove = createLayerAction('', deleteIcon);
    remove.classList.add('is-destructive');
    remove.setAttribute('aria-haspopup', 'dialog');
    remove.setAttribute('aria-controls', deleteConfirmation.element.id);
    let editing = false;
    let layerName = '';
    let shownIcon: boolean | undefined;
    let lockedIcon: boolean | undefined;
    let lastLayer: DocumentLayer | undefined;
    let lastObjects: readonly RectangleObject[] = [];
    let lastSelected: ReadonlySet<string> = new Set();

    /** Reflects the selected document objects without replacing their buttons. */
    function renderObjects(
      layer: DocumentLayer,
      objects: readonly RectangleObject[],
      selected: ReadonlySet<string>,
      measure = false,
    ): void {
      const menu = objectList.closest<HTMLElement>('.floating-menu');
      if (menu && !menu.matches(':popover-open')) return;
      const useVirtual = objects.length > 200;
      if (
        useVirtual &&
        (measure || !virtual || virtualCount !== objects.length)
      ) {
        const style = getComputedStyle(objectList);
        const menuScale =
          Number.parseFloat(style.getPropertyValue('--ui-menus-scale')) || 1;
        // Match the CSS row's minimum and text-scaled height when virtualizing.
        const scale = Number(style.getPropertyValue('--ui-window-scale')) || 1;
        virtualRowHeight =
          Math.max(
            26 * scale * menuScale,
            Number.parseFloat(style.fontSize) * 1.5 + 8 * scale,
          ) +
          2 * scale * menuScale;
        virtualPaddingTop = Number.parseFloat(style.paddingTop) || 0;
      }
      if (
        useVirtual !== virtual ||
        (useVirtual && virtualCount !== objects.length)
      ) {
        virtual = useVirtual;
        virtualCount = objects.length;
        virtualStart = 0;
        virtualEnd = 0;
        objectButtons.clear();
        objectList.classList.toggle('is-virtual', virtual);
        if (virtual) {
          topSpacer.style.height = '0px';
          bottomSpacer.style.height = `${objects.length * virtualRowHeight}px`;
          objectList.replaceChildren(topSpacer, bottomSpacer);
        } else objectList.replaceChildren();
        measure = true;
      }
      if (virtual && menu && measure) {
        const listBounds = objectList.getBoundingClientRect();
        const menuBounds = menu.getBoundingClientRect();
        const top = listBounds.top + virtualPaddingTop;
        virtualStart = Math.max(
          0,
          Math.min(
            objects.length,
            Math.floor((menuBounds.top - top) / virtualRowHeight) - 4,
          ),
        );
        virtualEnd = Math.max(
          virtualStart,
          Math.min(
            objects.length,
            Math.ceil((menuBounds.bottom - top) / virtualRowHeight) + 4,
          ),
        );
      }
      const visible = virtual
        ? objects.slice(virtualStart, virtualEnd)
        : objects;
      const ids = new Set(visible.map((object) => object.id));
      const activeId =
        document.activeElement instanceof HTMLElement &&
        objectList.contains(document.activeElement)
          ? document.activeElement.dataset.objectId
          : undefined;
      if (
        virtual &&
        activeId &&
        objects.some((object) => object.id === activeId)
      )
        ids.add(activeId);
      if (
        virtual &&
        draggedObjectId &&
        objectButtons.has(draggedObjectId) &&
        objects.some((object) => object.id === draggedObjectId)
      )
        ids.add(draggedObjectId);
      for (const [objectId, button] of objectButtons) {
        if (!ids.has(objectId)) {
          button.parentElement?.remove();
          objectButtons.delete(objectId);
        }
      }
      if (objects.length) empty.remove();
      else if (!objectList.contains(empty)) objectList.append(empty);
      if (virtual) {
        topSpacer.style.height = `${virtualStart * virtualRowHeight}px`;
        bottomSpacer.style.height = `${(objects.length - virtualEnd) * virtualRowHeight}px`;
      }
      visible.forEach((object, index) => {
        let button = objectButtons.get(object.id);
        if (!button) {
          const objectRow = document.createElement('div');
          objectRow.className = 'layer-object-row';
          button = document.createElement('button');
          button.type = 'button';
          button.className = 'layer-object';
          button.draggable = true;
          button.dataset.objectId = object.id;
          button.title =
            'Shift-click to select multiple; drag or use Alt+Up/Down to move';
          button.setAttribute('aria-keyshortcuts', 'Alt+ArrowUp Alt+ArrowDown');
          const icon = createIcon(OBJECT_ICONS[object.type], { size: 14 });
          const label = document.createElement('span');
          label.className = 'layer-object-label';
          button.dataset.objectType = object.type;
          button.append(icon, label);
          const up = createLayerAction('', caretUpIcon);
          const down = createLayerAction('', caretDownIcon);
          up.classList.add('object-order-action');
          down.classList.add('object-order-action');
          up.dataset.direction = 'up';
          down.dataset.direction = 'down';
          up.dataset.objectId = object.id;
          down.dataset.objectId = object.id;
          objectRow.append(button, up, down);
          objectButtons.set(object.id, button);
        }
        if (button.dataset.objectType !== object.type) {
          button.firstElementChild!.replaceWith(
            createIcon(OBJECT_ICONS[object.type], { size: 14 }),
          );
          button.dataset.objectType = object.type;
        }
        const label = button.querySelector<HTMLElement>('.layer-object-label')!;
        if (label.textContent !== object.name) label.textContent = object.name;
        button.disabled = layer.visible === false || layer.locked === true;
        button.setAttribute('aria-pressed', String(selected.has(object.id)));
        const objectRow = button.parentElement!;
        const [up, down] = Array.from(
          objectRow.querySelectorAll<HTMLButtonElement>('.object-order-action'),
        );
        const objectIndex = virtual ? virtualStart + index : index;
        up.setAttribute('aria-label', `Bring ${object.name} forward`);
        down.setAttribute('aria-label', `Send ${object.name} backward`);
        up.title = `Bring ${object.name} forward`;
        down.title = `Send ${object.name} backward`;
        up.disabled = button.disabled || objectIndex === 0;
        down.disabled = button.disabled || objectIndex === objects.length - 1;
        objectRow.dataset.selected = String(selected.has(object.id));
        objectRow.classList.remove('is-parked');
        objectRow.style.removeProperty('top');
        button.classList.remove('is-parked');
        const reference = virtual
          ? objectList.children[index + 1]
          : objectList.children[index];
        if (reference !== objectRow)
          objectList.insertBefore(
            objectRow,
            reference ?? (virtual ? bottomSpacer : null),
          );
      });
      // Keep an off-screen focused or dragged row mounted without occupying scroll space.
      if (virtual)
        for (const [objectId, button] of objectButtons) {
          if (visible.some((object) => object.id === objectId)) continue;
          const index = objects.findIndex((object) => object.id === objectId);
          if (index >= 0) {
            button.classList.add('is-parked');
            button.parentElement!.classList.add('is-parked');
            button.parentElement!.style.top = `${virtualPaddingTop + index * virtualRowHeight}px`;
          }
        }
    }
    /** Ends name editing and optionally commits the new layer name. */
    function finishEditing(save: boolean, restoreFocus: boolean): void {
      if (!editing) return;
      editing = false;
      if (save) design.renameLayer(id, input.value.trim() || layerName);
      input.replaceWith(name);
      if (restoreFocus) name.focus();
    }
    /** Updates the row and its independent visibility and lock controls. */
    function render(
      layer: DocumentLayer,
      objects: readonly RectangleObject[],
      selected: ReadonlySet<string>,
    ): void {
      layerName = layer.name;
      const active = design.activeLayerId === id;
      row.dataset.active = String(active);
      if (!editing) nameText.textContent = layer.name;
      count.textContent = String(objects.length);
      name.setAttribute(
        'aria-description',
        `${objects.length} ${objects.length === 1 ? 'object' : 'objects'}`,
      );
      name.setAttribute(
        'aria-label',
        `${active ? 'Rename' : 'Select'} ${layer.name}`,
      );
      name.setAttribute('aria-pressed', String(active));
      name.title = `${active ? `Rename ${layer.name}` : `Select ${layer.name}`} · Drag to reorder`;
      toggle.setAttribute('aria-label', `Toggle objects for ${layer.name}`);
      const shown = layer.visible !== false,
        locked = layer.locked === true;
      const visibilityLabel = `${shown ? 'Hide' : 'Show'} ${layer.name}`;
      const propertiesLabel = `Properties for ${layer.name}`;
      properties.setAttribute('aria-label', propertiesLabel);
      properties.title = propertiesLabel;
      const lockLabel = `${locked ? 'Unlock' : 'Lock'} ${layer.name}`;
      visibility.setAttribute('aria-label', visibilityLabel);
      visibility.title = visibilityLabel;
      visibility.setAttribute('aria-pressed', String(!shown));
      if (shown !== shownIcon) {
        visibility.replaceChildren(
          createIcon(shown ? eyeIcon : eyeSlashIcon, { size: 16 }),
        );
        shownIcon = shown;
      }
      lock.setAttribute('aria-label', lockLabel);
      lock.title = lockLabel;
      lock.setAttribute('aria-pressed', String(locked));
      if (locked !== lockedIcon) {
        lock.replaceChildren(
          createIcon(locked ? lockIcon : lockOpenIcon, { size: 16 }),
        );
        lockedIcon = locked;
      }
      remove.setAttribute('aria-label', `Delete ${layer.name}`);
      remove.title = locked
        ? `Unlock ${layer.name} to delete`
        : `Delete ${layer.name}`;
      remove.disabled = locked;
      const layerIndex = design.layers.findIndex((item) => item.id === id);
      moveUp.setAttribute('aria-label', `Bring ${layer.name} forward`);
      moveDown.setAttribute('aria-label', `Send ${layer.name} backward`);
      moveUp.title = `Bring ${layer.name} forward`;
      moveDown.title = `Send ${layer.name} backward`;
      moveUp.disabled = locked || layerIndex === 0;
      moveDown.disabled = locked || layerIndex === design.layers.length - 1;
      name.draggable = !locked;
      lastLayer = layer;
      lastObjects = objects;
      lastSelected = selected;
      // Collapsed layers do not need thousands of hidden object buttons.
      if (!objectList.hidden) renderObjects(layer, objects, selected);
    }
    toggle.addEventListener(
      'click',
      () => {
        const expanded = toggle.getAttribute('aria-expanded') !== 'true';
        toggle.setAttribute('aria-expanded', String(expanded));
        objectList.hidden = !expanded;
        if (expanded && lastLayer)
          renderObjects(lastLayer, lastObjects, lastSelected);
      },
      { signal: rowSignal },
    );
    name.addEventListener(
      'click',
      () => {
        if (design.activeLayerId !== id) {
          workspace.cancelGesture();
          design.setActiveLayer(id);
          return;
        }
        editing = true;
        input.value = layerName;
        name.replaceWith(input);
        input.focus();
        input.select();
      },
      { signal: rowSignal },
    );
    input.addEventListener('blur', () => finishEditing(true, false), {
      signal: rowSignal,
    });
    input.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Enter' || event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          finishEditing(event.key === 'Enter', true);
        }
      },
      { signal: rowSignal },
    );
    objectList.addEventListener(
      'click',
      (event) => {
        if (!(event.target instanceof Element)) return;
        const action = event.target.closest<HTMLButtonElement>(
          '.object-order-action',
        );
        if (action) {
          const index = lastObjects.findIndex(
            (object) => object.id === action.dataset.objectId,
          );
          const up = action.dataset.direction === 'up';
          const target = lastObjects[index + (up ? -1 : 1)];
          if (target && action.dataset.objectId) {
            workspace.cancelGesture();
            design.moveObjectsInLayer(
              [action.dataset.objectId],
              target.id,
              up ? 'before' : 'after',
            );
          }
          return;
        }
        const objectId =
          event.target.closest<HTMLButtonElement>('.layer-object')?.dataset
            .objectId;
        if (
          !objectId ||
          !objectButtons.has(objectId) ||
          !design.canEditLayer(id)
        )
          return;
        workspace.cancelGesture();
        tools.setActive('select');
        design.setActiveLayer(id);
        if (event.shiftKey) {
          const selected = selection.getSelectedIds();
          selection.setSelectedIds(
            selected.includes(objectId)
              ? selected.filter((selectedId) => selectedId !== objectId)
              : [...selected, objectId],
          );
        } else selection.setSelectedId(objectId);
      },
      { signal: rowSignal },
    );
    objectList.addEventListener(
      'dragstart',
      (event) => {
        if (!(event.target instanceof Element) || !event.dataTransfer) return;
        const objectId =
          event.target.closest<HTMLButtonElement>('.layer-object')?.dataset
            .objectId;
        if (
          !objectId ||
          !objectButtons.has(objectId) ||
          !design.canEditLayer(id)
        ) {
          event.preventDefault();
          return;
        }
        draggedIds = selectForTransfer(objectId);
        draggedObjectId = objectId;
        event.dataTransfer.effectAllowed = 'move';
        // The payload stays within this editor; the marker only enables native drag-and-drop.
        event.dataTransfer.setData('application/x-2d-design-objects', '1');
      },
      { signal: rowSignal },
    );
    name.addEventListener(
      'dragstart',
      (event) => {
        const layer = design.layers.find((item) => item.id === id);
        if (!event.dataTransfer || !layer || layer.locked) {
          event.preventDefault();
          return;
        }
        draggedLayerId = id;
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('application/x-2d-design-layer', '1');
      },
      { signal: rowSignal },
    );
    group.addEventListener(
      'dragover',
      (event) => {
        if (draggedLayerId) {
          if (draggedLayerId === id) {
            clearDropHighlight();
            return;
          }
          event.preventDefault();
          if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
          highlightDrop(row, dropPlacement(event, row));
          return;
        }
        const target =
          event.target instanceof Element
            ? event.target.closest<HTMLElement>('.layer-object-row')
            : null;
        const targetId =
          target?.querySelector<HTMLButtonElement>('.layer-object')?.dataset
            .objectId;
        const canReorder =
          targetId &&
          !draggedIds.includes(targetId) &&
          draggedIds.length > 0 &&
          design.canEditLayer(id) &&
          draggedIds.every((objectId) =>
            design.objects.some(
              (object) => object.id === objectId && object.layerId === id,
            ),
          );
        if (target && canReorder) {
          event.preventDefault();
          if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
          highlightDrop(target, dropPlacement(event, target));
          return;
        }
        if (!canDrop(id)) {
          clearDropHighlight();
          return;
        }
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
        highlightDrop(row);
      },
      { signal: rowSignal },
    );
    group.addEventListener(
      'dragleave',
      (event) => {
        if (
          event.relatedTarget instanceof Node &&
          group.contains(event.relatedTarget)
        )
          return;
        if (dropRow && group.contains(dropRow)) clearDropHighlight();
      },
      { signal: rowSignal },
    );
    group.addEventListener(
      'drop',
      (event) => {
        if (draggedLayerId && draggedLayerId !== id) {
          event.preventDefault();
          workspace.cancelGesture();
          design.moveLayer(draggedLayerId, id, dropPlacement(event, row));
          clearDrag();
          return;
        }
        if (
          dropRow?.classList.contains('layer-object-row') &&
          group.contains(dropRow)
        ) {
          const targetId =
            dropRow.querySelector<HTMLButtonElement>('.layer-object')?.dataset
              .objectId;
          if (targetId) {
            event.preventDefault();
            workspace.cancelGesture();
            design.moveObjectsInLayer(
              draggedIds,
              targetId,
              dropPlacement(event, dropRow),
            );
          }
          clearDrag();
          return;
        }
        if (!canDrop(id)) return;
        event.preventDefault();
        workspace.cancelGesture();
        if (design.moveObjectsToLayer(draggedIds, id)) {
          toggle.setAttribute('aria-expanded', 'true');
          objectList.hidden = false;
          if (lastLayer) renderObjects(lastLayer, lastObjects, lastSelected);
        }
        clearDrag();
      },
      { signal: rowSignal },
    );
    objectList.addEventListener(
      'keydown',
      (event) => {
        if (
          virtual &&
          event.key === 'Tab' &&
          event.target instanceof HTMLElement &&
          event.target.dataset.objectId &&
          (event.shiftKey
            ? event.target.classList.contains('layer-object')
            : event.target.matches(
                '.object-order-action[data-direction="down"]',
              ))
        ) {
          const currentObjectId = event.target.dataset.objectId;
          const index = lastObjects.findIndex(
            (object) => object.id === currentObjectId,
          );
          const next = index + (event.shiftKey ? -1 : 1);
          if (
            next >= 0 &&
            next < lastObjects.length &&
            !objectButtons.has(lastObjects[next].id)
          ) {
            const menu = objectList.closest<HTMLElement>('.floating-menu');
            if (menu && lastLayer) {
              event.preventDefault();
              menu.scrollTop +=
                objectList.getBoundingClientRect().top +
                virtualPaddingTop +
                next * virtualRowHeight -
                menu.getBoundingClientRect().top -
                40;
              renderObjects(lastLayer, lastObjects, lastSelected, true);
              objectButtons.get(lastObjects[next].id)?.focus();
            }
          }
          return;
        }
        if (
          !event.altKey ||
          event.ctrlKey ||
          event.metaKey ||
          event.shiftKey ||
          (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') ||
          !(event.target instanceof Element)
        )
          return;
        const objectId =
          event.target.closest<HTMLButtonElement>('.layer-object')?.dataset
            .objectId;
        const index = design.layers.findIndex((layer) => layer.id === id);
        const target =
          design.layers[index + (event.key === 'ArrowUp' ? -1 : 1)];
        if (
          !objectId ||
          !target ||
          !design.canEditLayer(id) ||
          !design.canEditLayer(target.id)
        )
          return;
        const ids = selectForTransfer(objectId);
        if (design.moveObjectsToLayer(ids, target.id)) {
          event.preventDefault();
          event.stopPropagation();
          views.get(target.id)?.reveal(objectId, true);
        }
      },
      { signal: rowSignal },
    );
    visibility.addEventListener(
      'click',
      () => {
        workspace.cancelGesture();
        const layer = design.layers.find((item) => item.id === id);
        if (layer) design.setLayerVisible(id, layer.visible === false);
      },
      { signal: rowSignal },
    );
    properties.addEventListener(
      'click',
      () => propertiesDialog.open(id, properties),
      { signal: rowSignal },
    );
    lock.addEventListener(
      'click',
      () => {
        workspace.cancelGesture();
        const layer = design.layers.find((item) => item.id === id);
        if (layer) design.setLayerLocked(id, layer.locked !== true);
      },
      { signal: rowSignal },
    );
    /** Moves this layer by one position without selecting or renaming it. */
    function moveLayerBy(direction: -1 | 1): void {
      const index = design.layers.findIndex((layer) => layer.id === id);
      const target = design.layers[index + direction];
      if (!target) return;
      workspace.cancelGesture();
      design.moveLayer(id, target.id, direction < 0 ? 'before' : 'after');
    }
    moveUp.addEventListener('click', () => moveLayerBy(-1), {
      signal: rowSignal,
    });
    moveDown.addEventListener('click', () => moveLayerBy(1), {
      signal: rowSignal,
    });
    remove.addEventListener(
      'click',
      () => {
        const layer = design.layers.find((item) => item.id === id);
        if (!layer || layer.locked) return;
        deleteConfirmation.open(
          remove,
          keyboard,
          `Delete “${layer.name}” and all its objects?`,
          () => {
            workspace.cancelGesture();
            design.deleteLayer(id);
            add.focus({ preventScroll: true });
          },
        );
      },
      { signal: rowSignal },
    );
    row.append(
      toggle,
      name,
      moveUp,
      moveDown,
      properties,
      visibility,
      lock,
      remove,
    );
    group.append(row, objectList);
    return {
      element: group,
      render,
      /** Reveals a moved object and optionally keeps keyboard focus on it. */
      reveal(objectId: string, focus: boolean) {
        toggle.setAttribute('aria-expanded', 'true');
        objectList.hidden = false;
        if (lastLayer)
          renderObjects(lastLayer, lastObjects, lastSelected, true);
        if (focus && virtual && !objectButtons.has(objectId)) {
          const index = lastObjects.findIndex(
            (object) => object.id === objectId,
          );
          const menu = objectList.closest<HTMLElement>('.floating-menu');
          if (index >= 0 && menu && lastLayer) {
            menu.scrollTop +=
              objectList.getBoundingClientRect().top +
              virtualPaddingTop +
              index * virtualRowHeight -
              menu.getBoundingClientRect().top -
              40;
            renderObjects(lastLayer, lastObjects, lastSelected, true);
          }
        }
        if (focus) objectButtons.get(objectId)?.focus();
      },
      /** Refreshes the visible window after menu scrolling or reopening. */
      refresh() {
        if (!objectList.hidden && lastLayer)
          renderObjects(lastLayer, lastObjects, lastSelected, true);
      },
      destroy: () => lifetime.abort(),
    };
  }
  /** Reconciles layer rows in top-to-bottom stacking order. */
  function render(): void {
    const objectCount = design.objects.length;
    total.textContent = `${objectCount} ${objectCount === 1 ? 'object' : 'objects'}`;
    const ids = new Set(design.layers.map((layer) => layer.id));
    for (const [id, view] of views) {
      if (!ids.has(id)) {
        view.destroy();
        view.element.remove();
        views.delete(id);
      }
    }
    const objectsByLayer = new Map<string, RectangleObject[]>();
    for (const object of design.objects) {
      const group = objectsByLayer.get(object.layerId) ?? [];
      group.push(object);
      objectsByLayer.set(object.layerId, group);
    }
    const selected = new Set(selection.getSelectedIds());
    design.layers.forEach((layer, index) => {
      let view = views.get(layer.id);
      if (!view) {
        view = createLayerView(layer.id);
        views.set(layer.id, view);
      }
      if (layerList.children[index] !== view.element)
        layerList.insertBefore(view.element, layerList.children[index] ?? null);
      view.render(
        layer,
        (objectsByLayer.get(layer.id) ?? []).reverse(),
        selected,
      );
    });
  }
  add.addEventListener(
    'click',
    () => {
      workspace.cancelGesture();
      design.addLayer();
    },
    { signal },
  );
  document.addEventListener('dragend', clearDrag, { signal });
  let scrollFrame = 0;
  /** Limits scroll-window reconciliation to one pass per screen frame. */
  function refreshVisibleRows(): void {
    if (scrollFrame) return;
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = 0;
      views.forEach((view) => view.refresh());
    });
  }
  window.addEventListener('resize', refreshVisibleRows, { signal });
  document.addEventListener(
    'scroll',
    (event) => {
      if (
        event.target instanceof HTMLElement &&
        event.target.contains(layerList)
      )
        refreshVisibleRows();
    },
    { capture: true, signal },
  );
  document.addEventListener(
    'toggle',
    (event) => {
      if (
        event.target instanceof HTMLElement &&
        event.target.contains(layerList) &&
        event.target.matches(':popover-open')
      )
        refreshVisibleRows();
    },
    { capture: true, signal },
  );
  const unsubscribers = [design.subscribe(render), selection.subscribe(render)];
  signal.addEventListener(
    'abort',
    () => {
      clearDrag();
      if (scrollFrame) cancelAnimationFrame(scrollFrame);
      unsubscribers.forEach((remove) => remove());
      views.forEach((view) => view.destroy());
    },
    { once: true },
  );
  render();
  contents.append(heading, layerList, add);
  return contents;
}

/** Creates properties for shapes explicitly selected in Select mode. */
function createPropertiesContents(
  design: DesignDocument,
  selection: SelectionState,
  tools: ToolState,
  signal: AbortSignal,
): DocumentFragment {
  const contents = document.createDocumentFragment();
  const heading = document.createElement('h2');
  heading.className = 'menu-heading';
  heading.textContent = 'Properties';
  const message = document.createElement('p');
  message.className = 'properties-empty';
  const fields = document.createElement('div');
  fields.className = 'properties-fields';
  const inputs = new Map<string, HTMLInputElement>();
  const wrappers = new Map<string, HTMLElement>();
  const labels = new Map<string, HTMLLabelElement>();
  const definitions = [
    ['x', 'X'],
    ['y', 'Y'],
    ['width', 'Width'],
    ['height', 'Height'],
    ['length', 'Length'],
    ['rotation', 'Rotation'],
    ['count', 'Sides / points'],
    ['radius', 'Arc radius (mm)'],
    ['start', 'Start angle (°)'],
    ['sweep', 'Sweep (°)'],
  ] as const;
  for (const [key, label] of definitions) {
    const wrapper = document.createElement('div');
    wrapper.className = 'property-field';
    const fieldLabel = document.createElement('label');
    fieldLabel.textContent = label;
    fieldLabel.htmlFor = `property-${key}`;
    const control = document.createElement('div');
    control.className = 'property-input';
    const input = document.createElement('input');
    input.id = `property-${key}`;
    input.type = 'number';
    input.step = key === 'count' ? '1' : 'any';
    if (key === 'width' || key === 'height') input.min = '0.000001';
    if (key === 'length') input.min = '0';
    if (key === 'radius') input.min = '0.001';
    if (key === 'count') {
      input.min = '3';
      input.max = '64';
    }
    input.addEventListener(
      'change',
      () => {
        // Property edits apply only to an explicit selection in Select mode.
        if (tools.getActive() !== 'select') return;
        const value = input.valueAsNumber;
        if (!Number.isFinite(value)) {
          if (key === 'length') {
            const line = design.objects.find(
              (item) =>
                item.id === selection.getSelectedId() && item.type === 'line',
            );
            input.value = line ? String(line.width) : '';
          }
          if (key === 'radius' || key === 'start' || key === 'sweep')
            input.setAttribute('aria-invalid', 'true');
          render();
          return;
        }
        const selectedArcObject = design.objects.find(
          (item) => item.id === selection.getSelectedId(),
        );
        const selectedArc = selectedArcObject
          ? circularArc(selectedArcObject)
          : undefined;
        const selectedIds = new Set(selection.getSelectedIds());
        const selected = design.objects.filter((item) =>
          selectedIds.has(item.id),
        );
        if (
          !selected.length ||
          (['width', 'height'].includes(key) && value <= 0)
        ) {
          render();
          return;
        }
        if (key === 'count') {
          if (selected.length === 1)
            design.updateShapeCount(selected[0].id, value);
          render();
          return;
        }
        if (key === 'length') {
          const line =
            selected.length === 1 && selected[0].type === 'line'
              ? selected[0]
              : undefined;
          if (!line || value <= 0) {
            input.value = line ? String(line.width) : '';
            render();
            return;
          }
          if (line.width === value) return;
          const originalBounds = shapeBounds(line);
          // Keep the displayed canvas-aligned X and Y fixed while changing the true length.
          const resized = {
            ...line,
            x: line.x + (line.width - value) / 2,
            width: value,
          };
          const nextBounds = shapeBounds(resized);
          design.updateRectangle(line.id, {
            ...resized,
            x: resized.x + originalBounds.x - nextBounds.x,
            y: resized.y + originalBounds.y - nextBounds.y,
          });
          render();
          return;
        }
        if (key === 'radius' || key === 'start' || key === 'sweep') {
          if (
            !selectedArc ||
            !selectedArcObject ||
            (key === 'radius' && value < 0.001) ||
            (key === 'sweep' && (Math.abs(value) < 1 || Math.abs(value) > 359))
          ) {
            input.setAttribute('aria-invalid', 'true');
            render();
            return;
          }
          input.removeAttribute('aria-invalid');
          const next = {
            ...selectedArc,
            [key]: key === 'start' ? ((value % 360) + 360) % 360 : value,
          };
          design.updateArc(
            selectedArcObject.id,
            arcEditGeometry(selectedArcObject, next),
          );
          render();
          return;
        }
        const frame = selectionBounds(selected);
        if (
          selectedArc &&
          selectedArcObject &&
          (key === 'width' || key === 'height')
        ) {
          const factor = value / frame[key];
          if (!Number.isFinite(factor) || selectedArc.radius * factor < 0.001) {
            render();
            return;
          }
          // Scale the true circle uniformly about the bounds' top-left, as Vectora does.
          const next = {
            ...selectedArc,
            cx: frame.x + (selectedArc.cx - frame.x) * factor,
            cy: frame.y + (selectedArc.cy - frame.y) * factor,
            radius: selectedArc.radius * factor,
          };
          design.updateArc(
            selectedArcObject.id,
            arcEditGeometry(selectedArcObject, next),
          );
          render();
          return;
        }
        const before = selected.map((object) => ({
          id: object.id,
          bounds: { ...object },
        }));
        let updated: RectangleBounds[];
        if (key === 'x' || key === 'y') {
          const origin = selectedArc
            ? { x: selectedArc.cx, y: selectedArc.cy }
            : frame;
          updated = selected.map((object) => ({
            ...object,
            x: key === 'x' ? value + (object.x - origin.x) : object.x,
            y: key === 'y' ? value + (object.y - origin.y) : object.y,
          }));
        } else if (key === 'width' || key === 'height') {
          const end = { x: frame.x + frame.width, y: frame.y + frame.height };
          const target = {
            x: frame.x + (key === 'width' ? value : frame.width),
            y: frame.y + (key === 'height' ? value : frame.height),
          };
          updated = scaleGroup(selected, frame, 4, end, target);
        } else if (key === 'rotation') {
          const angle =
            selected.length === 1
              ? selected[0].rotation
              : selection.getGroupRotation();
          updated = rotateGroup(
            selected,
            selectedArc
              ? { x: selectedArc.cx, y: selectedArc.cy }
              : rectangleCentre(frame),
            value - angle,
          );
          if (selected.length > 1) selection.setGroupRotation(value);
        } else return;
        design.updateRectangles(
          before.map(({ id }, index) => ({ id, bounds: updated[index] })),
        );
        design.commitRectangles(before);
        render();
      },
      { signal },
    );
    control.append(input);
    wrapper.append(fieldLabel, control);
    fields.append(wrapper);
    inputs.set(key, input);
    wrappers.set(key, wrapper);
    labels.set(key, fieldLabel);
  }
  const imageProperties = document.createElement('div');
  imageProperties.className = 'image-properties';
  const imageSliders = new Map<'opacity' | 'saturation', HTMLInputElement>();
  let beforeImageEdit: RectangleObject | undefined;
  /** Records one slider gesture as a single undoable edit. */
  function finishImageEdit(): void {
    if (beforeImageEdit)
      design.commitObject(beforeImageEdit.id, beforeImageEdit);
    beforeImageEdit = undefined;
  }
  for (const [key, title] of [
    ['opacity', 'Opacity'],
    ['saturation', 'Colour'],
  ] as const) {
    const label = document.createElement('label');
    label.className = 'preview-material-slider';
    const text = document.createElement('span');
    text.textContent = title;
    const output = document.createElement('output');
    const input = document.createElement('input');
    input.type = 'range';
    input.min = '0';
    input.max = '100';
    input.step = '1';
    input.setAttribute('aria-label', title);
    if (key === 'saturation') input.title = 'Black and white to full colour';
    input.addEventListener(
      'input',
      () => {
        const object = design.objects.find(
          (item) => item.id === selection.getSelectedId(),
        );
        if (
          tools.getActive() !== 'select' ||
          !object?.image ||
          !design.canEditLayer(object.layerId)
        )
          return;
        if (beforeImageEdit && beforeImageEdit.id !== object.id)
          finishImageEdit();
        beforeImageEdit ??= object;
        const value = input.valueAsNumber / 100;
        output.value = `${input.value}%`;
        input.style.setProperty('--slider-progress', `${input.value}%`);
        if (key === 'saturation')
          input.setAttribute(
            'aria-valuetext',
            value === 0
              ? 'Black and white'
              : value === 1
                ? 'Full colour'
                : `${input.value}% colour`,
          );
        design.updateObject(
          object.id,
          { ...object, image: { ...object.image, [key]: value } },
          false,
        );
      },
      { signal },
    );
    input.addEventListener('change', finishImageEdit, { signal });
    input.addEventListener('blur', finishImageEdit, { signal });
    label.append(text, output, input);
    imageProperties.append(label);
    imageSliders.set(key, input);
  }
  /** Keeps the panel aligned with explicitly selected geometry. */
  function render(): void {
    const menu = fields.closest<HTMLElement>('.floating-menu');
    if (menu && !menu.matches(':popover-open')) return;
    const selectedIds = new Set(selection.getSelectedIds());
    const selected =
      tools.getActive() === 'select'
        ? design.objects.filter((item) => selectedIds.has(item.id))
        : [];
    heading.textContent =
      selected.length === 1
        ? selected[0].name
        : selected.length > 1
          ? `${selected.length} objects selected`
          : 'Properties';
    message.hidden = selected.length > 0;
    message.textContent = 'No object selected';
    fields.hidden = selected.length === 0;
    const image = selected.length === 1 ? selected[0].image : undefined;
    imageProperties.hidden = !image;
    if (image)
      for (const [key, input] of imageSliders) {
        const value = Math.round(image[key] * 100);
        input.value = String(value);
        input.disabled = !design.canEditLayer(selected[0].layerId);
        input.style.setProperty('--slider-progress', `${value}%`);
        input.parentElement!.querySelector('output')!.value = `${value}%`;
        if (key === 'saturation')
          input.setAttribute(
            'aria-valuetext',
            value === 0
              ? 'Black and white'
              : value === 100
                ? 'Full colour'
                : `${value}% colour`,
          );
      }
    if (!selected.length) return;

    const selectedArc =
      selected.length === 1 ? circularArc(selected[0]) : undefined;
    const selectedLine =
      selected.length === 1 && selected[0].type === 'line'
        ? selected[0]
        : undefined;
    wrappers.get('rotation')!.hidden = false;
    wrappers.get('width')!.hidden = Boolean(selectedLine);
    wrappers.get('height')!.hidden = Boolean(selectedLine);
    wrappers.get('length')!.hidden = !selectedLine;
    labels.get('x')!.textContent = selectedArc ? 'Centre X' : 'X';
    labels.get('y')!.textContent = selectedArc ? 'Centre Y' : 'Y';
    labels.get('width')!.textContent = 'Width';
    labels.get('rotation')!.textContent = 'Rotation';
    const countShape =
      selected.length === 1 &&
      (selected[0].type === 'polygon' || selected[0].type === 'star')
        ? selected[0]
        : undefined;
    wrappers.get('count')!.hidden = !countShape;
    for (const key of ['radius', 'start', 'sweep'])
      wrappers.get(key)!.hidden = !selectedArc;
    if (countShape && document.activeElement !== inputs.get('count'))
      inputs.get('count')!.value = String(countShape.count);
    if (selectedLine && document.activeElement !== inputs.get('length'))
      inputs.get('length')!.value = String(selectedLine.width);
    const frame = selectionBounds(selected);
    inputs.get('width')!.disabled = frame.width < 1e-10;
    inputs.get('height')!.disabled = frame.height < 1e-10;
    for (const [key, value] of Object.entries({
      x: selectedArc?.cx ?? frame.x,
      y: selectedArc?.cy ?? frame.y,
      width: frame.width,
      height: frame.height,
      rotation:
        selected.length === 1
          ? selected[0].rotation
          : selection.getGroupRotation(),
    })) {
      const input = inputs.get(key)!;
      if (document.activeElement !== input) input.value = String(value);
    }
    if (selectedArc) {
      for (const [key, value] of Object.entries({
        radius: selectedArc.radius,
        start: ((selectedArc.start % 360) + 360) % 360,
        sweep: selectedArc.sweep,
      })) {
        const input = inputs.get(key)!;
        if (document.activeElement !== input) input.value = String(value);
      }
    }
  }
  const unsubscribers = [
    design.subscribe(render),
    selection.subscribe(render),
    tools.subscribe(render),
  ];
  // Refresh on opening; hidden property fields need no work during canvas drags.
  document.addEventListener(
    'toggle',
    (event) => {
      const menu = fields.closest<HTMLElement>('.floating-menu');
      if (event.target === menu && menu?.matches(':popover-open')) render();
    },
    { capture: true, signal },
  );
  signal.addEventListener(
    'abort',
    () => unsubscribers.forEach((remove) => remove()),
    { once: true },
  );
  render();
  contents.append(heading, message, fields, imageProperties);
  return contents;
}

/** Creates the expanding Search control and its searchable tool results. */
function createSearchControl(
  registerOpen: (close: () => void) => void,
  keyboard: KeyboardControls,
  signal: AbortSignal,
  catalog: readonly ToolDefinition[],
  activate: (id: ToolDefinition['id']) => void,
): HTMLElement {
  const control = document.createElement('div');
  control.className = 'search-control';
  const button = createPlaceholderButton('Search', searchIcon);
  button.classList.add('search-icon-button');
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-controls', 'search-input');
  const input = document.createElement('input');
  input.id = 'search-input';
  input.type = 'text';
  input.className = 'search-input';
  input.placeholder = 'Search tools…';
  input.setAttribute('aria-label', 'Search tools');
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-controls', 'tool-search-list');
  input.setAttribute('aria-hidden', 'true');
  input.autocomplete = 'off';
  input.disabled = true;
  const results = document.createElement('div');
  results.id = 'tool-search-results';
  results.className = 'floating-menu search-results';
  results.setAttribute('popover', 'manual');
  results.setAttribute('aria-hidden', 'true');
  results.inert = true;
  const list = document.createElement('div');
  list.id = 'tool-search-list';
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', 'Tool results');
  const empty = document.createElement('p');
  empty.className = 'search-empty';
  empty.setAttribute('role', 'status');
  empty.textContent = 'No tools found';
  results.append(createMenuHeading('Search results'), list, empty);
  control.append(button, input, results);
  let matches: ToolDefinition[] = [];
  let activeIndex = 0;
  let unregisterEscape: (() => void) | undefined;

  /** Positions the top-layer results below the search control as the viewport changes. */
  function positionResults(): void {
    if (button.getAttribute('aria-expanded') !== 'true') return;
    const anchor = control.getBoundingClientRect();
    const gap = uiSpacing(8);
    const edge = uiSpacing(12);
    const buttonSize = button.getBoundingClientRect().width;
    const width = Math.min(
      uiSpacing(240),
      Math.max(buttonSize, window.innerWidth - buttonSize - gap - 2 * edge),
    );
    results.style.width = `${width}px`;
    results.style.left = `${anchor.right - width}px`;
    results.style.top = `${anchor.bottom + gap}px`;
    results.style.maxHeight = `${Math.max(0, window.innerHeight - anchor.bottom - gap - edge)}px`;
  }
  /** Selects a result, closes Search, and returns focus to the workspace. */
  function choose(tool: ToolDefinition): void {
    setSearchOpen(false);
    activate(tool.id);
  }
  /** Updates the highlighted option while preserving focus in the input. */
  function updateActive(scroll = false): void {
    const options = list.querySelectorAll<HTMLElement>('[role="option"]');
    options.forEach((option, index) =>
      option.setAttribute('aria-selected', String(index === activeIndex)),
    );
    const active = options[activeIndex];
    if (active) {
      input.setAttribute('aria-activedescendant', active.id);
      if (scroll) active.scrollIntoView({ block: 'nearest' });
    } else input.removeAttribute('aria-activedescendant');
  }
  /** Filters implemented tools by name or keywords and rebuilds the small result list. */
  function renderResults(): void {
    const words = input.value
      .trim()
      .toLocaleLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    matches = catalog.filter((tool) => {
      const text =
        `${tool.label} ${tool.group} ${tool.keywords}`.toLocaleLowerCase();
      return words.every((word) => text.includes(word));
    });
    activeIndex = 0;
    list.replaceChildren();
    for (const tool of matches) {
      const option = createMenuEntry(tool.label, tool.icon);
      option.id = `${input.id}-option-${tool.id}`;
      option.setAttribute('role', 'option');
      option.dataset.toolId = tool.id;
      option.tabIndex = -1;
      list.append(option);
    }
    empty.hidden = matches.length > 0;
    updateActive();
  }
  /** Collapses Search without moving focus from the user's next target. */
  function closeSearch(): void {
    setSearchOpen(false);
  }
  /** Synchronizes expansion, top-layer interaction, and accessible focus. */
  function setSearchOpen(open: boolean): void {
    if ((button.getAttribute('aria-expanded') === 'true') === open) return;
    if (open) registerOpen(closeSearch);
    else {
      unregisterEscape?.();
      unregisterEscape = undefined;
    }
    button.setAttribute('aria-expanded', String(open));
    control.toggleAttribute('data-search-open', open);
    input.disabled = !open;
    input.setAttribute('aria-hidden', String(!open));
    input.setAttribute('aria-expanded', String(open));
    results.inert = !open;
    results.setAttribute('aria-hidden', String(!open));
    if (open) {
      input.value = '';
      renderResults();
      results.showPopover();
      positionResults();
      unregisterEscape = keyboard.pushEscapeOverlay({
        dismiss: () => {
          closeSearch();
          button.focus();
        },
        ownsEditableEscape: (target) => target === input,
      });
      input.focus();
    } else {
      input.removeAttribute('aria-activedescendant');
      results.hidePopover();
    }
  }
  input.addEventListener('input', renderResults, { signal });
  results.addEventListener(
    'click',
    (event) => {
      if (!(event.target instanceof Element)) return;
      const option = event.target.closest<HTMLElement>('[data-tool-id]');
      const tool = matches.find((entry) => entry.id === option?.dataset.toolId);
      if (tool) choose(tool);
    },
    { signal },
  );
  results.addEventListener(
    'pointermove',
    (event) => {
      if (!(event.target instanceof Element)) return;
      const option = event.target.closest<HTMLElement>('[data-tool-id]');
      const index = matches.findIndex(
        (entry) => entry.id === option?.dataset.toolId,
      );
      if (index >= 0 && index !== activeIndex) {
        activeIndex = index;
        updateActive();
      }
    },
    { signal },
  );
  input.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        if (!matches.length) return;
        event.preventDefault();
        const delta = event.key === 'ArrowDown' ? 1 : -1;
        activeIndex = (activeIndex + delta + matches.length) % matches.length;
        updateActive(true);
      } else if (event.key === 'Enter' && matches[activeIndex]) {
        event.preventDefault();
        choose(matches[activeIndex]);
      }
    },
    { signal },
  );
  button.addEventListener(
    'click',
    () => setSearchOpen(button.getAttribute('aria-expanded') !== 'true'),
    { signal },
  );
  // A popover retains its DOM ancestry, so clicks on results stay inside Search.
  document.addEventListener(
    'pointerdown',
    (event) => {
      if (
        button.getAttribute('aria-expanded') === 'true' &&
        event.target instanceof Node &&
        !control.contains(event.target)
      )
        closeSearch();
    },
    { signal },
  );
  window.addEventListener('resize', positionResults, { signal });
  const observer = new ResizeObserver(positionResults);
  observer.observe(control);
  signal.addEventListener(
    'abort',
    () => {
      closeSearch();
      observer.disconnect();
    },
    { once: true },
  );
  return control;
}

/** A menu label, trusted SVG source, and optional implemented action. */
interface MenuEntry {
  readonly category?: string;
  readonly label: string;
  readonly icon: string;
  readonly description?: string;
  readonly onActivate?: () => void;
  readonly toolId?: ToolDefinition['id'];
}

/** Creates a button and its separate, dismissible menu. */
function createMenuControl(
  label: string,
  iconSource: string,
  menuId: string,
  entries: readonly MenuEntry[],
  registerOpen: (close: () => void) => void,
  keyboard: KeyboardControls,
  signal: AbortSignal,
  placement: MenuPlacement = 'right',
  contents?: DocumentFragment,
  onCreate?: (close: MenuCloser) => void,
): HTMLElement {
  const control = document.createElement('div');
  control.className = 'menu-control';
  const button = createPlaceholderButton(label, iconSource);
  if (placement === 'below') control.classList.add('file-control');
  if (placement === 'left') control.classList.add('right-menu-control');
  const menu = document.createElement('div');
  menu.id = menuId;
  menu.className = 'floating-menu';
  if (placement === 'right') menu.classList.add('tool-popout');
  if (menuId === 'layers-menu') menu.classList.add('layers-menu');
  if (menuId === 'properties-menu') menu.classList.add('properties-menu');
  menu.setAttribute('role', 'region');
  menu.setAttribute('aria-label', `${label} menu`);
  let movable: { handle: HTMLElement; close: HTMLButtonElement } | undefined;
  if (contents && (menuId === 'layers-menu' || menuId === 'properties-menu')) {
    const heading = contents.querySelector('.menu-heading');
    if (heading) {
      const header = document.createElement('div');
      header.className = 'menu-header';
      header.tabIndex = 0;
      header.setAttribute('role', 'group');
      header.setAttribute('aria-label', `Move ${label} panel`);
      header.setAttribute(
        'aria-description',
        'Drag or use the arrow keys to move this panel.',
      );
      const close = createLayerAction(`Close ${label}`, closeIcon);
      close.classList.add('menu-close');
      movable = { handle: header, close };
      heading.replaceWith(header);
      header.append(heading);
      header.append(close);
    }
  }
  const closeMenu = attachFloatingMenu(
    button,
    menu,
    placement,
    registerOpen,
    keyboard,
    signal,
    menuId === 'layers-menu'
      ? (event) =>
          historyAction(event) !== undefined ||
          ((event.code === 'Delete' || event.code === 'Backspace') &&
            event.target instanceof Node &&
            menu.contains(event.target))
      : undefined,
    movable,
  );
  onCreate?.(closeMenu);
  let category: string | undefined;
  for (const entry of entries) {
    if (entry.category && entry.category !== category) {
      category = entry.category;
      menu.classList.add('generator-menu');
      const heading = document.createElement('div');
      heading.className = 'menu-heading';
      heading.textContent = category;
      menu.append(heading);
    }
    const item = createMenuEntry(entry.label, entry.icon);
    if (entry.description) item.title = entry.description;
    if (!entry.onActivate) item.setAttribute('aria-disabled', 'true');
    if (entry.toolId) {
      item.dataset.toolId = entry.toolId;
      item.setAttribute('aria-pressed', 'false');
    }
    if (entry.onActivate)
      item.addEventListener(
        'click',
        () => {
          closeMenu();
          entry.onActivate?.();
        },
        { signal },
      );
    menu.append(item);
  }
  if (contents) menu.append(contents);
  control.append(button, menu);
  return control;
}

/** Creates the fixed editor controls and placeholder menu entries. */
export function createPlaceholderButtons(
  keyboard: KeyboardControls,
  signal: AbortSignal,
  design: DesignDocument,
  tools: ToolState,
  selection: SelectionState,
  workspace: Workspace,
  gridSettings: GridSettingsState,
  themeSettings: ThemeSettingsState,
  interfaceSettings: InterfaceSettings,
  deleteConfirmation: DeleteConfirmation,
  newDocument: () => void,
  saveDocument: () => void,
  openDocument: () => void,
  getProjectName: () => string,
  recovery: ProjectRecovery,
  onProjectDownload: () => void,
): {
  controls: DocumentFragment;
  closeAll: () => void;
} {
  const controls = document.createDocumentFragment();
  const topControls = document.createElement('div');
  topControls.className = 'top-controls';
  const container = document.createElement('div');
  container.className = 'placeholder-buttons';
  const rightControls = document.createElement('div');
  rightControls.className = 'right-controls';
  let closeActiveMenu: (() => void) | undefined;
  const movablePanelClosers: MenuCloser[] = [];

  /** Closes any previous menu before opening another. */
  function registerOpen(close: () => void): void {
    closeActiveMenu?.();
    closeActiveMenu = close;
  }

  const undo = createPlaceholderButton('Undo', undoIcon);
  const redo = createPlaceholderButton('Redo', redoIcon);
  const exportDialog = createExportDialog(
    design,
    workspace,
    keyboard,
    getProjectName,
    () =>
      topControls
        .querySelector<HTMLButtonElement>('[aria-label="File"]')
        ?.focus(),
    signal,
  );
  const saveAsDialog = createSaveAsDialog(
    design,
    workspace,
    keyboard,
    getProjectName,
    () =>
      topControls
        .querySelector<HTMLButtonElement>('[aria-label="File"]')
        ?.focus(),
    signal,
    onProjectDownload,
  );
  const layerPropertiesDialog = createLayerPropertiesDialog(
    design,
    keyboard,
    workspace,
    signal,
  );
  const visualiser = createPlaceholderButton('3D Visualiser', cubeIcon);
  const visualiserDialog = createPreview3dDialog(
    visualiser,
    design,
    workspace,
    keyboard,
    deleteConfirmation,
    () => {
      closeActiveMenu?.();
    },
    signal,
  );
  undo.addEventListener('click', workspace.undo, { signal });
  redo.addEventListener('click', workspace.redo, { signal });
  /** Reflects the availability of committed history. */
  function updateHistory(): void {
    undo.disabled = !design.canUndo();
    redo.disabled = !design.canRedo();
  }
  const unsubscribeHistory = design.subscribe(updateHistory);
  signal.addEventListener('abort', unsubscribeHistory, { once: true });
  updateHistory();
  topControls.append(
    createMenuControl(
      'File',
      fileIcon,
      'file-menu',
      [
        {
          label: 'New',
          icon: newIcon,
          onActivate: newDocument,
        },
        { label: 'Open', icon: openIcon, onActivate: openDocument },
        { label: 'Save', icon: saveIcon, onActivate: saveDocument },
        { label: 'Save As', icon: saveAsIcon, onActivate: saveAsDialog.open },
        { label: 'Export', icon: exportIcon, onActivate: exportDialog.open },
      ],
      registerOpen,
      keyboard,
      signal,
      'below',
    ),
    undo,
    redo,
    visualiser,
  );
  const traceDialog = createRasterToVectorDialog(
    design,
    tools,
    selection,
    workspace,
    keyboard,
    signal,
  );
  const imageImporter = createImageImporter(
    design,
    tools,
    selection,
    workspace,
    signal,
  );
  controls.append(imageImporter.element);
  let closeGenerator: (() => void) | undefined;
  let generatorRequest = 0;
  const generatorHost: GeneratorHost = {
    design,
    keyboard,
    centre() {
      const bounds = workspace.element.getBoundingClientRect();
      return screenToWorld(
        { x: bounds.width / 2, y: bounds.height / 2 },
        workspace.navigation.getViewport(),
      );
    },
    insert(artwork) {
      workspace.cancelGesture();
      design.insertGeneratedArtwork(artwork);
      tools.setActive('select');
      selection.setSelectedIds(artwork.objects.map((item) => item.id));
    },
    focus() {
      closeGenerator = undefined;
      if (signal.aborted) return;
      container
        .querySelector<HTMLButtonElement>('button[aria-label="Generators"]')
        ?.focus({ preventScroll: true });
    },
  };
  /** Loads the selected workbench only for the current, still-visible editor. */
  async function openGenerator(id: keyof typeof GENERATOR_TOOLS) {
    const request = ++generatorRequest;
    workspace.cancelGesture();
    const spec = GENERATOR_TOOLS[id];
    try {
      const { openGenerator: open } = await import('./generator-dialog');
      if (request === generatorRequest && !signal.aborted)
        closeGenerator = open(
          spec.family,
          'profile' in spec ? spec.profile : undefined,
          generatorHost,
          signal,
        );
    } catch (error) {
      if (!signal.aborted && request === generatorRequest)
        window.alert(
          error instanceof Error
            ? error.message
            : 'Could not open the generator.',
        );
    }
  }
  /** Activates any implemented tool through the same path for menus and search. */
  function activateTool(id: ToolDefinition['id']): void {
    closeActiveMenu?.();
    if (isGenerator(id)) {
      void openGenerator(id);
      return;
    }
    if (id === 'fill-colour' || id === 'fill-pattern' || id === 'fill-gradient') {
      selection.setSelectedId(null);
      tools.setActive(id);
      const panels = {
        'fill-colour': fillColourPanel,
        'fill-pattern': fillPatternPanel,
        'fill-gradient': fillGradientPanel,
      };
      for (const [mode, panel] of Object.entries(panels)) {
        if (id !== mode) panel.close();
      }
      panels[id].open(fillTools.querySelector('button')!);
      return;
    }
    if (id === 'click-contour') {
      selection.setSelectedId(null);
      tools.setActive(id);
      clickContour.open(shapesButton);
      return;
    }
    if (id === 'insert-image') {
      imageImporter.open();
      return;
    }
    if (id === 'raster-to-vector') {
      traceDialog.open();
      return;
    }
    if (id !== 'select') selection.setSelectedId(null);
    tools.setActive(id);
  }
  const catalog = Object.values(TOOL_CATALOG);
  /** Builds menu entries from the shared implemented-tool catalog. */
  function toolEntries(
    group: 'select' | 'shapes' | 'lines' | 'arcs' | 'dimensions' | 'delete',
  ): MenuEntry[] {
    return catalog
      .filter((tool) => tool.group === group)
      .map((tool) => ({
        label: tool.label,
        icon: tool.icon,
        toolId: tool.id,
        onActivate: () => activateTool(tool.id),
      }));
  }
  const select = createMenuControl(
    'Select',
    TOOL_CATALOG.select.icon,
    'select-menu',
    toolEntries('select'),
    registerOpen,
    keyboard,
    signal,
  );
  const selectButton = select.querySelector<HTMLButtonElement>(
    '.placeholder-button',
  )!;
  const shapes = createMenuControl(
    'Shapes',
    shapesIcon,
    'shapes-menu',
    toolEntries('shapes'),
    registerOpen,
    keyboard,
    signal,
  );
  const shapesButton = shapes.querySelector<HTMLButtonElement>(
    '.placeholder-button',
  )!;
  const lines = createMenuControl(
    'Lines',
    linesIcon,
    'lines-menu',
    toolEntries('lines'),
    registerOpen,
    keyboard,
    signal,
  );
  const arcs = createMenuControl(
    'Arcs',
    arcsIcon,
    'arcs-menu',
    toolEntries('arcs'),
    registerOpen,
    keyboard,
    signal,
  );
  const dimensions = createMenuControl(
    'Dimension Tools',
    rulerIcon,
    'dimensions-menu',
    toolEntries('dimensions'),
    registerOpen,
    keyboard,
    signal,
  );
  const dimensionButton = dimensions.querySelector<HTMLButtonElement>(
    '.placeholder-button',
  )!;
  /** Keeps tool highlights in sync with the active tool. */
  function updateToolButtons(): void {
    const active = tools.getActive();
    dimensionButton.setAttribute(
      'aria-pressed',
      String(active !== null && TOOL_CATALOG[active].group === 'dimensions'),
    );
    selectButton.setAttribute(
      'aria-pressed',
      String(active !== null && TOOL_CATALOG[active].group === 'select'),
    );
    shapesButton.setAttribute(
      'aria-pressed',
      String(active !== null && TOOL_CATALOG[active].group === 'shapes'),
    );
    arcs
      .querySelector<HTMLButtonElement>('.placeholder-button')
      ?.setAttribute(
        'aria-pressed',
        String(
          active === 'arc-centre' ||
            active === 'arc-three-point' ||
            active === 'arc-endpoints',
        ),
      );
    lines
      .querySelector<HTMLButtonElement>('.placeholder-button')
      ?.setAttribute(
        'aria-pressed',
        String(active !== null && TOOL_CATALOG[active].group === 'lines'),
      );
  }
  updateToolButtons();
  const unsubscribeTool = tools.subscribe(updateToolButtons);
  signal.addEventListener('abort', unsubscribeTool, { once: true });

  const deleteTools = createMenuControl(
    'Delete',
    eraserIcon,
    'delete-menu',
    toolEntries('delete'),
    registerOpen,
    keyboard,
    signal,
  );
  /** Reflects the implemented Delete tool without activating other tool buttons. */
  function updateDeleteButton(): void {
    deleteTools
      .querySelector<HTMLButtonElement>('.placeholder-button')
      ?.setAttribute(
        'aria-pressed',
        String(
          tools.getActive() === 'line-delete' ||
            tools.getActive() === 'delete-fill' ||
            tools.getActive() === 'dissect',
        ),
      );
  }
  updateDeleteButton();
  const unsubscribeDelete = tools.subscribe(updateDeleteButton);
  signal.addEventListener('abort', unsubscribeDelete, { once: true });
  const imageTools = createMenuControl(
    'Images',
    TOOL_CATALOG['raster-to-vector'].icon,
    'images-menu',
    [
      ...catalog
        .filter((tool) => tool.group === 'image')
        .map((tool) => ({
          label: tool.label,
          icon: tool.icon,
          onActivate: () => activateTool(tool.id),
        })),
    ],
    registerOpen,
    keyboard,
    signal,
  );
  const fillColourPanel = createFillColourPanel(tools, signal);
  const clickContour = createClickContour(design, workspace, tools, keyboard, signal);
  const fillPatternPanel = createFillPatternPanel(tools, keyboard, signal, registerOpen);
  const fillGradientPanel = createFillGradientPanel(tools, keyboard, signal, registerOpen);
  const fillTools = createMenuControl(
    'Fill',
    fillIcon,
    'fill-menu',
    [
      {
        label: 'Fill colour',
        icon: TOOL_CATALOG['fill-colour'].icon,
        toolId: 'fill-colour',
        onActivate: () => activateTool('fill-colour'),
      },
      {
        label: TOOL_CATALOG['fill-pattern'].label,
        icon: TOOL_CATALOG['fill-pattern'].icon,
        toolId: 'fill-pattern',
        onActivate: () => activateTool('fill-pattern'),
      },
      {
        label: TOOL_CATALOG['fill-gradient'].label,
        icon: TOOL_CATALOG['fill-gradient'].icon,
        toolId: 'fill-gradient',
        onActivate: () => activateTool('fill-gradient'),
      },
    ],
    registerOpen,
    keyboard,
    signal,
  );
  /** Reflects the active fill tool in the toolbar. */
  function updateFillButton(): void {
    fillTools
      .querySelector<HTMLButtonElement>('.placeholder-button')
      ?.setAttribute(
        'aria-pressed',
        String(isPaintTool(tools.getActive())),
      );
  }
  updateFillButton();
  signal.addEventListener('abort', tools.subscribe(updateFillButton), {
    once: true,
  });
  const textButton = createPlaceholderButton('Text', textIcon);
  textButton.addEventListener('click', () => activateTool('text'), { signal });
  const updateTextButton = () =>
    textButton.setAttribute(
      'aria-pressed',
      String(tools.getActive() === 'text'),
    );
  const unsubscribeText = tools.subscribe(updateTextButton);
  signal.addEventListener('abort', unsubscribeText, { once: true });
  updateTextButton();
  container.append(
    select,
    shapes,
    lines,
    arcs,
    dimensions,
    textButton,
    imageTools,
    fillTools,
    deleteTools,
    createMenuControl(
      'Generators',
      generatorsIcon,
      'generators-menu',
      Object.values(GENERATOR_TOOLS).map((tool) => ({
        category: tool.category,
        label: tool.label,
        icon: tool.icon,
        description: tool.hint,
        onActivate: () => activateTool(tool.id),
      })),
      registerOpen,
      keyboard,
      signal,
    ),
  );
  /** Reflects the active mode in tool-menu entries, including Search and shortcuts. */
  function updateToolEntries(): void {
    for (const item of container.querySelectorAll<HTMLButtonElement>(
      '.menu-entry[data-tool-id]',
    )) {
      item.setAttribute(
        'aria-pressed',
        String(item.dataset.toolId === tools.getActive()),
      );
    }
  }
  updateToolEntries();
  const unsubscribeToolEntries = tools.subscribe(updateToolEntries);
  signal.addEventListener('abort', unsubscribeToolEntries, { once: true });
  rightControls.append(
    createMenuControl(
      'Layers',
      layersIcon,
      'layers-menu',
      [],
      registerOpen,
      keyboard,
      signal,
      'left',
      createLayersContents(
        design,
        tools,
        selection,
        workspace,
        keyboard,
        deleteConfirmation,
        layerPropertiesDialog,
        signal,
      ),
      (close) => movablePanelClosers.push(close),
    ),
    createMenuControl(
      'Properties',
      propertiesIcon,
      'properties-menu',
      [],
      registerOpen,
      keyboard,
      signal,
      'left',
      createPropertiesContents(design, selection, tools, signal),
      (close) => movablePanelClosers.push(close),
    ),
  );
  const topRightControls = document.createElement('div');
  topRightControls.className = 'top-right-controls';
  const settings = createPlaceholderButton('Settings', settingsIcon);
  const help = createPlaceholderButton('Help', helpIcon);
  topRightControls.append(
    createSearchControl(registerOpen, keyboard, signal, catalog, (id) => {
      activateTool(id);
      if (
        !isGenerator(id) &&
        id !== 'raster-to-vector' &&
        id !== 'insert-image' &&
        id !== 'fill-colour' &&
        id !== 'click-contour' &&
        id !== 'fill-pattern' &&
        id !== 'fill-gradient'
      )
        workspace.element.focus({ preventScroll: true });
    }),
    settings,
    help,
  );
  const settingsDialog = createSettingsDialog(
    settings,
    () => {
      closeActiveMenu?.();
    },
    keyboard,
    gridSettings,
    workspace.guides,
    workspace.navigation.fitWorkArea,
    themeSettings,
    interfaceSettings,
    deleteConfirmation,
    recovery,
    signal,
  );
  controls.append(
    topControls,
    container,
    rightControls,
    topRightControls,
    createCanvasStatus(tools, workspace.navigation, signal),
    createSelectionBar(
      design,
      selection,
      tools,
      workspace,
      keyboard,
      deleteConfirmation,
      signal,
    ),
    settingsDialog,
    createHelpDialog(help, () => closeActiveMenu?.(), keyboard, signal),
    exportDialog.element,
    saveAsDialog.element,
    layerPropertiesDialog.element,
    visualiserDialog,
    traceDialog.element,
    fillColourPanel.element,
    clickContour.element,
    fillPatternPanel.element,
    fillGradientPanel.element,
  );
  return {
    controls,
    /** Closes a menu or Search before another document becomes active. */
    /** Closes document-owned panels before their editor is hidden. */
    closeAll: () => {
      generatorRequest++;
      closeGenerator?.();
      closeActiveMenu?.();
      if (settingsDialog.open) settingsDialog.close();
      traceDialog.close();
      fillColourPanel.close();
      clickContour.close();
      fillPatternPanel.close();
      fillGradientPanel.close();
      movablePanelClosers.forEach((close) => close.forceClose());
    },
  };
}

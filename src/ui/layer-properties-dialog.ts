// Edits one layer's name, operation label and display colour in a modal dialog.
import {
  DEFAULT_LAYER_COLOR,
  layerType,
  type DesignDocument,
  type LayerType,
} from '../document/document';
import type { KeyboardControls } from '../app/keyboard-controls';
import type { Workspace } from '../rendering/workspace';
import { createEditorDropdown } from './editor-dropdown';

/** Preset screen colours; the document stores exact six-digit hex values. */
const LAYER_COLORS = [
  ['Charcoal', '#303030'],
  ['Red', '#ef4444'],
  ['Orange', '#f97316'],
  ['Yellow', '#eab308'],
  ['Green', '#22c55e'],
  ['Blue', '#3b82f6'],
  ['Purple', '#a855f7'],
  ['Pink', '#ec4899'],
] as const;

/** A document-owned dialog opened from an individual layer action. */
export interface LayerPropertiesDialog {
  readonly element: HTMLDialogElement;
  open(id: string, trigger: HTMLButtonElement): void;
}

/** Creates an accessible dialog that commits all layer properties as one edit. */
export function createLayerPropertiesDialog(
  design: DesignDocument,
  keyboard: KeyboardControls,
  workspace: Workspace,
  signal: AbortSignal,
): LayerPropertiesDialog {
  const dialog = document.createElement('dialog');
  dialog.className = 'file-dialog layer-properties-dialog';
  dialog.id = 'layer-properties-dialog';
  dialog.setAttribute('aria-labelledby', 'layer-properties-title');
  const title = document.createElement('h2');
  title.id = 'layer-properties-title';
  title.textContent = 'Layer properties';
  const form = document.createElement('form');
  const name = document.createElement('input');
  name.id = 'layer-properties-name';
  name.type = 'text';
  name.required = true;
  name.autocomplete = 'off';
  const color = document.createElement('input');
  color.id = 'layer-properties-color';
  color.type = 'color';
  color.className = 'layer-color-input';
  color.tabIndex = -1;
  color.setAttribute('aria-hidden', 'true');
  const colorField = document.createElement('div');
  colorField.className = 'export-field';
  const colorLabel = document.createElement('span');
  colorLabel.className = 'layer-colour-label';
  colorLabel.id = 'layer-colour-label';
  colorLabel.textContent = 'Colour';
  const swatches = document.createElement('div');
  swatches.className = 'layer-colour-swatches';
  swatches.setAttribute('role', 'group');
  swatches.setAttribute('aria-labelledby', colorLabel.id);
  const customContainer = document.createElement('div');
  customContainer.className = 'layer-colour-custom';
  const custom = document.createElement('button');
  custom.type = 'button';
  custom.className = 'layer-colour-swatch layer-colour-custom-button';
  customContainer.append(custom, color);
  swatches.append(customContainer);
  const presets = LAYER_COLORS.map(([label, value]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'layer-colour-swatch';
    button.style.backgroundColor = value;
    button.setAttribute('aria-label', `${label} ${value}`);
    button.title = `${label} ${value}`;
    button.addEventListener(
      'click',
      () => {
        color.value = value;
        updateSwatches(false);
      },
      { signal },
    );
    swatches.append(button);
    return { button, value };
  });
  colorField.append(colorLabel, swatches);
  /** Reflects the draft colour without changing the document. */
  function updateSwatches(customSelected: boolean): void {
    const customLabel = `Custom colour ${color.value}`;
    custom.setAttribute('aria-label', customLabel);
    custom.title = customLabel;
    custom.setAttribute('aria-pressed', String(customSelected));
    if (customSelected) custom.style.background = color.value;
    else custom.style.removeProperty('background');
    presets.forEach(({ button, value }) =>
      button.setAttribute(
        'aria-pressed',
        String(!customSelected && color.value === value),
      ),
    );
  }
  custom.addEventListener(
    'click',
    () => {
      // Native colour pickers are opened only by a direct user gesture.
      try {
        if (typeof color.showPicker === 'function') color.showPicker();
        else color.click();
      } catch {
        // Fall back to the native input activation on browsers without showPicker support.
        color.click();
      }
    },
    { signal },
  );
  color.addEventListener('input', () => updateSwatches(true), { signal });
  /** Wraps a native control with its visible, accessible label. */
  function field(labelText: string, input: HTMLElement): HTMLElement {
    const wrapper = document.createElement('div');
    wrapper.className = 'export-field';
    const label = document.createElement('label');
    label.textContent = labelText;
    label.htmlFor = input.id;
    wrapper.append(label, input);
    return wrapper;
  }
  const typeDropdown = createEditorDropdown<LayerType>({
    id: 'layer-properties-type',
    label: 'Layer type',
    values: [
      { value: 'artwork', label: 'Artwork' },
      { value: 'cut', label: 'Cut' },
      { value: 'engrave', label: 'Engrave' },
      { value: 'score', label: 'Score' },
    ],
    dialog,
    keyboard,
    signal,
    onTabOut: (backward) => (backward ? name : custom).focus(),
  });
  const type = typeDropdown.button;
  const typeField = document.createElement('div');
  typeField.className = 'export-field';
  const typeLabel = document.createElement('label');
  typeLabel.textContent = 'Layer type';
  typeLabel.htmlFor = type.id;
  typeField.append(typeLabel, typeDropdown.element);
  const actions = document.createElement('div');
  actions.className = 'export-actions';
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.textContent = 'Cancel';
  const confirm = document.createElement('button');
  confirm.type = 'submit';
  confirm.className = 'export-submit';
  confirm.textContent = 'Confirm';
  actions.append(cancel, confirm);
  form.append(field('Layer name', name), typeField, colorField, actions);
  dialog.append(title, form);
  let request: { id: string; trigger: HTMLButtonElement } | undefined;
  let unregisterEscape: (() => void) | undefined;

  /** Dismisses the modal without committing pending field values. */
  function close(restoreFocus = true): void {
    const current = request;
    request = undefined;
    typeDropdown.close();
    unregisterEscape?.();
    unregisterEscape = undefined;
    if (dialog.open) dialog.close();
    if (restoreFocus && !signal.aborted && current?.trigger.isConnected)
      current.trigger.focus({ preventScroll: true });
  }
  cancel.addEventListener('click', () => close(), { signal });
  dialog.addEventListener(
    'cancel',
    (event) => {
      event.preventDefault();
      close();
    },
    { signal },
  );
  dialog.addEventListener(
    'click',
    (event) => {
      if (event.target !== dialog) return;
      const bounds = dialog.getBoundingClientRect();
      if (
        event.clientX < bounds.left ||
        event.clientX > bounds.right ||
        event.clientY < bounds.top ||
        event.clientY > bounds.bottom
      )
        close();
    },
    { signal },
  );
  dialog.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Tab') return;
      const controls = [
        name,
        type,
        custom,
        ...presets.map(({ button }) => button),
        cancel,
        confirm,
      ];
      if (event.shiftKey && document.activeElement === controls[0]) {
        event.preventDefault();
        controls.at(-1)!.focus();
      } else if (
        !event.shiftKey &&
        document.activeElement === controls.at(-1)
      ) {
        event.preventDefault();
        controls[0].focus();
      }
    },
    { signal },
  );
  name.addEventListener('input', () => name.setCustomValidity(''), { signal });
  form.addEventListener(
    'submit',
    (event) => {
      event.preventDefault();
      if (!name.value.trim()) {
        name.setCustomValidity('Enter a layer name.');
        name.reportValidity();
        return;
      }
      if (request) {
        workspace.cancelGesture();
        design.updateLayerProperties(request.id, {
          name: name.value,
          type: typeDropdown.getValue(),
          color: color.value,
        });
      }
      close();
    },
    { signal },
  );
  signal.addEventListener('abort', () => close(false), { once: true });
  return {
    element: dialog,
    /** Opens a fresh draft for the requested layer and retains its focus target. */
    open(id, trigger) {
      const layer = design.layers.find((item) => item.id === id);
      if (!layer || dialog.open) return;
      workspace.cancelGesture();
      request = { id, trigger };
      name.setCustomValidity('');
      name.value = layer.name;
      typeDropdown.setValue(layerType(layer));
      color.value = layer.color ?? DEFAULT_LAYER_COLOR;
      updateSwatches(!presets.some(({ value }) => value === color.value));
      dialog.showModal();
      unregisterEscape = keyboard.pushEscapeOverlay({
        dismiss: () => close(),
        ownsEditableEscape: (target) =>
          target instanceof Node && dialog.contains(target),
      });
      name.focus({ preventScroll: true });
      name.select();
    },
  };
}

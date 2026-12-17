// Shared native generator dialog, editor fields, modal lifetime.
import type { KeyboardControls } from '../app/keyboard-controls';
import type { DesignDocument } from '../document/document';
import type { GeneratedArtwork } from '../document/generated-artwork';
import type { DocumentPoint } from '../document/document';
import { createEditorDropdown } from './editor-dropdown';
import { createIcon } from './icons/icon';
import closeIcon from '@phosphor-icons/core/regular/x.svg?raw';

/** The active editor owns insertion, focus and document lifetime. */
export interface GeneratorHost {
  design: DesignDocument;
  keyboard: KeyboardControls;
  centre(): DocumentPoint;
  insert(artwork: GeneratedArtwork): void;
  focus(): void;
}

/** Creates a labelled control and returns its caption for accessible association. */
export function generatorField(
  parent: HTMLElement,
  label: string,
  control: HTMLElement,
) {
  const field = document.createElement('div');
  field.className = 'export-field';
  const caption = document.createElement('label');
  control.id ||= crypto.randomUUID();
  caption.htmlFor = control.id;
  caption.textContent = label;
  field.append(caption, control);
  parent.append(field);
  return field;
}

/** Builds an ordinary editor dropdown with correct Tab traversal inside the modal. */
export function generatorDropdown(
  parent: HTMLElement,
  dialog: HTMLDialogElement,
  keyboard: KeyboardControls,
  signal: AbortSignal,
  label: string,
  values: { value: string; label: string }[],
  value: string,
  change: (value: string) => void,
) {
  const dropdown = createEditorDropdown({
    id: crypto.randomUUID(),
    label,
    values,
    dialog,
    keyboard,
    signal,
    onChange: change,
    onTabOut(backward) {
      const controls = [
        ...dialog.querySelectorAll<HTMLElement>(
          'button:not(:disabled),input:not(:disabled)',
        ),
      ].filter((el) => el.tabIndex >= 0 && el.getClientRects().length);
      const index = controls.indexOf(dropdown.button);
      controls[
        (index + (backward ? -1 : 1) + controls.length) % controls.length
      ]?.focus();
    },
  });
  const field = generatorField(parent, label, dropdown.element);
  field.querySelector('label')!.htmlFor = dropdown.button.id;
  dropdown.setValue(value);
  signal.addEventListener('abort', dropdown.close, { once: true });
  return dropdown;
}

/** Generates a labelled number input with shared styles and physical units in its caption. */
export function generatorNumber(
  parent: HTMLElement,
  label: string,
  value: number,
  min: number,
  max: number,
  step: number,
  unit: string,
) {
  const input = document.createElement('input');
  Object.assign(input, {
    type: 'number',
    value: String(value),
    min: String(min),
    max: String(max),
    step: String(step),
    required: true,
  });
  generatorField(parent, unit ? `${label} (${unit})` : label, input);
  return input;
}

/** Opens a themed modal with a preview, settings, and one explicit insertion action. */
export function generatorSurface(
  title: string,
  host: GeneratorHost,
  owner: AbortSignal,
) {
  const lifecycle = new AbortController(),
    signal = lifecycle.signal;
  const dialog = document.createElement('dialog');
  dialog.className = 'file-dialog generator-dialog';
  dialog.setAttribute('aria-label', title);
  dialog.innerHTML =
    '<header class="export-header"><h2></h2><button type="button" class="large-dialog-close" aria-label="Close generator"></button></header><div class="generator-body"><section class="generator-preview" aria-label="Preview"></section><section class="generator-controls" aria-label="Generator settings"></section></div><footer class="generator-footer"><p role="status"></p><div class="export-actions"><button type="button">Cancel</button><button type="button" class="export-submit" disabled>Insert paths</button></div></footer>';
  dialog.querySelector('h2')!.textContent = title;
  const dismiss = dialog.querySelector<HTMLButtonElement>(
    '.large-dialog-close',
  )!;
  dismiss.append(createIcon(closeIcon, { size: 16 }));
  const status = dialog.querySelector<HTMLElement>('[role=status]')!;
  const insert = dialog.querySelector<HTMLButtonElement>('.export-submit')!;
  const preview = dialog.querySelector<HTMLElement>('.generator-preview')!,
    controls = dialog.querySelector<HTMLElement>('.generator-controls')!;
  const release = host.keyboard.pushEscapeOverlay({
    dismiss: close,
    ownsEditableEscape: (target) =>
      target instanceof Node && dialog.contains(target),
  });
  /** Disposes dropdowns, pending renders before returning focus. */
  function close() {
    if (signal.aborted) return;
    lifecycle.abort();
    release();
    dialog.close();
    dialog.remove();
    owner.removeEventListener('abort', close);
    host.focus();
  }
  dismiss.onclick = close;
  dialog.querySelector<HTMLButtonElement>('.export-actions button')!.onclick =
    close;
  dialog.oncancel = (e) => {
    e.preventDefault();
    close();
  };
  dialog.onclick = (e) => {
    if (e.target === dialog) {
      const b = dialog.getBoundingClientRect();
      if (
        e.clientX < b.left ||
        e.clientX > b.right ||
        e.clientY < b.top ||
        e.clientY > b.bottom
      )
        close();
    }
  };
  owner.addEventListener('abort', close, { once: true });
  document.body.append(dialog);
  dialog.showModal();
  /** Reports meaningful validation errors using the same colour as export dialogs. */
  function feedback(message: string, error = false) {
    status.textContent = message;
    status.classList.toggle('export-error', error);
  }
  return { dialog, signal, close, preview, controls, insert, feedback };
}

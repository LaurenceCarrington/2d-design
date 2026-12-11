// Collects the radius or setback for a corner edit in millimetres.
import type { KeyboardControls } from '../app/keyboard-controls';
import type { NodeEditControls } from '../tools/node-edit-tool';

/** Creates a small dialog for a fillet or chamfer. */
export function createNodeCornerDialog(
  action: 'fillet' | 'chamfer',
  keyboard: KeyboardControls,
  nodeEditing: NodeEditControls,
  signal: AbortSignal,
): { element: HTMLDialogElement; open(trigger: HTMLButtonElement): void } {
  const dialog = document.createElement('dialog');
  dialog.className = 'file-dialog node-chamfer-dialog';
  const title = document.createElement('h2');
  title.id = `chamfer-title-${crypto.randomUUID()}`;
  title.textContent = action === 'fillet' ? 'Fillet' : 'Chamfer';
  dialog.setAttribute('aria-labelledby', title.id);
  const form = document.createElement('form');
  const field = document.createElement('div');
  field.className = 'export-field';
  const label = document.createElement('label');
  label.textContent = action === 'fillet' ? 'Radius (mm)' : 'Distance (mm)';
  const input = document.createElement('input');
  input.id = `chamfer-distance-${crypto.randomUUID()}`;
  input.type = 'number';
  input.min = '0.000001';
  input.step = 'any';
  input.required = true;
  input.value = '1';
  label.htmlFor = input.id;
  field.append(label, input);
  const error = document.createElement('p');
  error.className = 'export-error';
  error.setAttribute('role', 'alert');
  error.hidden = true;
  const actions = document.createElement('div');
  actions.className = 'export-actions';
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.textContent = 'Cancel';
  const apply = document.createElement('button');
  apply.type = 'submit';
  apply.className = 'export-submit';
  apply.textContent = 'Apply';
  actions.append(cancel, apply);
  form.append(field, error, actions);
  dialog.append(title, form);
  let trigger: HTMLButtonElement | undefined;
  let unregister: (() => void) | undefined;
  /** Dismisses the dialog and restores a usable focus target. */
  function close(): void {
    unregister?.();
    unregister = undefined;
    if (dialog.open) dialog.close();
    if (!signal.aborted && trigger?.isConnected) {
      const target = trigger.disabled
        ? trigger.closest<HTMLElement>('.selection-bar')
        : trigger;
      target?.focus({ preventScroll: true });
    }
    trigger = undefined;
  }
  cancel.addEventListener('click', close, { signal });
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
      if (event.shiftKey && document.activeElement === input) {
        event.preventDefault();
        apply.focus();
      } else if (!event.shiftKey && document.activeElement === apply) {
        event.preventDefault();
        input.focus();
      }
    },
    { signal },
  );
  input.addEventListener(
    'input',
    () => {
      error.hidden = true;
    },
    { signal },
  );
  form.addEventListener(
    'submit',
    (event) => {
      event.preventDefault();
      if (!input.validity.valid || !Number.isFinite(input.valueAsNumber))
        return;
      const message = nodeEditing.applyCorners(action, input.valueAsNumber);
      if (message) {
        error.textContent = message;
        error.hidden = false;
        return;
      }
      close();
    },
    { signal },
  );
  signal.addEventListener(
    'abort',
    () => {
      unregister?.();
      if (dialog.open) dialog.close();
      dialog.remove();
    },
    { once: true },
  );
  return {
    element: dialog,
    /** Opens with a 1 mm starting value, which the user can adjust before applying. */
    open(button) {
      if (dialog.open) return;
      trigger = button;
      error.hidden = true;
      dialog.showModal();
      unregister = keyboard.pushEscapeOverlay({ dismiss: close });
      input.focus({ preventScroll: true });
      input.select();
    },
  };
}

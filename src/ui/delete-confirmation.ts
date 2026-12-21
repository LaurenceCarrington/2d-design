// Provides a shared, accessible confirmation dialog for destructive buttons.
import type { KeyboardControls } from '../app/keyboard-controls';

/** Opens the same confirmation UI for any destructive button. */
export interface DeleteConfirmation {
  readonly element: HTMLDialogElement;
  open(
    trigger: HTMLButtonElement,
    keyboard: KeyboardControls,
    description: string,
    confirm: () => void,
    actionLabel?: string,
  ): void;
}

/** Creates a compact modal confirmation and disposes it with the editor. */
export function createDeleteConfirmation(
  signal: AbortSignal,
): DeleteConfirmation {
  const dialog = document.createElement('dialog');
  dialog.className = 'delete-confirmation';
  dialog.id = 'delete-confirmation';
  dialog.setAttribute('role', 'alertdialog');
  dialog.setAttribute('aria-labelledby', 'delete-confirmation-title');
  dialog.setAttribute('aria-describedby', 'delete-confirmation-description');
  const title = document.createElement('h2');
  title.id = 'delete-confirmation-title';
  title.textContent = 'Are you sure?';
  const detail = document.createElement('p');
  detail.id = 'delete-confirmation-description';
  const actions = document.createElement('div');
  actions.className = 'delete-confirmation-actions';
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.textContent = 'Cancel';
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'delete-confirmation-destructive';
  remove.textContent = 'Delete';
  actions.append(cancel, remove);
  dialog.append(title, detail, actions);
  let request: { trigger: HTMLButtonElement; confirm: () => void } | undefined;
  let unregisterEscape: (() => void) | undefined;

  /** Dismisses the dialog before deleting or restoring focus to the trigger. */
  function finish(confirmed: boolean, restoreFocus = true): void {
    const current = request;
    if (!current) return;
    request = undefined;
    unregisterEscape?.();
    unregisterEscape = undefined;
    if (dialog.open) dialog.close();
    if (confirmed) current.confirm();
    else if (
      restoreFocus &&
      current.trigger.isConnected &&
      !current.trigger.disabled
    )
      current.trigger.focus({ preventScroll: true });
  }
  cancel.addEventListener('click', () => finish(false), { signal });
  remove.addEventListener('click', () => finish(true), { signal });
  dialog.addEventListener(
    'cancel',
    (event) => {
      event.preventDefault();
      finish(false);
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
        finish(false);
    },
    { signal },
  );
  // Keep keyboard focus inside the two-action confirmation while it is modal.
  dialog.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Tab') return;
      if (event.shiftKey && document.activeElement === cancel) {
        event.preventDefault();
        remove.focus();
      } else if (!event.shiftKey && document.activeElement === remove) {
        event.preventDefault();
        cancel.focus();
      }
    },
    { signal },
  );
  signal.addEventListener(
    'abort',
    () => {
      finish(false, false);
      dialog.remove();
    },
    { once: true },
  );
  return {
    element: dialog,
    /** Opens a confirmation while retaining the originating menu and keyboard context. */
    open(trigger, keyboard, description, confirm, actionLabel = 'Delete') {
      remove.textContent = actionLabel;
      if (request) finish(false, false);
      request = { trigger, confirm };
      detail.textContent = description;
      dialog.showModal();
      unregisterEscape = keyboard.pushEscapeOverlay({
        dismiss: () => finish(false),
      });
      cancel.focus({ preventScroll: true });
    },
  };
}

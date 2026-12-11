// Collects pattern-specific array dimensions for the current selection.
import type { KeyboardControls } from '../app/keyboard-controls';
import { createEditorDropdown } from './editor-dropdown';
import type { ArrayOptions } from '../document/document';

/** Opens a native modal and submits the grid as one document operation. */
export function createArrayDialog(
  keyboard: KeyboardControls,
  apply: (options: ArrayOptions) => string | undefined,
  signal: AbortSignal,
) {
  const element = document.createElement('dialog');
  element.className = 'file-dialog array-dialog';
  element.setAttribute('aria-label', 'Array');
  element.innerHTML = `<h2>Array</h2><form><div class="export-field array-pattern"><label>Pattern</label></div><p class="array-description"></p>
    <div class="array-fields"></div>
    <p class="export-error" role="alert" hidden></p>
    <div class="export-actions"><button type="button">Cancel</button><button class="export-submit" type="submit">Create array</button></div></form>`;
  const fields = element.querySelector<HTMLElement>('.array-fields')!;
  /** Creates a labelled numeric field using the shared dialog controls. */
  function field(label: string, initial: number, count = false) {
    const wrapper = document.createElement('div');
    wrapper.className = 'export-field';
    const caption = document.createElement('label'),
      input = document.createElement('input');
    input.id = crypto.randomUUID();
    caption.htmlFor = input.id;
    caption.textContent = label;
    input.type = 'number';
    input.min = count ? '1' : '0';
    input.step = count ? '1' : 'any';
    input.required = true;
    input.defaultValue = String(initial);
    wrapper.append(caption, input);
    fields.append(wrapper);
    return input;
  }
  const columns = field('Columns', 2, true),
    rows = field('Rows', 1, true);
  const horizontal = field('Horizontal gap (mm)', 2),
    vertical = field('Vertical gap (mm)', 2);
  const error = element.querySelector<HTMLElement>('[role="alert"]')!;
  const positions = field('Positions', 6, true),
    radius = field('Radius (mm)', 20);
  const patternField = element.querySelector<HTMLElement>('.array-pattern')!;
  const gridFields = [columns, rows, horizontal, vertical];
  const pattern = createEditorDropdown<
    'rectangular' | 'staggered' | 'circular'
  >({
    id: crypto.randomUUID(),
    label: 'Pattern',
    values: [
      { value: 'rectangular', label: 'Rectangular' },
      { value: 'staggered', label: 'Staggered rows' },
      { value: 'circular', label: 'Circular' },
    ],
    dialog: element,
    keyboard,
    signal,
    onChange(value) {
      if (value === 'staggered' && rows.value === '1') rows.value = '2';
      updateFields();
    },
    onTabOut(backward) {
      (backward
        ? pattern.button
        : pattern.getValue() === 'circular'
          ? positions
          : columns
      ).focus();
    },
  });
  patternField.querySelector('label')!.htmlFor = pattern.button.id;
  patternField.append(pattern.element);
  /** Hidden inputs are disabled so only the visible pattern participates in validation. */
  function updateFields() {
    const value = pattern.getValue();
    for (const input of [...gridFields, positions, radius]) {
      input.disabled = gridFields.includes(input) === (value === 'circular');
      input.parentElement!.hidden = input.disabled;
    }
    element.querySelector('.array-description')!.textContent = {
      rectangular:
        'Rows and columns include the original selection. Gaps are measured edge to edge.',
      staggered:
        'Every other row shifts right by half a column step. Counts include the original selection.',
      circular:
        'The original is the top position. Copies continue clockwise and keep their orientation.',
    }[value];
    error.hidden = true;
  }
  let unregister: (() => void) | undefined;
  /** Releases keyboard ownership and lets the native dialog restore focus. */
  function close() {
    pattern.close();
    unregister?.();
    unregister = undefined;
    if (element.open) element.close();
  }
  element
    .querySelector('.export-actions button')!
    .addEventListener('click', close, { signal });
  element.addEventListener(
    'cancel',
    (event) => {
      event.preventDefault();
      close();
    },
    { signal },
  );
  element.addEventListener(
    'click',
    (event) => {
      if (event.target !== element) return;
      const box = element.getBoundingClientRect();
      if (
        event.clientX < box.left ||
        event.clientX > box.right ||
        event.clientY < box.top ||
        event.clientY > box.bottom
      )
        close();
    },
    { signal },
  );
  element.addEventListener(
    'input',
    () => {
      error.hidden = true;
    },
    { signal },
  );
  element.querySelector('form')!.addEventListener(
    'submit',
    (event) => {
      event.preventDefault();
      const value = pattern.getValue();
      const message = apply(
        value === 'circular'
          ? {
              pattern: value,
              positions: positions.valueAsNumber,
              radius: radius.valueAsNumber,
            }
          : {
              pattern: value,
              columns: columns.valueAsNumber,
              rows: rows.valueAsNumber,
              horizontalGap: horizontal.valueAsNumber,
              verticalGap: vertical.valueAsNumber,
            },
      );
      if (message) {
        error.textContent = message;
        error.hidden = false;
      } else close();
    },
    { signal },
  );
  signal.addEventListener('abort', close, { once: true });
  return {
    element,
    /** Starts each array with one additional column. */
    open() {
      if (element.open) return;
      element.querySelector('form')!.reset();
      pattern.setValue('rectangular');
      updateFields();
      element.showModal();
      unregister = keyboard.pushEscapeOverlay({
        dismiss: close,
        ownsEditableEscape: (target) =>
          target instanceof Node && element.contains(target),
      });
      pattern.button.focus();
    },
  };
}

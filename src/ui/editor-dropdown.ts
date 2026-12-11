// Provides a compact, keyboard-accessible dropdown for modal editor fields.
import caretDownIcon from '@phosphor-icons/core/regular/caret-down.svg?raw';
import type { KeyboardControls } from '../app/keyboard-controls';
import { createIcon } from './icons/icon';
import { attachFloatingMenu } from './floating-menu';

/** A selectable value and its visible label. */
export interface DropdownOption<T extends string> {
  readonly value: T;
  readonly label: string;
}

/** A dropdown exposes its form control and selected value without a native select. */
export interface EditorDropdown<T extends string> {
  readonly element: HTMLElement;
  readonly button: HTMLButtonElement;
  getValue(): T;
  setValue(value: T, unavailableLabel?: string): void;
  close(): void;
}

/** Creates a top-layer list that shares the editor's menu and keyboard behaviour. */
export function createEditorDropdown<T extends string>(options: {
  id: string;
  label: string;
  values: readonly DropdownOption<T>[];
  dialog: HTMLElement;
  keyboard: KeyboardControls;
  signal: AbortSignal;
  onChange?: (value: T) => void;
  onTabOut: (backward: boolean) => void;
}): EditorDropdown<T> {
  const { id, label, values, dialog, keyboard, signal } = options;
  if (!values.length) throw new Error('A dropdown needs at least one option.');
  const element = document.createElement('div');
  element.className = 'editor-dropdown';
  const button = document.createElement('button');
  button.type = 'button';
  button.id = id;
  button.className = 'editor-dropdown-button';
  button.setAttribute('aria-haspopup', 'listbox');
  const text = document.createElement('span');
  button.append(text, createIcon(caretDownIcon, { size: 16 }));
  const menu = document.createElement('div');
  menu.id = `${id}-options`;
  menu.className = 'floating-menu editor-dropdown-menu';
  menu.setAttribute('role', 'listbox');
  menu.setAttribute('aria-label', `${label} options`);
  element.append(button, menu);
  let selected = values[0].value;

  /** Matches the popup width to its field when the layout changes. */
  function matchWidth(): void {
    const width = button.getBoundingClientRect().width;
    if (width) menu.style.width = `${width}px`;
  }
  button.addEventListener('click', matchWidth, { capture: true, signal });
  const close = attachFloatingMenu(
    button,
    menu,
    'below-auto',
    () => {},
    keyboard,
    signal,
  );
  const entries = values.map(({ value, label: optionLabel }) => {
    const option = document.createElement('button');
    option.type = 'button';
    option.tabIndex = -1;
    option.className = 'menu-entry';
    option.setAttribute('role', 'option');
    option.textContent = optionLabel;
    option.addEventListener(
      'click',
      () => {
        setValue(value);
        options.onChange?.(value);
        close();
        button.focus({ preventScroll: true });
      },
      { signal },
    );
    menu.append(option);
    return { value, label: optionLabel, option };
  });

  /** Displays a saved unavailable value without making it a selectable option. */
  function setValue(value: T, unavailableLabel?: string): void {
    const selectedEntry = entries.find((entry) => entry.value === value);
    const displayLabel = selectedEntry?.label ?? unavailableLabel;
    if (!displayLabel) throw new RangeError('Unknown dropdown value.');
    selected = value;
    text.textContent = displayLabel;
    button.setAttribute('aria-label', `${label}: ${displayLabel}`);
    for (const entry of entries)
      entry.option.setAttribute('aria-selected', String(entry.value === value));
  }
  setValue(selected);
  button.addEventListener(
    'click',
    () => {
      if (button.getAttribute('aria-expanded') === 'true')
        (
          entries.find((entry) => entry.value === selected) ?? entries[0]
        ).option.focus();
    },
    { signal },
  );
  button.addEventListener(
    'keydown',
    (event) => {
      if (
        (event.key === 'ArrowDown' || event.key === 'ArrowUp') &&
        button.getAttribute('aria-expanded') !== 'true'
      ) {
        event.preventDefault();
        button.click();
      }
    },
    { signal },
  );
  menu.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Tab') {
        event.preventDefault();
        event.stopPropagation();
        close();
        options.onTabOut(event.shiftKey);
        return;
      }
      const index = entries.findIndex(
        ({ option }) => option === document.activeElement,
      );
      const next =
        event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? entries.length - 1
            : event.key === 'ArrowDown'
              ? (index + 1) % entries.length
              : event.key === 'ArrowUp'
                ? (index - 1 + entries.length) % entries.length
                : -1;
      if (next >= 0) {
        event.preventDefault();
        entries[next].option.focus();
      }
    },
    { signal },
  );
  dialog.addEventListener(
    'pointerdown',
    (event) => {
      if (
        event.target instanceof Node &&
        !button.contains(event.target) &&
        !menu.contains(event.target)
      )
        close();
    },
    { signal },
  );
  const observer = new ResizeObserver(matchWidth);
  observer.observe(button);
  signal.addEventListener('abort', () => observer.disconnect(), { once: true });
  /** Returns the selected value for the enclosing form. */
  function getValue(): T {
    return selected;
  }
  return { element, button, getValue, setValue, close };
}

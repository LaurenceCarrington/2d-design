// Opens the shared in-house colour wheel from a filled swatch button.
import closeIcon from '@phosphor-icons/core/regular/x.svg?raw';
import { createIcon } from './icons/icon';
import type { KeyboardControls } from '../app/keyboard-controls';
import { createColourPicker } from './colour-picker';
import { attachFloatingMenu } from './floating-menu';

/** The colour picker edits RGB and normalized opacity, independent of the surrounding tool. */
interface Choice {
  color: string;
  opacity: number;
}

/** Keeps the entire swatch button filled, with an accessible description of its value. */
export function paintColourSwatch(
  swatch: HTMLButtonElement,
  color: string,
): void {
  swatch.style.backgroundColor = color;
  swatch.setAttribute(
    'aria-description',
    `Current colour ${color.toUpperCase()}`,
  );
  swatch.title = `Choose colour (${color.toUpperCase()})`;
}

/** Attaches a dismissible colour picker to a swatch in a movable settings panel. */
export function createColourSwatchPicker(options: {
  parent: HTMLElement;
  swatch: HTMLButtonElement;
  label: string;
  getChoice: () => Choice;
  onChange: (choice: Choice) => void;
  keyboard: KeyboardControls;
  signal: AbortSignal;
  registerOpen: (close: () => void) => void;
}) {
  const {
    parent,
    swatch,
    label,
    getChoice,
    onChange,
    keyboard,
    signal,
    registerOpen,
  } = options;
  const menu = document.createElement('section');
  menu.id = `colour-picker-${crypto.randomUUID()}`;
  menu.className = 'floating-menu fill-colour-picker';
  menu.setAttribute('role', 'dialog');
  menu.setAttribute('aria-label', label);
  const header = document.createElement('div');
  header.className = 'fill-colour-header fill-colour-picker-header';
  const title = document.createElement('span');
  title.textContent = 'Colour';
  const dismiss = document.createElement('button');
  dismiss.type = 'button';
  dismiss.className = 'fill-colour-close';
  dismiss.setAttribute('aria-label', 'Close colour picker');
  dismiss.append(createIcon(closeIcon, { size: 16 }));
  header.append(title, dismiss);
  const content = document.createElement('div');
  content.className = 'fill-colour-content';
  menu.append(header, content);
  parent.append(menu);

  const picker = createColourPicker(content, getChoice(), onChange, signal);
  swatch.addEventListener(
    'click',
    () => {
      if (swatch.getAttribute('aria-expanded') !== 'true')
        picker.setColour(getChoice());
    },
    { capture: true, signal },
  );
  const close = attachFloatingMenu(
    swatch,
    menu,
    'left',
    registerOpen,
    keyboard,
    signal,
  );
  swatch.addEventListener(
    'click',
    () => {
      if (swatch.getAttribute('aria-expanded') === 'true') picker.focus();
    },
    { signal },
  );

  /** Dismisses only this picker, restoring the triggering swatch's focus. */
  function dismissPicker() {
    close();
    swatch.focus({ preventScroll: true });
  }
  dismiss.addEventListener('click', dismissPicker, { signal });
  parent.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape' || !menu.matches(':popover-open')) return;
      event.preventDefault();
      event.stopPropagation();
      dismissPicker();
    },
    { capture: true, signal },
  );
  return {
    close,
    /** Resynchronizes an open picker after another setting updates the same colour or opacity. */
    sync() {
      if (menu.matches(':popover-open')) picker.setColour(getChoice());
    },
  };
}

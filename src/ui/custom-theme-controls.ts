// Builds the saved custom-theme list and its light/dark palette editor.
import editIcon from '@phosphor-icons/core/regular/pencil-simple.svg?raw';
import plusIcon from '@phosphor-icons/core/regular/plus.svg?raw';
import {
  CUSTOM_COLOURS,
  DEFAULT_CUSTOM_DARK,
  DEFAULT_CUSTOM_LIGHT,
  type CustomColourKey,
  type CustomPalette,
  type CustomTheme,
} from '../app/custom-themes';
import type { KeyboardControls } from '../app/keyboard-controls';
import type { ThemeSettingsState } from '../app/theme-settings';
import type { DeleteConfirmation } from './delete-confirmation';
import { createIcon } from './icons/icon';
import { renderCustomThemePreview } from './theme-preview';

/** A settings section and a way to discard an unfinished draft on navigation. */
export interface CustomThemeControls {
  readonly element: HTMLElement;
  closeEditor(): void;
}
/** Creates named custom themes without mutating document data. */
export function createCustomThemeControls(
  state: ThemeSettingsState,
  keyboard: KeyboardControls,
  confirmation: DeleteConfirmation,
  signal: AbortSignal,
): CustomThemeControls {
  const section = document.createElement('section');
  section.className = 'custom-themes-section';
  section.setAttribute('aria-label', 'Custom themes');
  const intro = document.createElement('div');
  intro.className = 'grid-setting-field custom-themes-intro';
  const copy = document.createElement('div');
  copy.className = 'settings-row-copy';
  const heading = document.createElement('h3');
  heading.className = 'appearance-theme-label';
  heading.textContent = 'Custom';
  const description = document.createElement('p');
  description.textContent =
    'Create and manage your own light and dark palettes.';
  copy.append(heading, description);
  const create = document.createElement('button');
  create.type = 'button';
  create.className = 'custom-theme-create';
  create.setAttribute('aria-label', 'Create theme');
  create.title = 'Create theme';
  create.append(createIcon(plusIcon, { size: 32 }));
  const list = document.createElement('div');
  list.className = 'custom-theme-list';
  list.setAttribute('aria-label', 'Saved custom themes');
  intro.append(copy, list);
  const status = document.createElement('p');
  status.className = 'custom-theme-status';
  status.setAttribute('role', 'status');
  status.hidden = true;
  const form = document.createElement('form');
  form.className = 'custom-theme-editor';
  form.hidden = true;
  const title = document.createElement('h3');
  title.className = 'custom-theme-editor-title';
  const nameField = document.createElement('div');
  nameField.className = 'export-field';
  const nameLabel = document.createElement('label');
  nameLabel.textContent = 'Theme name';
  const name = document.createElement('input');
  name.type = 'text';
  name.maxLength = 80;
  name.required = true;
  name.autocomplete = 'off';
  nameLabel.append(name);
  nameField.append(nameLabel);
  const tabs = document.createElement('div');
  tabs.className = 'custom-theme-tabs';
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', 'Palette to edit');
  const light = document.createElement('button'),
    dark = document.createElement('button');
  light.type = dark.type = 'button';
  light.textContent = 'Light palette';
  dark.textContent = 'Dark palette';
  tabs.append(light, dark);
  const hint = document.createElement('p');
  hint.className = 'custom-theme-hint';
  hint.textContent =
    'Edit both palettes; System mode uses the one matching your device.';
  const preview = document.createElement('div');
  preview.className = 'custom-theme-preview';
  preview.setAttribute('aria-label', 'Palette preview');
  const previewText = document.createElement('span');
  previewText.textContent = 'Text';
  const previewButton = document.createElement('span');
  previewButton.textContent = 'Button';
  const previewSelected = document.createElement('span');
  previewSelected.textContent = 'Selected';
  preview.append(previewText, previewButton, previewSelected);
  const colours = document.createElement('div');
  colours.className = 'custom-theme-colours';
  const controls = CUSTOM_COLOURS.map(([key, label]) => {
    const wrapper = document.createElement('label');
    wrapper.className = 'custom-colour-field';
    const text = document.createElement('span');
    text.textContent = label;
    const inputs = document.createElement('span');
    inputs.className = 'custom-colour-inputs';
    const picker = document.createElement('input');
    picker.type = 'color';
    picker.setAttribute('aria-label', `${label} colour picker`);
    const hex = document.createElement('input');
    hex.type = 'text';
    hex.pattern = '#[0-9a-fA-F]{6}';
    hex.required = true;
    hex.maxLength = 7;
    hex.spellcheck = false;
    hex.setAttribute('aria-label', `${label} hex`);
    inputs.append(picker, hex);
    wrapper.append(text, inputs);
    colours.append(wrapper);
    return { key, picker, hex };
  });
  const actions = document.createElement('div');
  actions.className = 'export-actions';
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'custom-theme-delete';
  remove.textContent = 'Delete theme';
  remove.hidden = true;
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.textContent = 'Cancel';
  const save = document.createElement('button');
  save.type = 'submit';
  save.className = 'export-submit';
  save.textContent = 'Save theme';
  actions.append(remove, cancel, save);
  form.append(title, nameField, tabs, hint, preview, colours, actions);
  section.append(intro, status, form);
  let draft:
    | {
        id: string;
        light: Record<CustomColourKey, string>;
        dark: Record<CustomColourKey, string>;
      }
    | undefined;
  let editing: 'light' | 'dark' = 'light';
  let returnFocus: HTMLElement | undefined;
  let unregisterEscape: (() => void) | undefined;
  let listSignature = '';
  /** Displays or clears storage errors without changing saved colours. */
  function showStatus(message: string): void {
    status.textContent = message;
    status.hidden = !message;
  }
  /** Repaints the sample and controls from the selected draft palette. */
  function refreshDraft(): void {
    if (!draft) return;
    const palette = draft[editing];
    for (const { key, picker, hex } of controls) {
      picker.value = palette[key];
      hex.value = palette[key];
    }
    light.setAttribute('aria-pressed', String(editing === 'light'));
    dark.setAttribute('aria-pressed', String(editing === 'dark'));
    preview.style.backgroundColor = palette['ui-surface'];
    preview.style.color = palette['ui-text'];
    previewButton.style.backgroundColor = palette['ui-button'];
    previewButton.style.color = palette['ui-text'];
    previewSelected.style.backgroundColor = palette['ui-selected'];
    previewSelected.style.color = palette['ui-selected-text'];
  }
  /** Updates only the miniature after one colour edit without resetting text focus. */
  function updatePreview(): void {
    if (!draft) return;
    const palette = draft[editing];
    preview.style.backgroundColor = palette['ui-surface'];
    preview.style.color = palette['ui-text'];
    previewButton.style.backgroundColor = palette['ui-button'];
    previewButton.style.color = palette['ui-text'];
    previewSelected.style.backgroundColor = palette['ui-selected'];
    previewSelected.style.color = palette['ui-selected-text'];
  }
  /** Closes the draft and optionally returns focus to its originating control. */
  function closeEditor(restore = true): void {
    if (!draft) return;
    draft = undefined;
    form.hidden = true;
    unregisterEscape?.();
    unregisterEscape = undefined;
    if (restore && returnFocus?.isConnected)
      returnFocus.focus({ preventScroll: true });
    returnFocus = undefined;
  }
  /** Opens an independent copy so Cancel never changes saved palettes. */
  function openEditor(trigger: HTMLElement, existing?: CustomTheme): void {
    closeEditor(false);
    showStatus('');
    returnFocus = trigger;
    editing = 'light';
    draft = {
      id: existing?.id ?? crypto.randomUUID(),
      light: { ...(existing?.light ?? DEFAULT_CUSTOM_LIGHT) },
      dark: { ...(existing?.dark ?? DEFAULT_CUSTOM_DARK) },
    };
    title.textContent = existing ? 'Edit custom theme' : 'Create custom theme';
    remove.hidden = !existing;
    name.value = existing?.name ?? '';
    name.setCustomValidity('');
    form.hidden = false;
    refreshDraft();
    unregisterEscape = keyboard.pushEscapeOverlay({
      dismiss: () => closeEditor(),
      ownsEditableEscape: (target) =>
        target instanceof Node && form.contains(target),
    });
    name.focus({ preventScroll: true });
    name.scrollIntoView({ block: 'nearest' });
  }
  create.addEventListener('click', () => openEditor(create), { signal });
  cancel.addEventListener('click', () => closeEditor(), { signal });
  remove.addEventListener(
    'click',
    () => {
      const theme = state
        .getCustomThemes()
        .find((item) => item.id === draft?.id);
      if (!theme) return;
      confirmation.open(remove, keyboard, `Delete “${theme.name}”?`, () => {
        if (!state.deleteCustomTheme(theme.id)) {
          showStatus('Could not delete the theme from browser storage.');
          return;
        }
        closeEditor(false);
        showStatus('');
        create.focus({ preventScroll: true });
      });
    },
    { signal },
  );
  /** Prevents switching palettes while a hex field contains an invalid value. */
  function switchPalette(next: 'light' | 'dark'): void {
    const invalid = controls.find((item) => !item.hex.validity.valid);
    if (invalid) {
      invalid.hex.reportValidity();
      invalid.hex.focus();
      return;
    }
    editing = next;
    refreshDraft();
  }
  light.addEventListener('click', () => switchPalette('light'), { signal });
  dark.addEventListener('click', () => switchPalette('dark'), { signal });
  for (const { key, picker, hex } of controls) {
    picker.addEventListener(
      'input',
      () => {
        if (!draft) return;
        draft[editing][key] = picker.value;
        hex.value = picker.value;
        updatePreview();
      },
      { signal },
    );
    hex.addEventListener(
      'input',
      () => {
        if (!draft || !hex.validity.valid) return;
        draft[editing][key] = hex.value.toLowerCase();
        picker.value = hex.value;
        updatePreview();
      },
      { signal },
    );
  }
  name.addEventListener('input', () => name.setCustomValidity(''), { signal });
  form.addEventListener(
    'submit',
    (event) => {
      event.preventDefault();
      if (!draft) return;
      const value = name.value.trim();
      const duplicate = state
        .getCustomThemes()
        .some(
          (item) =>
            item.id !== draft!.id &&
            item.name.toLocaleLowerCase() === value.toLocaleLowerCase(),
        );
      name.setCustomValidity(
        !value
          ? 'Enter a theme name.'
          : duplicate
            ? 'Choose a different theme name.'
            : '',
      );
      if (!form.reportValidity()) return;
      const saved: CustomTheme = {
        id: draft.id,
        name: value,
        light: { ...draft.light } as CustomPalette,
        dark: { ...draft.dark } as CustomPalette,
      };
      if (!state.saveCustomTheme(saved)) {
        showStatus('Could not save the theme in browser storage.');
        return;
      }
      state.setTheme(`custom:${saved.id}`);
      closeEditor(false);
      showStatus('');
      create.focus({ preventScroll: true });
    },
    { signal },
  );
  /** Synchronizes saved names and active state while preserving focus during mode changes. */
  function refreshList(): void {
    const themes = state.getCustomThemes();
    const signature = JSON.stringify(
      themes.map((item) => [item.id, item.name]),
    );
    if (signature !== listSignature) {
      listSignature = signature;
      list.replaceChildren();
      for (const theme of themes) {
        const row = document.createElement('div');
        row.className = 'custom-theme-row';
        row.dataset.themeId = theme.id;
        const select = document.createElement('button');
        select.type = 'button';
        select.className = 'custom-theme-select';
        select.setAttribute('aria-label', theme.name);
        select.title = theme.name;
        const preview = document.createElement('span');
        preview.className = 'theme-preview';
        preview.setAttribute('aria-hidden', 'true');
        select.append(preview);
        select.addEventListener(
          'click',
          () => state.setTheme(`custom:${theme.id}`),
          { signal },
        );
        const edit = document.createElement('button');
        edit.type = 'button';
        edit.className = 'custom-theme-edit';
        edit.title = `Edit ${theme.name}`;
        edit.setAttribute('aria-label', `Edit ${theme.name}`);
        edit.append(createIcon(editIcon, { size: 16 }));
        edit.addEventListener(
          'click',
          () => {
            const current = state
              .getCustomThemes()
              .find((item) => item.id === theme.id);
            if (current) openEditor(edit, current);
          },
          { signal },
        );
        row.append(select, edit);
        list.append(row);
      }
      list.append(create);
    }
    for (const row of list.querySelectorAll<HTMLElement>('.custom-theme-row')) {
      const selected = state.getTheme() === `custom:${row.dataset.themeId}`;
      row
        .querySelector<HTMLButtonElement>('.custom-theme-select')
        ?.setAttribute('aria-pressed', String(selected));
      const theme = themes.find((item) => item.id === row.dataset.themeId);
      const preview = row.querySelector<HTMLElement>('.theme-preview');
      if (!theme || !preview) continue;
      renderCustomThemePreview(preview, theme, state.getMode());
    }
  }
  const unsubscribe = state.subscribe(refreshList);
  signal.addEventListener(
    'abort',
    () => {
      closeEditor(false);
      unsubscribe();
    },
    { once: true },
  );
  refreshList();
  return { element: section, closeEditor: () => closeEditor(false) };
}

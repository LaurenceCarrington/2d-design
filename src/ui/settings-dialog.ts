// Creates the accessible Settings dialog and its preference sections.
import moreIcon from '@phosphor-icons/core/regular/dots-three.svg?raw';
import { attachFloatingMenu } from './floating-menu';
import { createCustomThemeControls } from './custom-theme-controls';
import { createThemePreview, renderCustomThemePreview } from './theme-preview';
import type { DeleteConfirmation } from './delete-confirmation';
import closeIcon from '@phosphor-icons/core/regular/x.svg?raw';
import gearIcon from '@phosphor-icons/core/regular/gear.svg?raw';
import type { GuideSettingsState } from '../app/guide-settings';
import { createGuideSettings } from './guide-settings';
import { createRecoverySettings } from './recovery-settings';
import { createAccessibilitySettings } from './accessibility-settings';
import gridIcon from '@phosphor-icons/core/regular/grid-four.svg?raw';
import magnetIcon from '@phosphor-icons/core/regular/magnet.svg?raw';
import duckIcon from './icons/custom/duck.svg?raw';
import frogThemeIcon from './icons/custom/frog.svg?raw';
import foxThemeIcon from './icons/custom/fox.svg?raw';
import octopusThemeIcon from './icons/custom/octopus.svg?raw';
import ladybugThemeIcon from './icons/custom/ladybug.svg?raw';
import parrotThemeIcon from './icons/custom/parrot.svg?raw';
import clownfishThemeIcon from './icons/custom/clownfish.svg?raw';
import beeThemeIcon from './icons/custom/bee.svg?raw';
import toucanThemeIcon from './icons/custom/toucan.svg?raw';
import seaTurtleThemeIcon from './icons/custom/sea-turtle.svg?raw';
import jellyfishThemeIcon from './icons/custom/jellyfish.svg?raw';
import peacockThemeIcon from './icons/custom/peacock.svg?raw';
import axolotlThemeIcon from './icons/custom/axolotl.svg?raw';
import pandaThemeIcon from './icons/custom/panda.svg?raw';
import butterflyThemeIcon from '@phosphor-icons/core/regular/butterfly.svg?raw';
import paletteIcon from '@phosphor-icons/core/regular/palette.svg?raw';
import accessibilityIcon from '@phosphor-icons/core/regular/person-arms-spread.svg?raw';
import type { KeyboardControls } from '../app/keyboard-controls';
import {
  INTERFACE_FONTS,
  type InterfaceSettings,
} from '../app/interface-settings';
import { createEditorDropdown } from './editor-dropdown';
import type { ProjectRecovery } from '../app/project-recovery';
import { createIcon } from './icons/icon';
import {
  DEFAULT_GRID_SETTINGS,
  DEFAULT_OBJECT_SNAP,
  type GridSettingsState,
} from '../app/grid-settings';
import type {
  ThemePreference,
  ColourPreference,
  ThemeSettingsState,
} from '../app/theme-settings';
import {
  createGridSettingsControls,
  createSettingsRow,
  createSnappingSettingsControls,
} from './grid-settings';

/** Connects a Settings button to its modal dialog and returns the dialog for mounting. */
export function createSettingsDialog(
  trigger: HTMLButtonElement,
  closeMenus: () => void,
  keyboard: KeyboardControls,
  gridSettings: GridSettingsState,
  guides: GuideSettingsState,
  fitWorkArea: () => void,
  themeSettings: ThemeSettingsState,
  interfaceSettings: InterfaceSettings,
  deleteConfirmation: DeleteConfirmation,
  recovery: ProjectRecovery,
  signal: AbortSignal,
): HTMLDialogElement {
  const dialog = document.createElement('dialog');
  dialog.className = 'settings-dialog';
  dialog.id = 'settings-dialog';
  dialog.setAttribute('aria-label', 'Settings');
  let unregisterEscape: (() => void) | undefined;
  let closeMoreThemes: (() => void) | undefined;
  let closeCustomEditor: (() => void) | undefined;

  /** Closes the modal and removes its Escape handler before focus is restored. */
  function closeDialog(): void {
    if (!dialog.open) return;
    closeMoreThemes?.();
    closeCustomEditor?.();
    fontDropdown.close();
    unregisterEscape?.();
    unregisterEscape = undefined;
    dialog.close();
    trigger.focus();
  }

  const navigation = document.createElement('nav');
  navigation.className = 'settings-navigation';
  navigation.setAttribute('aria-label', 'Settings navigation');
  const title = document.createElement('h1');
  title.id = 'settings-title';
  title.className = 'settings-title';
  title.append(createIcon(gearIcon, { size: 20 }), 'Preferences');
  const navigationItems = document.createElement('div');
  navigationItems.className = 'settings-navigation-items';
  const content = document.createElement('section');
  content.className = 'settings-content';
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'settings-close large-dialog-close';
  close.setAttribute('aria-label', 'Close settings');
  close.title = 'Close settings';
  close.append(createIcon(closeIcon, { size: 16 }));
  const gridNavigation = document.createElement('button');
  gridNavigation.type = 'button';
  gridNavigation.className = 'settings-navigation-item';
  gridNavigation.append(createIcon(gridIcon, { size: 18 }), 'Grid');
  gridNavigation.setAttribute('aria-current', 'page');
  const snappingNavigation = document.createElement('button');
  snappingNavigation.type = 'button';
  snappingNavigation.className = 'settings-navigation-item';
  snappingNavigation.append(createIcon(magnetIcon, { size: 18 }), 'Snapping');
  const appearanceNavigation = document.createElement('button');
  appearanceNavigation.type = 'button';
  appearanceNavigation.className = 'settings-navigation-item';
  appearanceNavigation.append(
    createIcon(paletteIcon, { size: 18 }),
    'Appearance',
  );
  const accessibilityNavigation = document.createElement('button');
  accessibilityNavigation.type = 'button';
  accessibilityNavigation.className = 'settings-navigation-item';
  accessibilityNavigation.append(
    createIcon(accessibilityIcon, { size: 18 }),
    'Accessibility',
  );
  const accessibilityContent = createAccessibilitySettings(
    interfaceSettings,
    signal,
  );
  const gridContent = createGridSettingsControls(
    gridSettings,
    dialog,
    keyboard,
    close,
    signal,
  );
  const snappingContent = createSnappingSettingsControls(gridSettings, signal);
  const appearanceContent = document.createElement('section');
  appearanceContent.className = 'settings-section';
  appearanceContent.setAttribute('aria-label', 'Appearance settings');
  const appearanceHeader = document.createElement('header');
  appearanceHeader.className = 'settings-section-header';
  const appearanceTitle = document.createElement('h2');
  appearanceTitle.textContent = 'Appearance';
  appearanceHeader.append(appearanceTitle);
  const appearanceFields = document.createElement('div');
  appearanceFields.className = 'grid-setting-fields';
  const modeRow = document.createElement('div');
  modeRow.className = 'grid-setting-field';
  const modeCopy = document.createElement('div');
  modeCopy.className = 'settings-row-copy';
  const modeName = document.createElement('span');
  modeName.className = 'appearance-theme-label';
  modeName.textContent = 'Mode';
  const modeDescription = document.createElement('p');
  modeDescription.textContent = 'Choose light, dark, or follow your device.';
  modeCopy.append(modeName, modeDescription);
  const modeOptions = document.createElement('div');
  modeOptions.className = 'appearance-theme-options';
  modeOptions.setAttribute('role', 'group');
  modeOptions.setAttribute('aria-label', 'Mode options');
  const themeRow = document.createElement('div');
  themeRow.className = 'grid-setting-field';
  const themeCopy = document.createElement('div');
  themeCopy.className = 'settings-row-copy';
  const themeName = document.createElement('span');
  themeName.className = 'appearance-theme-label';
  themeName.textContent = 'Theme';
  const themeDescription = document.createElement('p');
  themeDescription.textContent =
    'Choose the default or an animal colour palette.';
  themeCopy.append(themeName, themeDescription);
  const themeOptions = document.createElement('div');
  themeOptions.className = 'appearance-theme-options';
  themeOptions.setAttribute('role', 'group');
  themeOptions.setAttribute('aria-label', 'Theme options');
  const currentTheme = document.createElement('span');
  currentTheme.className = 'current-theme';
  currentTheme.setAttribute('role', 'img');
  const currentPreview = document.createElement('span');
  currentPreview.className = 'theme-preview';
  currentPreview.setAttribute('aria-hidden', 'true');
  currentTheme.append(currentPreview);
  const more = document.createElement('button');
  more.type = 'button';
  more.setAttribute('aria-label', 'More themes');
  more.title = 'More themes';
  const morePreview = document.createElement('span');
  morePreview.className = 'theme-preview theme-preview-more';
  morePreview.setAttribute('aria-hidden', 'true');
  morePreview.append(createIcon(moreIcon, { size: 32 }));
  more.append(morePreview);
  const moreMenu = document.createElement('div');
  moreMenu.id = 'more-themes-menu';
  moreMenu.className = 'floating-menu more-themes-menu';
  moreMenu.setAttribute('role', 'group');
  moreMenu.setAttribute('aria-label', 'More themes');
  closeMoreThemes = attachFloatingMenu(
    more,
    moreMenu,
    'below',
    () => {},
    keyboard,
    signal,
    undefined,
    undefined,
    dialog,
  );
  // Modal-owned popouts must also dismiss when clicking elsewhere inside the dialog.
  dialog.addEventListener(
    'pointerdown',
    (event) => {
      if (
        event.target instanceof Node &&
        !more.contains(event.target) &&
        !moreMenu.contains(event.target)
      )
        closeMoreThemes?.();
    },
    { signal },
  );
  const extraThemeIcons: Partial<Record<ThemePreference, string>> = {
    default: paletteIcon,
    duck: duckIcon,
    frog: frogThemeIcon,
    fox: foxThemeIcon,
    octopus: octopusThemeIcon,
    ladybug: ladybugThemeIcon,
    parrot: parrotThemeIcon,
    clownfish: clownfishThemeIcon,
    bee: beeThemeIcon,
    butterfly: butterflyThemeIcon,
    toucan: toucanThemeIcon,
    'sea-turtle': seaTurtleThemeIcon,
    jellyfish: jellyfishThemeIcon,
    peacock: peacockThemeIcon,
    axolotl: axolotlThemeIcon,
    panda: pandaThemeIcon,
  };
  const themeChoices: Array<{
    preference: ThemePreference | ColourPreference;
    button: HTMLButtonElement;
  }> = [];
  for (const [label, preference] of [
    ['System', 'system'],
    ['Light', 'light'],
    ['Dark', 'dark'],
    ['Default', 'default'],
    ['Duck', 'duck'],
    ['Frog', 'frog'],
    ['Fox', 'fox'],
    ['Octopus', 'octopus'],
    ['Ladybug', 'ladybug'],
    ['Parrot', 'parrot'],
    ['Clownfish', 'clownfish'],
    ['Bee', 'bee'],
    ['Butterfly', 'butterfly'],
    ['Toucan', 'toucan'],
    ['Sea turtle', 'sea-turtle'],
    ['Jellyfish', 'jellyfish'],
    ['Peacock', 'peacock'],
    ['Axolotl', 'axolotl'],
    ['Panda', 'panda'],
  ] as const) {
    const choice = document.createElement('button');
    choice.type = 'button';
    choice.setAttribute('aria-label', label);
    choice.title = label;
    const preview = document.createElement('span');
    preview.className = 'theme-preview';
    preview.dataset.theme = preference;
    preview.setAttribute('aria-hidden', 'true');
    const extraIcon =
      preference === 'system' || preference === 'light' || preference === 'dark'
        ? undefined
        : extraThemeIcons[preference];
    if (extraIcon) {
      preview.append(createIcon(extraIcon, { size: 40 }));
    } else {
      if (label !== 'Dark') preview.append(createThemePreview(false));
      if (label !== 'Light') preview.append(createThemePreview(true));
    }
    choice.append(preview);
    if (extraIcon) {
      const name = document.createElement('span');
      name.textContent = label;
      choice.append(name);
      moreMenu.append(choice);
    } else modeOptions.append(choice);
    themeChoices.push({ preference, button: choice });
    choice.addEventListener(
      'click',
      () => {
        if (
          preference === 'system' ||
          preference === 'light' ||
          preference === 'dark'
        )
          themeSettings.setMode(preference);
        else themeSettings.setTheme(preference);
        if (extraIcon) {
          closeMoreThemes?.();
          more.focus({ preventScroll: true });
        }
      },
      { signal },
    );
  }
  themeOptions.append(currentTheme, more, moreMenu);
  /** Keeps all document-owned preference dialogs in sync with the saved choice. */
  function updateThemeChoices(): void {
    const base = themeSettings.getMode();
    const theme = themeSettings.getTheme();
    more.dataset.active = String(
      theme !== 'default' && Boolean(extraThemeIcons[theme]),
    );
    const custom = themeSettings
      .getCustomThemes()
      .find((item) => `custom:${item.id}` === theme);
    const choice = themeChoices.find((item) => item.preference === theme);
    const name =
      custom?.name ?? choice?.button.getAttribute('aria-label') ?? 'Default';
    currentTheme.setAttribute('aria-label', `Current theme: ${name}`);
    currentTheme.title = name;
    currentPreview.style.background = '';
    currentPreview.style.borderColor = '';
    currentPreview.replaceChildren();
    if (custom) renderCustomThemePreview(currentPreview, custom, base);
    else if (theme !== 'default' && extraThemeIcons[theme]) {
      currentPreview.dataset.theme = theme;
      currentPreview.append(createIcon(extraThemeIcons[theme]!, { size: 40 }));
    } else {
      currentPreview.dataset.theme = base;
      if (base !== 'dark') currentPreview.append(createThemePreview(false));
      if (base !== 'light') currentPreview.append(createThemePreview(true));
    }
    for (const choice of themeChoices) {
      choice.button.setAttribute(
        'aria-pressed',
        String(
          choice.preference ===
            (choice.preference === 'light' ||
            choice.preference === 'dark' ||
            choice.preference === 'system'
              ? themeSettings.getMode()
              : themeSettings.getTheme()),
        ),
      );
    }
  }
  const unsubscribeTheme = themeSettings.subscribe(updateThemeChoices);
  signal.addEventListener('abort', unsubscribeTheme, { once: true });
  updateThemeChoices();
  modeRow.append(modeCopy, modeOptions);
  themeRow.append(themeCopy, themeOptions);
  const customThemes = createCustomThemeControls(
    themeSettings,
    keyboard,
    deleteConfirmation,
    signal,
  );
  closeCustomEditor = customThemes.closeEditor;
  const fontDropdown = createEditorDropdown({
    id: 'interface-font',
    label: 'Interface font',
    values: INTERFACE_FONTS,
    dialog,
    keyboard,
    signal,
    onChange: (font) => interfaceSettings.setFont(font),
    onTabOut: (backward) => {
      const next = backward
        ? Array.from(
            customThemes.element.querySelectorAll<HTMLButtonElement>(
              'button:not(:disabled)',
            ),
          )
            .filter((button) => button.getClientRects().length > 0)
            .at(-1)
        : appearanceReset;
      next?.focus();
    },
  });
  fontDropdown.button.setAttribute(
    'aria-describedby',
    'interface-font-description',
  );
  /** Keeps the font choice current after edits or resets in another Settings panel. */
  function refreshFont(): void {
    fontDropdown.setValue(interfaceSettings.getFont());
  }
  signal.addEventListener('abort', interfaceSettings.subscribe(refreshFont), {
    once: true,
  });
  refreshFont();
  const fontRow = createSettingsRow(
    'Interface font',
    'Choose the font used in menus, buttons, and other controls.',
    fontDropdown.button.id,
    fontDropdown.element,
  );
  appearanceFields.append(modeRow, themeRow, customThemes.element, fontRow);
  appearanceContent.append(appearanceHeader, appearanceFields);
  const recoverySection = createRecoverySettings(
    recovery,
    keyboard,
    dialog,
    signal,
  );
  const guideSection = createGuideSettings(
    guides,
    () => {
      closeDialog();
      fitWorkArea();
    },
    signal,
  );
  const sections = [
    { button: gridNavigation, content: gridContent },
    guideSection,
    { button: snappingNavigation, content: snappingContent },
    { button: appearanceNavigation, content: appearanceContent },
    recoverySection,
    { button: accessibilityNavigation, content: accessibilityContent },
  ];
  /** Adds the same secondary action after each section's existing settings. */
  function addReset(
    section: HTMLElement,
    restore: () => void,
  ): HTMLButtonElement {
    const actions = document.createElement('div');
    actions.className = 'export-actions settings-reset-actions';
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Restore defaults';
    button.addEventListener('click', restore, { signal });
    actions.append(button);
    section.append(actions);
    return button;
  }
  addReset(gridContent, () => {
    const { appearance, spacing, majorInterval } = DEFAULT_GRID_SETTINGS;
    gridSettings.update({ appearance, spacing, majorInterval });
  });
  addReset(guideSection.content, guideSection.restore).after(guideSection.fit);
  addReset(snappingContent, () => {
    gridSettings.update({ snapEnabled: DEFAULT_GRID_SETTINGS.snapEnabled });
    gridSettings.updateObjectSnap(DEFAULT_OBJECT_SNAP);
  });
  const appearanceReset = addReset(appearanceContent, () => {
    themeSettings.setTheme('default');
    themeSettings.setMode('light');
    interfaceSettings.setFont('system');
  });
  addReset(recoverySection.content, recoverySection.restore);
  addReset(accessibilityContent, interfaceSettings.resetAccessibility);
  for (const [index, section] of sections.entries()) {
    section.content.tabIndex = -1;
    section.content.hidden = index !== 0;
  }
  /** Shows one settings section and identifies its active navigation item. */
  function showSection(index: number): void {
    closeMoreThemes?.();
    closeCustomEditor?.();
    fontDropdown.close();
    for (const [itemIndex, section] of sections.entries()) {
      section.content.hidden = itemIndex !== index;
      if (itemIndex === index)
        section.button.setAttribute('aria-current', 'page');
      else section.button.removeAttribute('aria-current');
    }
    sections[index].content.focus();
  }
  sections.forEach((section, index) =>
    section.button.addEventListener('click', () => showSection(index), {
      signal,
    }),
  );
  navigationItems.append(...sections.map((section) => section.button));
  navigation.append(title, navigationItems);
  content.append(close, ...sections.map((section) => section.content));
  dialog.append(navigation, content);

  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-controls', dialog.id);
  // Native modal behavior makes the rest of the page inert while the dialog is open.
  trigger.addEventListener(
    'click',
    () => {
      closeMenus();
      if (!dialog.open) {
        dialog.showModal();
        unregisterEscape = keyboard.pushEscapeOverlay({ dismiss: closeDialog });
        close.focus();
      }
    },
    { signal },
  );
  close.addEventListener('click', closeDialog, { signal });
  dialog.addEventListener(
    'close',
    () => {
      // A queued close must not undo a reopen or steal focus after closeDialog.
      if (dialog.open || !unregisterEscape) return;
      closeMoreThemes?.();
      closeCustomEditor?.();
      fontDropdown.close();
      unregisterEscape();
      unregisterEscape = undefined;
      trigger.focus();
    },
    { signal },
  );

  // A backdrop click targets the dialog, but only clicks outside its box dismiss it.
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
      ) {
        closeDialog();
      }
    },
    { signal },
  );

  // Keep Tab within the modal, including when future settings controls are added.
  dialog.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Tab') return;
      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter(
        (element) =>
          element.getClientRects().length > 0 && !element.closest('[inert]'),
      );
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) {
        event.preventDefault();
        return;
      }
      if (
        event.shiftKey &&
        (document.activeElement === first ||
          !dialog.contains(document.activeElement))
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === last ||
          !dialog.contains(document.activeElement))
      ) {
        event.preventDefault();
        first.focus();
      }
    },
    { signal },
  );
  return dialog;
}

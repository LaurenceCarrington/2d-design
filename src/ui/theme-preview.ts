// Creates the small interface illustration used by appearance theme choices.
import type { CustomPalette, CustomTheme } from '../app/custom-themes';
import type { ColourPreference } from '../app/theme-settings';

/** Draws a decorative miniature in the supplied palette, or the standard mode colours. */
export function createThemePreview(
  dark: boolean,
  palette?: CustomPalette,
): HTMLElement {
  const miniature = document.createElement('span');
  miniature.className = `theme-preview-window ${dark ? 'is-dark' : 'is-light'}`;
  const sidebar = document.createElement('span');
  sidebar.className = 'theme-preview-sidebar';
  const content = document.createElement('span');
  content.className = 'theme-preview-content';
  if (palette) {
    miniature.style.backgroundColor = palette['ui-surface'];
    miniature.style.borderColor = palette['ui-field-border'];
    sidebar.style.backgroundColor = palette['ui-sidebar'];
    sidebar.style.borderColor = palette['ui-field-border'];
  }
  for (const name of [
    'accent',
    'line',
    'line short',
    'accent short',
    'field',
  ]) {
    const detail = document.createElement('span');
    detail.className = `theme-preview-${name.replace(' ', ' theme-preview-')}`;
    if (palette) {
      if (name === 'field')
        detail.style.borderColor = palette['ui-field-border'];
      else
        detail.style.backgroundColor = name.startsWith('accent')
          ? palette['ui-selected']
          : palette['ui-muted'];
    }
    content.append(detail);
  }
  miniature.append(sidebar, content);
  return miniature;
}

/** Shows the saved variants in the same light, dark or split preview as mode choices. */
export function renderCustomThemePreview(
  preview: HTMLElement,
  theme: CustomTheme,
  mode: ColourPreference,
): void {
  preview.dataset.theme = mode;
  preview.style.background =
    mode === 'system'
      ? `linear-gradient(to right, ${theme.light['canvas-background']} 50%, ${theme.dark['canvas-background']} 50%)`
      : theme[mode]['canvas-background'];
  preview.style.borderColor =
    mode === 'dark'
      ? theme.dark['ui-field-border']
      : theme.light['ui-field-border'];
  preview.replaceChildren();
  if (mode !== 'dark') preview.append(createThemePreview(false, theme.light));
  if (mode !== 'light') preview.append(createThemePreview(true, theme.dark));
}

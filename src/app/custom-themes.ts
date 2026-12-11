// Defines and validates user-created light and dark editor colour palettes.

/** Editable CSS colour roles shared by saved custom themes and their controls. */
export const CUSTOM_COLOURS = [
  ['canvas-background', 'Canvas'],
  ['ui-surface', 'Menus and dialogs'],
  ['ui-button', 'Buttons'],
  ['ui-hover', 'Hover'],
  ['ui-input-hover', 'Input hover'],
  ['ui-field-border', 'Input borders'],
  ['ui-primary', 'Primary buttons'],
  ['ui-primary-hover', 'Primary button hover'],
  ['ui-primary-foreground', 'Primary button text'],
  ['ui-tooltip-background', 'Tooltip background'],
  ['ui-tooltip-text', 'Tooltip text'],
  ['ui-sidebar', 'Settings sidebar'],
  ['ui-settings-row', 'Settings rows'],
  ['ui-control-surface', 'Secondary buttons'],
  ['ui-pressed', 'Pressed controls'],
  ['ui-selected', 'Selected background'],
  ['ui-selected-text', 'Selected text'],
  ['ui-selected-hover', 'Selected hover'],
  ['ui-selected-muted', 'Selected secondary text'],
  ['ui-selected-danger', 'Selected delete icon'],
  ['ui-text', 'Text and icons'],
  ['ui-muted', 'Secondary text'],
  ['ui-focus', 'Keyboard focus'],
  ['ui-danger', 'Delete icons'],
  ['ui-danger-hover', 'Delete icon hover'],
  ['ui-danger-button', 'Delete buttons'],
  ['ui-danger-button-hover', 'Delete button hover'],
  ['ui-swatch-ring', 'Swatch outline'],
  ['grid-line-minor', 'Minor grid lines'],
  ['grid-line-major', 'Major grid lines'],
  ['grid-dot-minor', 'Minor grid dots'],
  ['grid-dot-major', 'Major grid dots'],
  ['selection-color', 'Canvas selection'],
  ['custom-shadow-color', 'Shadows'],
  ['custom-backdrop-color', 'Modal backdrop'],
] as const;
/** A complete set of six-digit sRGB colour values. */
export type CustomColourKey = (typeof CUSTOM_COLOURS)[number][0];
export type CustomPalette = Readonly<Record<CustomColourKey, string>>;
/** A saved theme has a stable ID and independently editable light/dark variants. */
export interface CustomTheme {
  readonly id: string;
  readonly name: string;
  readonly light: CustomPalette;
  readonly dark: CustomPalette;
}

/** Initial palettes match the editor's existing default light and dark surfaces. */
export const DEFAULT_CUSTOM_LIGHT: CustomPalette = {
  'canvas-background': '#fafafa',
  'ui-surface': '#ffffff',
  'ui-button': '#ffffff',
  'ui-hover': '#f5f5f5',
  'ui-input-hover': '#f5f5f5',
  'ui-field-border': '#e5e5e5',
  'ui-primary': '#262626',
  'ui-primary-hover': '#404040',
  'ui-primary-foreground': '#fafafa',
  'ui-tooltip-background': '#262626',
  'ui-tooltip-text': '#fafafa',
  'ui-sidebar': '#fafafa',
  'ui-settings-row': '#f5f5f5',
  'ui-control-surface': '#ededed',
  'ui-pressed': '#e5e5e5',
  'ui-selected': '#262626',
  'ui-selected-text': '#ffffff',
  'ui-selected-hover': '#333333',
  'ui-selected-muted': '#d4d4d4',
  'ui-selected-danger': '#ff8b8b',
  'ui-text': '#171717',
  'ui-muted': '#666666',
  'ui-focus': '#525252',
  'ui-danger': '#c81e1e',
  'ui-danger-hover': '#a31818',
  'ui-danger-button': '#c81e1e',
  'ui-danger-button-hover': '#a31818',
  'ui-swatch-ring': '#000000',
  'grid-line-minor': '#eceef0',
  'grid-line-major': '#d0d5da',
  'grid-dot-minor': '#dfe2e5',
  'grid-dot-major': '#bfc5cc',
  'selection-color': '#3b82f6',
  'custom-shadow-color': '#000000',
  'custom-backdrop-color': '#000000',
};
/** The dark palette is independent and remains compatible with System mode. */
export const DEFAULT_CUSTOM_DARK: CustomPalette = {
  'canvas-background': '#171717',
  'ui-surface': '#262626',
  'ui-button': '#292929',
  'ui-hover': '#363636',
  'ui-input-hover': '#363636',
  'ui-field-border': '#555555',
  'ui-primary': '#3c3c3c',
  'ui-primary-hover': '#606060',
  'ui-primary-foreground': '#ffffff',
  'ui-tooltip-background': '#383838',
  'ui-tooltip-text': '#fafafa',
  'ui-sidebar': '#202020',
  'ui-settings-row': '#303030',
  'ui-control-surface': '#404040',
  'ui-pressed': '#494949',
  'ui-selected': '#3c3c3c',
  'ui-selected-text': '#ffffff',
  'ui-selected-hover': '#606060',
  'ui-selected-muted': '#d4d4d4',
  'ui-selected-danger': '#ffb0b0',
  'ui-text': '#fafafa',
  'ui-muted': '#bfbfbf',
  'ui-focus': '#aaaaaa',
  'ui-danger': '#ff8b8b',
  'ui-danger-hover': '#ffabab',
  'ui-danger-button': '#b42318',
  'ui-danger-button-hover': '#941c13',
  'ui-swatch-ring': '#ffffff',
  'grid-line-minor': '#303030',
  'grid-line-major': '#555555',
  'grid-dot-minor': '#444444',
  'grid-dot-major': '#777777',
  'selection-color': '#3b82f6',
  'custom-shadow-color': '#000000',
  'custom-backdrop-color': '#000000',
};
/** Validates all user-supplied colours before applying them to CSS. */
function validPalette(value: unknown): value is CustomPalette {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const palette = value as Record<string, unknown>;
  return CUSTOM_COLOURS.every(
    ([key]) =>
      typeof palette[key] === 'string' &&
      /^#[0-9a-f]{6}$/i.test(palette[key] as string),
  );
}
/** Accepts only complete theme records with safe IDs and names. */
export function validCustomTheme(value: unknown): value is CustomTheme {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const theme = value as Record<string, unknown>;
  return (
    typeof theme.id === 'string' &&
    /^[a-z0-9-]{1,64}$/i.test(theme.id) &&
    typeof theme.name === 'string' &&
    theme.name.trim().length > 0 &&
    theme.name.length <= 80 &&
    validPalette(theme.light) &&
    validPalette(theme.dark)
  );
}
/** Reads validated theme records without trusting storage or retaining duplicate IDs. */
export function parseCustomThemes(value: string | null): CustomTheme[] {
  if (!value) return [];
  try {
    const saved: unknown = JSON.parse(value);
    if (!Array.isArray(saved)) return [];
    const ids = new Set<string>();
    return saved.filter((theme: unknown): theme is CustomTheme => {
      if (!validCustomTheme(theme) || ids.has(theme.id)) return false;
      ids.add(theme.id);
      return true;
    });
  } catch {
    return [];
  }
}

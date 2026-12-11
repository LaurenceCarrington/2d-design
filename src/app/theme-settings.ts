// Stores the editor's independent colour mode and visual theme preferences.
import {
  CUSTOM_COLOURS,
  parseCustomThemes,
  validCustomTheme,
  type CustomTheme,
} from './custom-themes';

/** Standard display modes, including the operating-system preference. */
export type ColourPreference = 'light' | 'dark' | 'system';
/** Decorative palettes that can be combined with any display mode. */
export type ThemePreference =
  | 'default'
  | 'duck'
  | 'frog'
  | 'fox'
  | 'octopus'
  | 'ladybug'
  | 'parrot'
  | 'clownfish'
  | 'bee'
  | 'butterfly'
  | 'toucan'
  | 'sea-turtle'
  | 'jellyfish'
  | 'peacock'
  | 'axolotl'
  | 'panda'
  | `custom:${string}`;

/** Shared, independently persisted theme and mode preferences. */
export interface ThemeSettingsState {
  getTheme(): ThemePreference;
  getMode(): ColourPreference;
  getCustomThemes(): readonly CustomTheme[];
  saveCustomTheme(theme: CustomTheme): boolean;
  deleteCustomTheme(id: string): boolean;
  setTheme(theme: ThemePreference): void;
  setMode(mode: ColourPreference): void;
  subscribe(listener: () => void): () => void;
}
const STORAGE_KEY = '2d-design-theme-v1';
const MODE_STORAGE_KEY = '2d-design-theme-base-v1';
const CUSTOM_STORAGE_KEY = '2d-design-custom-themes-v1';
const THEMES: readonly ThemePreference[] = [
  'default',
  'duck',
  'frog',
  'fox',
  'octopus',
  'ladybug',
  'parrot',
  'clownfish',
  'bee',
  'butterfly',
  'toucan',
  'sea-turtle',
  'jellyfish',
  'peacock',
  'axolotl',
  'panda',
];

/** Rejects invalid theme values read from browser storage. */
function isTheme(value: unknown): value is ThemePreference {
  return (
    typeof value === 'string' &&
    (THEMES.includes(value as ThemePreference) ||
      /^custom:[a-z0-9-]{1,64}$/i.test(value))
  );
}
/** Identifies a supported standard colour mode. */
function isMode(value: unknown): value is ColourPreference {
  return value === 'light' || value === 'dark' || value === 'system';
}
/** Applies independent preferences, migrates legacy choices, and follows system changes. */
export function createThemeSettingsState(
  signal: AbortSignal,
): ThemeSettingsState {
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  let theme: ThemePreference = 'default';
  let mode: ColourPreference = 'light';
  let customThemes: CustomTheme[] = [];
  let customApplied = false;
  try {
    customThemes = parseCustomThemes(localStorage.getItem(CUSTOM_STORAGE_KEY));
    const savedTheme = localStorage.getItem(STORAGE_KEY);
    const savedMode = localStorage.getItem(MODE_STORAGE_KEY);
    if (isMode(savedMode)) mode = savedMode;
    // Older projects stored the mode in the theme key; keep that choice as Default.
    if (isMode(savedTheme)) mode = savedTheme;
    else if (isTheme(savedTheme)) theme = savedTheme;
  } catch {
    /* Unavailable storage leaves usable session defaults. */
  }
  if (
    theme.startsWith('custom:') &&
    !customThemes.some((item) => `custom:${item.id}` === theme)
  )
    theme = 'default';
  const listeners = new Set<() => void>();
  /** Publishes the resolved mode independently of the selected animal palette. */
  function apply(): void {
    const resolved =
      mode === 'system' ? (system.matches ? 'dark' : 'light') : mode;
    const root = document.documentElement;
    const custom = theme.startsWith('custom:')
      ? customThemes.find((item) => `custom:${item.id}` === theme)
      : undefined;
    if (custom) {
      const palette = custom[resolved];
      for (const [key] of CUSTOM_COLOURS)
        root.style.setProperty(`--${key}`, palette[key]);
      customApplied = true;
    } else if (customApplied) {
      for (const [key] of CUSTOM_COLOURS) root.style.removeProperty(`--${key}`);
      customApplied = false;
    }
    root.dataset.mode = resolved;
    root.dataset.theme = custom
      ? 'custom'
      : theme === 'default'
        ? resolved
        : theme;
    listeners.forEach((listener) => listener());
  }
  system.addEventListener(
    'change',
    () => {
      if (mode === 'system') apply();
    },
    { signal },
  );
  window.addEventListener(
    'storage',
    (event) => {
      if (event.key === CUSTOM_STORAGE_KEY) {
        customThemes = parseCustomThemes(event.newValue);
        if (
          theme.startsWith('custom:') &&
          !customThemes.some((item) => `custom:${item.id}` === theme)
        )
          theme = 'default';
      } else if (event.key === MODE_STORAGE_KEY)
        mode = isMode(event.newValue) ? event.newValue : 'light';
      else if (event.key === STORAGE_KEY) {
        if (isMode(event.newValue)) {
          theme = 'default';
          mode = event.newValue;
        } else
          theme =
            isTheme(event.newValue) &&
            (!event.newValue.startsWith('custom:') ||
              customThemes.some(
                (item) => `custom:${item.id}` === event.newValue,
              ))
              ? event.newValue
              : 'default';
      } else return;
      apply();
    },
    { signal },
  );
  apply();
  return {
    /** Returns the selected palette rather than the resolved colour mode. */
    getTheme: () => theme,
    /** Returns the saved mode, which may follow the operating system. */
    getMode: () => mode,
    /** Returns the validated custom themes without exposing the mutable collection. */
    getCustomThemes: () => customThemes.slice(),
    /** Saves one complete custom theme before publishing it. */
    saveCustomTheme(next) {
      if (!validCustomTheme(next)) return false;
      const saved = {
        ...next,
        name: next.name.trim(),
        light: { ...next.light },
        dark: { ...next.dark },
      };
      const index = customThemes.findIndex((item) => item.id === saved.id);
      const updated = customThemes.slice();
      if (index < 0) updated.push(saved);
      else updated[index] = saved;
      try {
        localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        return false;
      }
      customThemes = updated;
      apply();
      return true;
    },
    /** Deletes a saved theme and falls back to Default if it was selected. */
    deleteCustomTheme(id) {
      if (!customThemes.some((item) => item.id === id)) return false;
      const updated = customThemes.filter((item) => item.id !== id);
      try {
        localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        return false;
      }
      customThemes = updated;
      if (theme === `custom:${id}`) {
        theme = 'default';
        try {
          localStorage.setItem(STORAGE_KEY, theme);
        } catch {
          /* Keep the safe session fallback. */
        }
      }
      apply();
      return true;
    },
    /** Changes the palette without altering the selected mode. */
    setTheme(next) {
      if (
        next === theme ||
        (next.startsWith('custom:') &&
          !customThemes.some((item) => `custom:${item.id}` === next))
      )
        return;
      theme = next;
      try {
        localStorage.setItem(MODE_STORAGE_KEY, mode);
        localStorage.setItem(STORAGE_KEY, theme);
      } catch {
        /* Retain session state. */
      }
      apply();
    },
    /** Changes the mode without altering the selected palette. */
    setMode(next) {
      if (next === mode) return;
      mode = next;
      try {
        localStorage.setItem(STORAGE_KEY, theme);
        localStorage.setItem(MODE_STORAGE_KEY, mode);
      } catch {
        /* Retain session state. */
      }
      apply();
    },
    /** Observes either preference and returns a cleanup function. */
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

// Stores interface scale and typography preferences shared by all open documents.

/** The three interface measurements users can scale independently. */
export type ScaleTarget = 'text' | 'icons' | 'menus';

/** Scale values are percentages of the default interface dimensions. */
type ScalePreferences = Record<ScaleTarget, number>;

/** Selectable UI families come from fonts bundled with the editor. */
export const INTERFACE_FONTS = [
  { value: 'system', label: 'System default', family: '' },
  { value: 'inter', label: 'Inter', family: '"2D Design Inter", sans-serif' },
  { value: 'lato', label: 'Lato', family: '"2D Design Lato", sans-serif' },
  {
    value: 'montserrat',
    label: 'Montserrat',
    family: '"2D Design Montserrat", sans-serif',
  },
  {
    value: 'pt-serif',
    label: 'PT Serif',
    family: '"2D Design PT Serif", serif',
  },
  {
    value: 'jetbrains-mono',
    label: 'JetBrains Mono',
    family: '"2D Design JetBrains Mono", monospace',
  },
] as const;

/** A supported interface font identifier. */
type InterfaceFont = (typeof INTERFACE_FONTS)[number]['value'];

/** Preferences are stored together while section resets remain independent. */
type InterfacePreferences = ScalePreferences & {
  bold: boolean;
  font: InterfaceFont;
};

/** Shares current scale and typography preferences between Settings panels. */
export interface InterfaceSettings {
  get(target: ScaleTarget): number;
  set(target: ScaleTarget, percent: number): void;
  getBold(): boolean;
  setBold(enabled: boolean): void;
  getFont(): InterfaceFont;
  setFont(font: InterfaceFont): void;
  resetAccessibility(): void;
  subscribe(listener: () => void): () => void;
}

export const MIN_INTERFACE_SCALE = 75;
export const MAX_INTERFACE_SCALE = 150;
export const INTERFACE_SCALE_STEP = 5;
const defaultScale: ScalePreferences = { text: 100, icons: 100, menus: 100 };
const defaults: InterfacePreferences = {
  ...defaultScale,
  bold: false,
  font: 'system',
};
const targets = ['text', 'icons', 'menus'] as const;
const storageKey = '2d-design-interface-scale-v1';

/** Checks that a saved value can be represented by the Settings sliders. */
function validScale(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    value >= MIN_INTERFACE_SCALE &&
    value <= MAX_INTERFACE_SCALE &&
    value % INTERFACE_SCALE_STEP === 0
  );
}

/** Reads older scale-only preferences as well as the current typography settings. */
function readPreferences(contents: string | null): InterfacePreferences {
  const result = { ...defaults };
  try {
    const stored: Partial<Record<keyof InterfacePreferences, unknown>> | null =
      JSON.parse(contents ?? 'null');
    for (const target of targets) {
      const value = stored?.[target];
      if (validScale(value)) result[target] = value;
    }
    if (typeof stored?.bold === 'boolean') result.bold = stored.bold;
    const font = INTERFACE_FONTS.find(({ value }) => value === stored?.font);
    if (font) result.font = font.value;
  } catch {
    // Unreadable preferences use the defaults.
  }
  return result;
}

/** Applies saved interface preferences to the stylesheet. */
export function createInterfaceSettings(
  signal: AbortSignal,
): InterfaceSettings {
  let preferences = { ...defaults };
  try {
    preferences = readPreferences(localStorage.getItem(storageKey));
  } catch {
    // Storage may be disabled while session preferences still work.
  }
  const listeners = new Set<() => void>();
  const root = document.documentElement;

  /** One hardware pixel in CSS units. Re-arm when zoom or monitor density
   * changes, even if the window keeps the same dimensions. */
  function followPixelDensity(): void {
    const density = window.devicePixelRatio || 1;
    root.style.setProperty('--device-pixel', `${1 / density}px`);
    window
      .matchMedia(`(resolution: ${density}dppx)`)
      .addEventListener('change', followPixelDensity, { once: true, signal });
  }
  followPixelDensity();

  /** Grow in 5% steps above a 1440 × 900 CSS pixel workspace. The shorter
   * available ratio limits growth on wide, shallow windows. */
  function fitWindow(): void {
    const room = Math.min(window.innerWidth / 1440, window.innerHeight / 900);
    // Give three quarters of the extra room to UI growth, capped at 200%.
    const growth = Math.max(0, Math.min(1, (room - 1) * 0.75));
    const scale = 1 + Math.round(growth * 20) / 20;
    root.style.setProperty('--ui-window-scale', String(scale));
  }
  fitWindow();
  window.addEventListener('resize', fitWindow, { signal });

  /** Publishes scale and typography in the shared interface tokens. */
  function apply(): void {
    for (const target of targets)
      root.style.setProperty(
        `--ui-${target}-scale`,
        String(preferences[target] / 100),
      );
    root.toggleAttribute('data-bold-interface', preferences.bold);
    const font = INTERFACE_FONTS.find(
      ({ value }) => value === preferences.font,
    );
    if (font?.family) root.style.setProperty('--ui-font-override', font.family);
    else root.style.removeProperty('--ui-font-override');
    listeners.forEach((listener) => listener());
  }

  /** Saves one complete set of preferences and updates the live interface. */
  function update(next: InterfacePreferences): void {
    preferences = next;
    try {
      localStorage.setItem(storageKey, JSON.stringify(preferences));
    } catch {
      // Keep the new settings for this session.
    }
    apply();
  }

  window.addEventListener(
    'storage',
    (event) => {
      if (event.storageArea !== localStorage) return;
      if (event.key !== storageKey && event.key !== null) return;
      preferences = readPreferences(event.newValue);
      apply();
    },
    { signal },
  );
  apply();
  return {
    /** Returns the current percentage for one measurement. */
    get: (target) => preferences[target],
    /** Changes one measurement without affecting the other percentages. */
    set(target, percent) {
      if (validScale(percent) && preferences[target] !== percent)
        update({ ...preferences, [target]: percent });
    },
    /** Returns whether the interface uses bold text. */
    getBold: () => preferences.bold,
    /** Sets the weight independently of font and scale. */
    setBold(enabled) {
      if (preferences.bold !== enabled)
        update({ ...preferences, bold: enabled });
    },
    /** Returns the selected interface font. */
    getFont: () => preferences.font,
    /** Applies a font independently of weight and scale. */
    setFont(font) {
      if (preferences.font !== font) update({ ...preferences, font });
    },
    /** Restores Accessibility preferences without resetting the Appearance font. */
    resetAccessibility: () =>
      update({ ...preferences, ...defaultScale, bold: false }),
    /** Subscribes a Settings panel for its lifetime. */
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

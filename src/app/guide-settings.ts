// Shared view preferences for the work area, independent of saved projects.
export interface GuideSettings {
  readonly visible: boolean;
  readonly width: number;
  readonly height: number;
}

export const DEFAULT_GUIDES: GuideSettings = {
  visible: false,
  width: 600,
  height: 400,
};
export const MIN_GUIDE_MM = 0.001;
export const MAX_GUIDE_MM = 10000;
const key = '2d-design-guides-v1';

/** Check both typed measurements and data restored from the browser. */
function valid(value: unknown): value is GuideSettings {
  const data = value as Partial<GuideSettings> | null;
  return (
    typeof data?.visible === 'boolean' &&
    [data.width, data.height].every(
      (n) => typeof n === 'number' && n >= MIN_GUIDE_MM && n <= MAX_GUIDE_MM,
    )
  );
}

/** Share one set of dimensions across all open documents. */
export function createGuideSettingsState() {
  let settings = DEFAULT_GUIDES;
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (valid(saved)) settings = saved;
  } catch {
    /* Storage is optional. */
  }
  const listeners = new Set<() => void>();
  return {
    get: () => settings,
    update(patch: Partial<GuideSettings>) {
      const next = { ...settings, ...patch };
      if (
        !valid(next) ||
        (next.width === settings.width &&
          next.height === settings.height &&
          next.visible === settings.visible)
      )
        return;
      settings = next;
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        /* Keep session settings. */
      }
      listeners.forEach((listener) => listener());
    },
    subscribe(listener: () => void, signal: AbortSignal) {
      listeners.add(listener);
      signal.addEventListener('abort', () => listeners.delete(listener), {
        once: true,
      });
    },
  };
}

export type GuideSettingsState = ReturnType<typeof createGuideSettingsState>;

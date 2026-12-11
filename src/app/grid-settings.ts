// Stores shared grid preferences independently of document geometry.

import { SNAP_TYPES, type SnapType } from '../geometry/object-snap';

/** Persisted object-snap controls and screen-pixel radius. */
export interface ObjectSnapSettings {
  readonly enabled: boolean;
  readonly radius: number;
  readonly types: Readonly<Record<SnapType, boolean>>;
}

/** Visual grid geometry; None keeps the existing hidden square snapping grid. */
export type GridAppearance =
  | 'lines'
  | 'dots'
  | 'crosses'
  | 'diagonal'
  | 'isometric'
  | 'triangular'
  | 'hexagonal'
  | 'none';

/** Grid distances are document millimetres; the interval counts minor grid steps. */
export interface GridSettings {
  readonly appearance: GridAppearance;
  readonly spacing: number;
  readonly majorInterval: number;
  readonly snapEnabled: boolean;
}

/** One preference state is shared by all documents in this editor window. */
export interface GridSettingsState {
  get(): GridSettings;
  update(patch: Partial<GridSettings>): void;
  subscribe(listener: () => void): () => void;
  getObjectSnap(): ObjectSnapSettings;
  updateObjectSnap(patch: Partial<ObjectSnapSettings>): void;
}

export const DEFAULT_GRID_SETTINGS: GridSettings = {
  appearance: 'none',
  spacing: 1,
  majorInterval: 10,
  snapEnabled: true,
};
const STORAGE_KEY = '2d-design-square-grid-v1';
const OBJECT_STORAGE_KEY = '2d-design-object-snap-v1';
/** Object snapping starts off so existing workflows remain unchanged. */
export const DEFAULT_OBJECT_SNAP: ObjectSnapSettings = {
  enabled: false,
  radius: 8,
  types: Object.fromEntries(
    SNAP_TYPES.map((type) => [type, type !== 'extension']),
  ) as Record<SnapType, boolean>,
};

/** Rejects invalid saved preferences and values too extreme for SVG rendering. */
export function validGridSettings(value: unknown): value is GridSettings {
  if (!value || typeof value !== 'object') return false;
  const data = value as Partial<GridSettings>;
  return (
    (data.appearance === 'lines' ||
      data.appearance === 'dots' ||
      data.appearance === 'crosses' ||
      data.appearance === 'diagonal' ||
      data.appearance === 'isometric' ||
      data.appearance === 'triangular' ||
      data.appearance === 'hexagonal' ||
      data.appearance === 'none') &&
    typeof data.spacing === 'number' &&
    Number.isFinite(data.spacing) &&
    data.spacing >= 0.001 &&
    data.spacing <= 1000000 &&
    Number.isInteger(data.majorInterval) &&
    data.majorInterval! >= 1 &&
    data.majorInterval! <= 10000 &&
    typeof data.snapEnabled === 'boolean'
  );
}

/** Loads and broadcasts valid preferences without relying on persistent storage availability. */
export function createGridSettingsState(): GridSettingsState {
  let state = DEFAULT_GRID_SETTINGS;
  try {
    const saved: unknown = JSON.parse(
      localStorage.getItem(STORAGE_KEY) ?? 'null',
    );
    if (validGridSettings(saved)) state = { ...saved };
  } catch {
    /* The editor remains usable if browser storage is unavailable. */
  }
  let objectSnap = DEFAULT_OBJECT_SNAP;
  try {
    const saved = JSON.parse(
      localStorage.getItem(OBJECT_STORAGE_KEY) ?? 'null',
    ) as Partial<ObjectSnapSettings> | null;
    if (
      saved &&
      typeof saved.enabled === 'boolean' &&
      typeof saved.radius === 'number' &&
      Number.isFinite(saved.radius) &&
      saved.radius >= 1 &&
      saved.radius <= 100 &&
      saved.types &&
      SNAP_TYPES.every((type) => typeof saved.types?.[type] === 'boolean')
    )
      objectSnap = {
        enabled: saved.enabled,
        radius: saved.radius,
        types: { ...saved.types },
      };
  } catch {
    /* Keep defaults when storage is unavailable. */
  }
  const listeners = new Set<() => void>();
  return {
    /** Returns the current immutable preference snapshot. */
    get: () => state,
    /** Publishes and persists only valid preferences. */
    update(patch) {
      const next = { ...state, ...patch };
      if (!validGridSettings(next)) return;
      state = next;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch {
        /* Keep session preferences in memory. */
      }
      listeners.forEach((listener) => listener());
    },
    /** Returns the independently persisted object-snap preferences. */
    getObjectSnap: () => objectSnap,
    /** Validates and publishes object-snap changes without changing grid settings. */
    updateObjectSnap(patch) {
      const next = { ...objectSnap, ...patch };
      if (
        typeof next.enabled !== 'boolean' ||
        !Number.isFinite(next.radius) ||
        next.radius < 1 ||
        next.radius > 100 ||
        !SNAP_TYPES.every((type) => typeof next.types[type] === 'boolean')
      )
        return;
      objectSnap = next;
      try {
        localStorage.setItem(OBJECT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* Keep session state. */
      }
      listeners.forEach((listener) => listener());
    },
    /** Registers a listener and returns its cleanup function. */
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

// Describes a physically sized, repeating line pattern independently of the renderer.

/** Shared list of available pattern designs and their displayed names. */
export const FILL_PATTERN_OPTIONS = [
  { kind: 'hatch', label: 'Hatch' },
  { kind: 'crosshatch', label: 'Crosshatch' },
  { kind: 'dashed', label: 'Dashed lines' },
  { kind: 'staggered', label: 'Staggered dashes' },
  { kind: 'zigzag', label: 'Zigzag' },
  { kind: 'brick', label: 'Brickwork' },
  { kind: 'basket-weave', label: 'Basket weave' },
  { kind: 'honeycomb', label: 'Honeycomb' },
  { kind: 'diamonds', label: 'Diamonds' },
  { kind: 'crosses', label: 'Crosses' },
] as const;

/** Stable IDs shared by project files, preview and fabrication geometry. */
export type FillPatternKind = (typeof FILL_PATTERN_OPTIONS)[number]['kind'];

/** Identifies the two original continuous hatch patterns. */
export function isBasicFillPattern(kind: FillPatternKind): boolean {
  return kind === 'hatch' || kind === 'crosshatch';
}

/** Hatch direction in degrees and line spacing/width in millimetres. */
export interface FillPattern {
  readonly kind: FillPatternKind;
  readonly spacing: number;
  readonly angle: number;
  readonly width: number;
  /** Optional visual underlay. Fabrication paths follow the pattern lines only. */
  readonly background?: { readonly color: string; readonly opacity: number };
}

/** Default diagonal hatch, suitable for a visible sample at ordinary drawing scale. */
export const DEFAULT_FILL_PATTERN: FillPattern = {
  kind: 'hatch',
  spacing: 3,
  angle: 45,
  width: 0.2,
};

/** Validates measurements before they enter tool settings or a saved project. */
export function validFillPattern(value: unknown): value is FillPattern {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return false;
  const p = value as Partial<FillPattern>;
  return (
    (Object.hasOwn(p, 'background')
      ? Object.keys(value).length === 5 &&
        typeof p.background === 'object' &&
        p.background !== null &&
        Object.keys(p.background).length === 2 &&
        typeof p.background.color === 'string' &&
        /^#[0-9a-f]{6}$/i.test(p.background.color) &&
        typeof p.background.opacity === 'number' &&
        p.background.opacity >= 0 &&
        p.background.opacity <= 1
      : Object.keys(value).length === 4) &&
    FILL_PATTERN_OPTIONS.some(({ kind }) => kind === p.kind) &&
    typeof p.spacing === 'number' &&
    p.spacing >= 0.25 &&
    p.spacing <= 100 &&
    typeof p.angle === 'number' &&
    p.angle >= 0 &&
    p.angle < 180 &&
    typeof p.width === 'number' &&
    p.width >= 0.05 &&
    p.width <= Math.min(10, p.spacing)
  );
}

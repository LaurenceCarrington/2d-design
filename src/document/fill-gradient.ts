// Defines gradient appearance independently of document geometry and screen coordinates.

/** Two-stop gradient; the parent fill stores the starting colour and overall opacity. */
export interface FillGradient {
  readonly kind: 'linear' | 'radial';
  readonly endColor: string;
  /** Linear direction, in degrees clockwise from the local positive X axis. */
  readonly angle: number;
}

/** Initial gradient setting for new documents. */
export const DEFAULT_FILL_GRADIENT: FillGradient = {
  kind: 'linear',
  endColor: '#3b82f6',
  angle: 0,
};

/** Validates a stored gradient without accepting unsupported fields or nonfinite angles. */
export function validFillGradient(value: unknown): value is FillGradient {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return false;
  const g = value as Partial<FillGradient>;
  return (
    Object.keys(value).length === 3 &&
    (g.kind === 'linear' || g.kind === 'radial') &&
    typeof g.endColor === 'string' &&
    /^#[0-9a-f]{6}$/i.test(g.endColor) &&
    typeof g.angle === 'number' &&
    g.angle >= 0 &&
    g.angle < 360
  );
}

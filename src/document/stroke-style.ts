// Defines visual outline styles in document millimetres, independent of fabrication paths.

/** The supported visual stroke patterns. */
export type StrokePattern = 'solid' | 'dashed' | 'dotted';

/** Physical outline width in millimetres and its visual pattern. */
export interface StrokeStyle {
  readonly width: number;
  readonly pattern: StrokePattern;
}

/** Existing designs export with a 0.1 mm solid outline. */
export const DEFAULT_STROKE: StrokeStyle = { width: 0.1, pattern: 'solid' };
export const MIN_STROKE_WIDTH = 0.01;
export const MAX_STROKE_WIDTH = 10;

/** Returns dash lengths in millimetres, with round-ended dots. */
export function strokeDash(style: StrokeStyle): readonly number[] {
  if (style.pattern === 'dashed') return [style.width * 4, style.width * 2];
  if (style.pattern === 'dotted') return [0, style.width * 2];
  return [];
}

// Shared millimetre primitives and deterministic variation for generated layouts.
import type { Contour, Generated, Point } from './geometry';

/** Validated numeric settings indexed by catalogue key. */
export type Parameters = Record<string, number>;
/** A layout before the common bounds and complexity checks. */
export type Draft = Omit<Generated, 'name' | 'bounds'>;

/** Return a new, independent panel layout. */
export function draft(): Draft {
  return { parts: [], guides: [], metrics: {}, notes: [] };
}
/** Reject settings which cannot produce usable contours. */
export function requireFit(ok: boolean, message: string): void {
  if (!ok) throw new Error(message);
}
/** Build a path from document coordinates in mm. */
export function path(points: Point[], closed = false): Contour {
  return { points, closed };
}
/** Retain exact circle geometry through insertion. */
export function circle(radius: number, x = 0, y = 0): Contour {
  return { center: [x, y], radius };
}
/** A rectangular outline referenced from its top left. */
export function rect(x: number, y: number, w: number, h: number): Contour {
  return path(
    [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ],
    true,
  );
}
/** Reproduce the same preview on reset and insertion. */
export function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

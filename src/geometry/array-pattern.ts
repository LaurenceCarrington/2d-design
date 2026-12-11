// Computes each copy's translation from the original selection in document millimetres.
import type { DocumentPoint } from '../document/document';

/** Grid counts and circular positions include the original selection. */
export type ArrayOptions =
  | {
      pattern?: 'rectangular' | 'staggered';
      columns: number;
      rows: number;
      horizontalGap: number;
      verticalGap: number;
    }
  | { pattern: 'circular'; positions: number; radius: number };

/** Returns validated offsets without allocating copies or changing the document. */
export function arrayOffsets(
  options: ArrayOptions,
  bounds: { width: number; height: number },
  groupSize: number,
): DocumentPoint[] | { error: string } {
  const total =
    options.pattern === 'circular'
      ? options.positions
      : options.rows * options.columns;
  if ((total - 1) * groupSize > 10000)
    return { error: 'An array can add up to 10,000 objects at once.' };
  if (options.pattern === 'circular') {
    if (!Number.isSafeInteger(total) || total < 2)
      return { error: 'Enter at least two positions.' };
    if (!Number.isFinite(options.radius) || options.radius <= 0)
      return { error: 'Enter a positive radius in millimetres.' };
    // The original occupies the top of the circle. Copies stay upright relative to it.
    return Array.from({ length: total - 1 }, (_, i) => {
      const turn = (i + 1) / total,
        angle = 2 * Math.PI * turn;
      const x = turn === 0.5 ? 0 : Math.sin(angle);
      const y = turn === 0.25 || turn === 0.75 ? 1 : 1 - Math.cos(angle);
      return { x: x * options.radius, y: y * options.radius };
    });
  }
  const { rows, columns, horizontalGap, verticalGap } = options;
  if (
    ![rows, columns].every((n) => Number.isSafeInteger(n) && n >= 1) ||
    total < 2
  )
    return {
      error: 'Use whole row and column counts with at least two cells.',
    };
  if (![horizontalGap, verticalGap].every((g) => Number.isFinite(g) && g >= 0))
    return { error: 'Enter a gap of zero or more millimetres.' };
  const dx = bounds.width + horizontalGap,
    dy = bounds.height + verticalGap;
  if ((columns > 1 && dx === 0) || (rows > 1 && dy === 0))
    return { error: 'Increase the gap so the copies have distinct positions.' };
  const offsets: DocumentPoint[] = [];
  for (let row = 0; row < rows; row++) {
    const stagger = options.pattern === 'staggered' && row % 2 === 1 ? 0.5 : 0;
    for (let column = 0; column < columns; column++) {
      if (row || column)
        offsets.push({ x: (column + stagger) * dx, y: row * dy });
    }
  }
  return offsets;
}

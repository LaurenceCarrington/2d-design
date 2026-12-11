// Defines repeatable straight-line pattern motifs once for canvas and fabrication.
import type { FillPatternKind } from '../document/fill-pattern';

/** A line in a tile, expressed in multiples of the selected spacing. */
export type TileStroke = readonly [number, number, number, number];

/** A rectangular repeat unit and its unique line segments. */
export interface PatternTile {
  readonly width: number;
  readonly height: number;
  readonly strokes: readonly TileStroke[];
}

/** Produces two alternating lines inside each of four woven cells. */
function basketStrokes(): TileStroke[] {
  const strokes: TileStroke[] = [];
  for (let y = 0; y < 2; y++)
    for (let x = 0; x < 2; x++)
      for (const offset of [1 / 3, 2 / 3])
        strokes.push(
          (x + y) % 2
            ? [x + offset, y + 0.1, x + offset, y + 0.9]
            : [x + 0.1, y + offset, x + 0.9, y + offset],
        );
  return strokes;
}

// Two regular hexagons per repeat; diagonal edges crossing the seam are split
// exactly at that seam so neighbouring tiles never duplicate an engraving line.
const h = Math.sqrt(3);
const tiles: Record<FillPatternKind, PatternTile> = {
  hatch: { width: 1, height: 1, strokes: [[0, 0.5, 1, 0.5]] },
  crosshatch: {
    width: 1,
    height: 1,
    strokes: [
      [0, 0.5, 1, 0.5],
      [0.5, 0, 0.5, 1],
    ],
  },
  dashed: { width: 1, height: 1, strokes: [[0.15, 0.5, 0.85, 0.5]] },
  staggered: {
    width: 1,
    height: 2,
    strokes: [
      [0.15, 0.5, 0.85, 0.5],
      [0, 1.5, 0.35, 1.5],
      [0.65, 1.5, 1, 1.5],
    ],
  },
  zigzag: {
    width: 1,
    height: 1,
    strokes: [
      [0, 0.75, 0.5, 0.25],
      [0.5, 0.25, 1, 0.75],
    ],
  },
  brick: {
    width: 2,
    height: 2,
    strokes: [
      [0, 0.5, 2, 0.5],
      [0, 1.5, 2, 1.5],
      [0.5, 0.5, 0.5, 1.5],
      [1.5, 0, 1.5, 0.5],
      [1.5, 1.5, 1.5, 2],
    ],
  },
  'basket-weave': { width: 2, height: 2, strokes: basketStrokes() },
  honeycomb: {
    width: 3,
    height: h,
    strokes: [
      [0, h * 0.75, 0.5, h * 0.25],
      [0.5, h * 0.25, 1.5, h * 0.25],
      [1.5, h * 0.25, 2, h * 0.75],
      [2, h * 0.75, 3, h * 0.75],
      [0, h * 0.75, 0.25, h],
      [0.25, 0, 0.5, h * 0.25],
      [2, h * 0.75, 1.75, h],
      [1.75, 0, 1.5, h * 0.25],
    ],
  },
  diamonds: {
    width: 1,
    height: 1,
    strokes: [
      [0.5, 0.12, 0.88, 0.5],
      [0.88, 0.5, 0.5, 0.88],
      [0.5, 0.88, 0.12, 0.5],
      [0.12, 0.5, 0.5, 0.12],
    ],
  },
  crosses: {
    width: 1,
    height: 1,
    strokes: [
      [0.2, 0.5, 0.8, 0.5],
      [0.5, 0.2, 0.5, 0.8],
    ],
  },
};

/** Returns the dimensionless repeat unit; callers scale by spacing in millimetres. */
export function patternTile(kind: FillPatternKind): PatternTile {
  return tiles[kind];
}

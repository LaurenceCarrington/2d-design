// Defines document-space grid tiles and their corresponding snap points in millimetres.
import type { GridAppearance } from '../app/grid-settings';
import type { WorldPoint } from '../rendering/viewport';

/** A repeating SVG tile anchored to the document origin. */
export interface GridTile {
  readonly width: number;
  readonly height: number;
  readonly path: string;
}

/** Returns the line geometry for one tile of a grid at the given physical spacing. */
export function gridTile(
  appearance: GridAppearance,
  spacing: number,
): GridTile {
  if (appearance === 'diagonal') {
    const width = Math.SQRT2 * spacing;
    return {
      width,
      height: width,
      path: `M 0 0 L ${width} ${width} M ${width} 0 L 0 ${width}`,
    };
  }
  if (appearance === 'isometric') {
    const width = Math.sqrt(3) * spacing;
    return {
      width,
      height: spacing,
      path: `M 0 0 L ${width} ${spacing} M ${width} 0 L 0 ${spacing} M 0 0 V ${spacing} M ${width / 2} 0 V ${spacing} M ${width} 0 V ${spacing}`,
    };
  }
  if (appearance === 'triangular') {
    const height = Math.sqrt(3) * spacing;
    return {
      width: spacing,
      height,
      path: `M 0 0 H ${spacing} M 0 ${height / 2} H ${spacing} M 0 ${height} H ${spacing} M 0 0 L ${spacing} ${height} M ${spacing} 0 L 0 ${height}`,
    };
  }
  if (appearance === 'hexagonal') {
    const s = spacing,
      h = Math.sqrt(3) * s;
    return {
      width: 3 * s,
      height: h,
      path: `M 0 0 H ${s} L ${1.5 * s} ${h / 2} L ${s} ${h} H 0 L ${-0.5 * s} ${h / 2} Z M ${s} 0 L ${1.5 * s} ${-h / 2} H ${2.5 * s} L ${3 * s} 0 L ${2.5 * s} ${h / 2} H ${1.5 * s} M ${s} ${h} L ${1.5 * s} ${1.5 * h} H ${2.5 * s} L ${3 * s} ${h} L ${2.5 * s} ${h / 2}`,
    };
  }
  return {
    width: spacing,
    height: spacing,
    path: `M 0 0 H ${spacing} M 0 ${spacing} H ${spacing} M 0 0 V ${spacing} M ${spacing} 0 V ${spacing}`,
  };
}

/** Finds the nearest visible vertex, including staggered rows and negative coordinates. */
export function nearestGridPoint(
  point: WorldPoint,
  appearance: GridAppearance,
  spacing: number,
): WorldPoint {
  if (
    appearance === 'lines' ||
    appearance === 'dots' ||
    appearance === 'crosses' ||
    appearance === 'none'
  )
    return {
      x: Math.round(point.x / spacing) * spacing,
      y: Math.round(point.y / spacing) * spacing,
    };
  const hex = appearance === 'hexagonal';
  const column = hex
    ? 3 * spacing
    : appearance === 'isometric'
      ? Math.sqrt(3) * spacing
      : appearance === 'diagonal'
        ? Math.SQRT2 * spacing
        : spacing;
  const rowHeight =
    hex || appearance === 'triangular'
      ? (Math.sqrt(3) * spacing) / 2
      : appearance === 'isometric'
        ? spacing / 2
        : (Math.SQRT2 * spacing) / 2;
  const row = Math.round(point.y / rowHeight);
  let nearest: WorldPoint | undefined;
  let distance = Infinity;
  for (let y = row - 1; y <= row + 1; y++) {
    const odd = ((y % 2) + 2) % 2 === 1;
    const shifts = hex
      ? odd
        ? [1.5 * spacing, 2.5 * spacing]
        : [0, spacing]
      : [odd ? column / 2 : 0];
    for (const shift of shifts) {
      const x = Math.round((point.x - shift) / column) * column + shift;
      const candidate = { x: x === 0 ? 0 : x, y: y === 0 ? 0 : y * rowHeight };
      const square =
        (candidate.x - point.x) ** 2 + (candidate.y - point.y) ** 2;
      if (square < distance) {
        distance = square;
        nearest = candidate;
      }
    }
  }
  return nearest!;
}

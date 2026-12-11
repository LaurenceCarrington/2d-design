// Checks fixed square-grid snapping in millimetres and screen-space tolerance.
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GRID_SETTINGS,
  validGridSettings,
} from '../src/app/grid-settings';
import { snapToGrid } from '../src/geometry/grid-snap';

const snapping = { ...DEFAULT_GRID_SETTINGS, snapEnabled: true };

describe('square grid snapping', () => {
  it('uses the nearest document point at positive and negative coordinates', () => {
    expect(snapToGrid({ x: 3.3, y: -2.4 }, snapping, 10)).toEqual({
      x: 3,
      y: -2,
    });
    expect(snapToGrid({ x: -3.3, y: 2.4 }, snapping, 10)).toEqual({
      x: -3,
      y: 2,
    });
  });
  it('uses an eight-pixel tolerance, independent of appearance and major interval', () => {
    expect(
      snapToGrid(
        { x: 0.08, y: 0 },
        { ...snapping, appearance: 'none', majorInterval: 3 },
        100,
      ),
    ).toEqual({ x: 0, y: 0 });
    expect(snapToGrid({ x: 0.081, y: 0 }, snapping, 100)).toBeUndefined();
    expect(snapToGrid({ x: 0.4, y: 0 }, snapping, 10)).toEqual({ x: 0, y: 0 });
    expect(
      snapToGrid({ x: 0, y: 0 }, { ...snapping, snapEnabled: false }, 10),
    ).toBeUndefined();
  });
  it('validates settings without rounding physical spacings', () => {
    expect(
      validGridSettings({ ...snapping, spacing: 0.125, majorInterval: 7 }),
    ).toBe(true);
    for (const change of [
      { spacing: 0 },
      { spacing: Infinity },
      { majorInterval: 0 },
      { majorInterval: 2.5 },
      { appearance: 'other' },
    ])
      expect(validGridSettings({ ...snapping, ...change })).toBe(false);
  });
});

describe('additional grid geometries', () => {
  it.each([
    ['crosses', { x: -2, y: 4 }],
    ['diagonal', { x: -Math.SQRT2, y: Math.SQRT2 }],
    ['isometric', { x: -Math.sqrt(3), y: -1 }],
    ['triangular', { x: -1, y: -Math.sqrt(3) }],
    ['hexagonal', { x: -1, y: -Math.sqrt(3) }],
  ] as const)('snaps %s to its displayed vertices', (appearance, point) => {
    const settings = { ...snapping, appearance, spacing: 2 };
    expect(validGridSettings(settings)).toBe(true);
    const hit = snapToGrid(
      { x: point.x + 0.02, y: point.y - 0.02 },
      settings,
      100,
    )!;
    expect(hit.x).toBeCloseTo(point.x, 10);
    expect(hit.y).toBeCloseTo(point.y, 10);
    expect(
      snapToGrid({ x: point.x + 0.09, y: point.y }, settings, 100),
    ).toBeUndefined();
    expect(
      snapToGrid(point, { ...settings, snapEnabled: false }, 10),
    ).toBeUndefined();
  });

  it.each(['diagonal', 'isometric', 'triangular', 'hexagonal'] as const)(
    'finds the nearest %s grid vertex across staggered negative rows',
    (appearance) => {
      const s = 2;
      const stepY =
        appearance === 'hexagonal' || appearance === 'triangular'
          ? (Math.sqrt(3) * s) / 2
          : appearance === 'isometric'
            ? s / 2
            : (Math.SQRT2 * s) / 2;
      const stepX =
        appearance === 'hexagonal'
          ? 3 * s
          : appearance === 'triangular'
            ? s
            : appearance === 'isometric'
              ? Math.sqrt(3) * s
              : Math.SQRT2 * s;
      const vertices = [];
      for (let row = -12; row <= 12; row++) {
        const odd = Math.abs(row % 2) === 1;
        const shifts =
          appearance === 'hexagonal'
            ? odd
              ? [1.5 * s, 2.5 * s]
              : [0, s]
            : [odd ? stepX / 2 : 0];
        for (let column = -12; column <= 12; column++)
          for (const shift of shifts)
            vertices.push({ x: column * stepX + shift, y: row * stepY });
      }
      for (let x = -5; x <= 5; x += 0.37)
        for (let y = -5; y <= 5; y += 0.41) {
          const point = { x, y };
          const expected = Math.min(
            ...vertices.map((vertex) => Math.hypot(x - vertex.x, y - vertex.y)),
          );
          const actual = snapToGrid(
            point,
            { ...snapping, appearance, spacing: s },
            1,
          )!;
          expect(Math.hypot(actual.x - x, actual.y - y)).toBeCloseTo(
            expected,
            10,
          );
        }
    },
  );
});

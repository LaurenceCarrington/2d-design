import { expect, it } from 'vitest';
import { measureShape, hoverHit } from '../src/geometry/hover-measure';
import { generatedPath } from '../src/document/generated-artwork';
import type { RectangleObject } from '../src/document/document';

const rect: RectangleObject = {
  id: 'one',
  layerId: 'cut',
  name: 'Panel',
  type: 'rectangle',
  x: 0,
  y: 0,
  width: 30,
  height: 20,
  rotation: 0,
};
it('measures transformed edges, true inner angles and area', () => {
  const m = measureShape({ ...rect, rotation: 30, mirrored: true, shear: 1 });
  expect(m.area).toBeCloseTo(600);
  expect(m.edges[1].length).toBeCloseTo(20 * Math.SQRT2);
  expect(m.corners.map((c) => Math.round(c.degrees)).sort()).toEqual([
    135, 135, 45, 45,
  ]);
  const notch = generatedPath(
    'Notch',
    'cut',
    [
      [0, 0],
      [10, 0],
      [10, 5],
      [5, 5],
      [5, 10],
      [0, 10],
    ].map(([x, y]) => ({ x, y })),
    true,
  );
  const n = measureShape(notch);
  expect(n.corners[3].degrees).toBeCloseTo(270);
  expect(n.area).toBeCloseTo(75);
  expect(n.length).toBeCloseTo(40);
});
it('picks the smallest interior, prioritises lines and uses pixel tolerance at zoom', () => {
  const inner = { ...rect, id: 'inner', width: 10, height: 10 };
  const line = { ...rect, id: 'line', height: 0, type: 'line' as const, y: 5 };
  expect(hoverHit([inner, rect], { x: 4, y: 4 }, 10)?.measurement.shape).toBe(
    inner,
  );
  expect(hoverHit([line, rect], { x: 6, y: 5.4 }, 10)?.edge?.length).toBe(30);
  expect(hoverHit([line], { x: 6, y: 5.4 }, 20)).toBeUndefined();
});
it('measures an arc separately from the closing chord and keeps curved segments intact', () => {
  const arc = measureShape({
    ...rect,
    type: 'arc',
    width: 20,
    arcStart: 0,
    arcSweep: -180,
    closed: true,
  });
  expect(arc.area).toBeCloseTo(50 * Math.PI);
  expect(arc.length).toBeCloseTo(10 * Math.PI + 20);
  expect(arc.edges[0].length).toBeCloseTo(10 * Math.PI);
  const curve = generatedPath(
    'Curve',
    'cut',
    [
      { x: 0, y: 0, out: { x: 0, y: 10 } },
      { x: 10, y: 0, in: { x: 10, y: 10 } },
      { x: 10, y: 12 },
    ],
    false,
  );
  const path = measureShape(curve);
  expect(path.edges).toHaveLength(2);
  expect(path.edges[0].length).toBeCloseTo(20, 3);
  expect(path.area).toBeUndefined();
});

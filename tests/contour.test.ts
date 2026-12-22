import { beforeAll, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import type { MainModule } from 'clipper2-wasm/dist/clipper2z';
import { generatedPath } from '../src/document/generated-artwork';
import { canContour, contourShapes } from '../src/geometry/contour';

const require = createRequire(import.meta.url);
let clipper: MainModule;
beforeAll(async () => {
  const wasmBinary = readFileSync(
    require.resolve('clipper2-wasm/dist/umd/clipper2z.wasm'),
  );
  clipper = await require('clipper2-wasm')({ wasmBinary });
});

const shape = {
  type: 'rectangle' as const,
  id: 'original',
  layerId: 'cut',
  name: 'Panel',
  rotation: 35,
  x: 5,
  y: 8,
  width: 20,
  height: 10,
};
it('preserves the centre, rotation and layer of an offset rectangle', () => {
  const [result] = contourShapes(shape, 2, false, clipper);
  expect(result).toMatchObject({
    type: 'rectangle',
    layerId: 'cut',
    rotation: 35,
    x: 3,
    y: 6,
    width: 24,
    height: 14,
  });
  expect(result.id).not.toBe(shape.id);
  expect(() => contourShapes(shape, -5, false, clipper)).toThrow(/smaller/);
});
it('retains exact circles and rejects open paths', () => {
  expect(
    contourShapes(
      { ...shape, type: 'circle', width: 10 },
      -1,
      true,
      clipper,
    )[0],
  ).toMatchObject({ type: 'circle', width: 8, height: 8, x: 6, y: 9 });
  expect(canContour({ ...shape, type: 'path', closed: false })).toBe(false);
});
it('splits a narrow bridge into independent closed inset paths', () => {
  const points = [
    [0, 0],
    [10, 0],
    [10, 4],
    [15, 4],
    [15, 0],
    [25, 0],
    [25, 10],
    [15, 10],
    [15, 6],
    [10, 6],
    [10, 10],
    [0, 10],
  ];
  const source = generatedPath(
    'Bridge',
    'cut',
    points.map(([x, y]) => ({ x, y })),
    true,
  );
  const parts = contourShapes(source, -2, false, clipper);
  expect(parts).toHaveLength(2);
  for (const part of parts)
    expect(part).toMatchObject({
      type: 'path',
      closed: true,
      width: 6,
      height: 6,
      layerId: 'cut',
    });
  expect(() => contourShapes(source, -6, false, clipper)).toThrow(/smaller/);
});

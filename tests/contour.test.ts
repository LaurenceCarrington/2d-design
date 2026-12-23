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
function bridge() {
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
  return generatedPath(
    'Bridge',
    'cut',
    points.map(([x, y]) => ({ x, y })),
    true,
  );
}
it('splits a narrow bridge into independent closed inset paths', () => {
  const source = bridge();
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

it('softens corners progressively while preserving straight spans and the zero setting', () => {
  const panel = { ...shape, rotation: 0 };
  expect(contourShapes(panel, 2, false, clipper, 0)[0].type).toBe('rectangle');
  for (const amount of [25, 50, 100]) {
    const [path] = contourShapes(panel, 2, false, clipper, amount);
    expect(path).toMatchObject({
      type: 'path',
      closed: true,
      width: 24,
      height: 14,
      layerId: 'cut',
    });
    expect(path.nodes).toHaveLength(8);
    const top = path
      .nodes!.filter((p) => Math.abs(p.y - 6) < 1e-8)
      .map((p) => p.x)
      .sort((a, b) => a - b);
    expect(top[0]).toBeCloseTo(3 + (2 * amount) / 100);
    expect(top[1]).toBeCloseTo(27 - (2 * amount) / 100);
    expect(path.nodes!.filter((p) => p.out)).toHaveLength(4);
    expect(path.nodes!.filter((p) => p.in)).toHaveLength(4);
  }
  expect(
    contourShapes(
      { ...shape, type: 'circle', width: 10 },
      1,
      true,
      clipper,
      100,
    )[0].type,
  ).toBe('circle');
  expect(() => contourShapes(panel, 1, true, clipper, 101)).toThrow(
    /smoothing/,
  );
});

it('keeps curved outlines closed and finite for dense contours and split insets', () => {
  const source = bridge();
  const parts = contourShapes(source, -2, true, clipper, 80);
  expect(parts).toHaveLength(2);
  for (const path of [
    ...parts,
    ...contourShapes({ ...shape, type: 'ellipse' }, 1, true, clipper, 65),
  ]) {
    expect(path.closed).toBe(true);
    expect(path.nodes!.some((p) => p.in && p.out)).toBe(true);
    expect(
      path.nodes!.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)),
    ).toBe(true);
  }
});

it('surrounds open lines and frames placed images', () => {
  const line = { ...shape, type: 'line' as const, height: 0, rotation: 0 };
  expect(contourShapes(line, 2, false, clipper)[0]).toMatchObject({
    type: 'path',
    closed: true,
    width: 24,
    height: 4,
  });
  expect(() => contourShapes(line, -2, false, clipper)).toThrow(/Outside/);
  expect(
    contourShapes({ ...shape, type: 'image' }, 2, false, clipper)[0],
  ).toMatchObject({ type: 'rectangle', width: 24, height: 14 });
});

it('preserves holes when outlining lettering and detached fills', () => {
  const square = (a: number, b: number) => [
    { x: a, y: a },
    { x: b, y: a },
    { x: b, y: b },
    { x: a, y: b },
  ];
  for (const type of ['text', 'fill-region'] as const) {
    const base = { x: 0, y: 0, width: 20, height: 20 };
    const paths = contourShapes(
      {
        ...shape,
        ...base,
        type,
        rotation: 0,
        basis: base,
        contours: [square(0, 20), square(5, 15)],
      },
      1,
      false,
      clipper,
    );
    expect(paths.map((p) => p.width).sort((a, b) => a - b)).toEqual([8, 22]);
  }
});

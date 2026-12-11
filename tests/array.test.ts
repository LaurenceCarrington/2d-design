// Verifies exact selection spacing, independent fill links and atomic array history.
import { expect, it } from 'vitest';
import { createDocument } from '../src/document/document';
import { selectionBounds } from '../src/geometry/shape-geometry';

it('repeats a transformed selection from its original bounds and remaps each cell’s fill references', () => {
  const doc = createDocument();
  const a = doc.addRectangle({
    x: -7,
    y: 2,
    width: 8,
    height: 12,
    rotation: 30,
  });
  const b = doc.addRectangle({ x: -5, y: 4, width: 2, height: 3, rotation: 8 });
  doc.updateObject(a, {
    ...doc.objects[0],
    fill: { color: '#334455', opacity: 1, exclusions: [b] },
  });
  const originals = [...doc.objects];
  const bounds = selectionBounds(originals);
  const result = doc.createArray([a, b], {
    rows: 2,
    columns: 3,
    horizontalGap: 1.25,
    verticalGap: 3.5,
  });
  expect(result).toHaveProperty('ids.length', 10);
  for (let cell = 1; cell < 6; cell++) {
    const [outer, inner] = doc.objects.slice(cell * 2, cell * 2 + 2);
    expect(outer.fill?.exclusions).toEqual([inner.id]);
    expect(outer.x).toBe(originals[0].x + (cell % 3) * (bounds.width + 1.25));
    expect(inner.y).toBe(
      originals[1].y + Math.floor(cell / 3) * (bounds.height + 3.5),
    );
    expect(outer.rotation).toBe(30);
  }
  const ids = doc.objects.map((o) => o.id);
  expect(new Set(ids).size).toBe(12);
  doc.undo();
  expect(doc.objects).toEqual(originals);
  doc.redo();
  expect(doc.objects.map((o) => o.id)).toEqual(ids);
});

it('rejects invalid counts, excessive arrays and locked selections atomically', () => {
  const doc = createDocument();
  const id = doc.addRectangle({
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    rotation: 0,
  });
  const options = { rows: 1, columns: 2, horizontalGap: 2, verticalGap: 2 };
  for (const columns of [1, 0, 1.5, 10002]) {
    expect(doc.createArray([id], { ...options, columns })).toHaveProperty(
      'error',
    );
  }
  doc.setLayerLocked(doc.activeLayerId, true);
  expect(doc.createArray([id], options)).toHaveProperty('error');
  expect(doc.objects).toHaveLength(1);
  doc.undo();
  expect(doc.canEditLayer(doc.activeLayerId)).toBe(true);
});

it('offsets alternating rows by half the column step including the gap', () => {
  const doc = createDocument();
  const id = doc.addRectangle({ x: 0, y: 0, width: 8, height: 4, rotation: 0 });
  doc.createArray([id], {
    pattern: 'staggered',
    rows: 3,
    columns: 2,
    horizontalGap: 2,
    verticalGap: 1,
  });
  expect(doc.objects.map((o) => [o.x, o.y])).toEqual([
    [0, 0],
    [10, 0],
    [5, 5],
    [15, 5],
    [0, 10],
    [10, 10],
  ]);
});

it('places circular repeats clockwise around the original, preserving orientation', () => {
  const doc = createDocument();
  const id = doc.addRectangle({
    x: 3,
    y: -4,
    width: 10,
    height: 2,
    rotation: 35,
  });
  doc.createArray([id], { pattern: 'circular', positions: 4, radius: 12.5 });
  expect(doc.objects.map((o) => [o.x, o.y, o.rotation])).toEqual([
    [3, -4, 35],
    [15.5, 8.5, 35],
    [3, 21, 35],
    [-9.5, 8.5, 35],
  ]);
  doc.undo();
  expect(doc.objects).toHaveLength(1);
  expect(
    doc.createArray([id], { pattern: 'circular', positions: 5, radius: 0 }),
  ).toHaveProperty('error');
});

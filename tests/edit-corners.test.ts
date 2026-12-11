// Checks simultaneous corner edits against original geometry and shared edge clearance.
import { expect, it } from 'vitest';
import { editCorners } from '../src/geometry/edit-corners';

const square = {
  closed: true,
  nodes: [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
    { x: 0, y: 10 },
  ],
};

for (const action of ['chamfer', 'fillet'] as const) {
  it(`validates the closing edge for ${action} and gives the same result in either selection order`, () => {
    expect(editCorners(square, new Set([0, 3]), action, 5)).toMatchObject({
      error: expect.stringContaining('shared edge'),
    });
    const success = editCorners(square, new Set([0, 3]), action, 4);
    expect(success).toHaveProperty('path.nodes.length', 6);
    expect(success).toEqual(editCorners(square, new Set([3, 0]), action, 4));
  });
  it(`rejects a mixed selection with an open endpoint for ${action}`, () => {
    const open = { ...square, closed: false };
    expect(editCorners(open, new Set([1, 0]), action, 1)).toMatchObject({
      error: expect.stringContaining('Node 1'),
    });
    expect(editCorners(open, new Set([1, 2]), action, 1)).toHaveProperty(
      'path.nodes.length',
      6,
    );
  });
}

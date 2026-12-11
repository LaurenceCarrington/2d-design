// Verifies interpolating spline geometry, grouped history and editable project round trips.
import { expect, it } from 'vitest';
import { createDocument } from '../src/document/document';
import { splineGeometry } from '../src/geometry/spline';
import { serializeProject, parseProject } from '../src/io/project-json';

it('passes through every fit point with aligned controls across uneven spans', () => {
  const a = { x: -4.6, y: 1.22 },
    b = { x: 0, y: 3 },
    c = { x: 23, y: -6 };
  const shape = splineGeometry([a, b, b, c])!;
  expect(shape.nodes.map(({ x, y }) => ({ x, y }))).toEqual([a, b, c]);
  const middle = shape.nodes[1];
  const u = middle.in!,
    v = middle.out!;
  expect((b.x - u.x) * (v.y - b.y) - (b.y - u.y) * (v.x - b.x)).toBeCloseTo(
    0,
    12,
  );
  expect(v.y).not.toBe(b.y);
  expect(splineGeometry([a, a])).toBeUndefined();
  expect(splineGeometry([a, b])!.nodes).toEqual([a, b]);
});

it('records one editable path on the active layer, with controls intact on reopening', () => {
  const doc = createDocument();
  const id = doc.addSpline([
    { x: 0, y: 0 },
    { x: 2, y: 5 },
    { x: 10, y: -2 },
  ]);
  const saved = parseProject(serializeProject(doc, 'Curve')).objects[0];
  expect(saved).toEqual(doc.objects[0]);
  expect(saved).toMatchObject({
    id,
    name: 'Spline 1',
    type: 'path',
    closed: false,
    layerId: doc.activeLayerId,
  });
  doc.undo();
  expect(doc.objects).toHaveLength(0);
  doc.redo();
  expect(doc.objects[0]).toEqual(saved);
});

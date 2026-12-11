// Verifies exact editable paths, Bézier subdivision, history, persistence and exports.
import { describe, expect, it } from 'vitest';
import { createDocument } from '../src/document/document';
import {
  cubicAt,
  editablePath,
  insertNode,
  moveControl,
  moveNode,
  moveNodes,
  removeNode,
  removeNodes,
  withEditablePath,
} from '../src/geometry/node-edit';
import {
  shapeBounds,
  shapeWorldPoint,
  pathSegments,
} from '../src/geometry/shape-geometry';
import { parseProject, serializeProject } from '../src/io/project-json';
import { exportSvg, snapshotForExport } from '../src/io/export-svg';
import { exportDxf } from '../src/io/export-dxf';
import { exportPdf } from '../src/io/export-pdf';
import { previewContour } from '../src/geometry/preview-contours';

describe('node editing geometry', () => {
  it('converts a transformed rectangle into a closed exact path only after editing', () => {
    const doc = createDocument();
    const id = doc.addRectangle({
      x: 10.25,
      y: -2.5,
      width: 12,
      height: 8,
      rotation: 33,
      shear: 0.2,
    });
    const before = doc.objects[0],
      path = editablePath(before)!;
    expect(before.type).toBe('rectangle');
    expect(path.closed).toBe(true);
    expect(path.nodes).toHaveLength(4);
    const world = shapeWorldPoint(before, { x: before.x, y: before.y });
    expect(path.nodes[0].x).toBeCloseTo(world.x, 12);
    const target = { x: path.nodes[0].x + 2.2, y: path.nodes[0].y - 3.4 };
    doc.updateObject(id, withEditablePath(before, moveNode(path, 0, target)));
    expect(doc.objects[0].id).toBe(id);
    expect(editablePath(doc.objects[0])!.nodes[0].x).toBeCloseTo(target.x, 12);
    doc.undo();
    expect(doc.objects[0].type).toBe('rectangle');
    doc.redo();
    expect(doc.objects[0].type).toBe('path');
    const initialBounds = shapeBounds(doc.objects[0]);
    doc.updateRectangle(id, { ...doc.objects[0], x: doc.objects[0].x + 5 });
    expect(shapeBounds(doc.objects[0]).x).toBeCloseTo(initialBounds.x + 5, 12);
    doc.undo();
    const json = serializeProject(doc, 'Test');
    expect(JSON.parse(json).version).toBe(11);
    const restored = createDocument(parseProject(json));
    expect(editablePath(restored.objects[0])!.nodes[0].x).toBeCloseTo(
      target.x,
      12,
    );
    const snapshot = snapshotForExport(restored);
    expect(exportSvg(snapshot)).toContain(' Z');
    expect(exportDxf(snapshot)).toContain('SPLINE');
    expect(exportPdf(snapshot)).toContain(' h\n'.trim());
    expect(previewContour(restored.objects[0], 'cut').closed).toBe(true);
  });
  it('splits a cubic exactly and keeps controls editable', () => {
    const doc = createDocument();
    doc.addShape('heart', {
      x: 10,
      y: 20,
      width: 30,
      height: 20,
      rotation: 25,
    });
    const original = doc.objects[0],
      path = editablePath(original)!,
      a = path.nodes[0],
      b = path.nodes[1],
      t = 0.37;
    const expected = cubicAt([a, a.out!, b.in!, b], t),
      split = insertNode(path, 0, t);
    expect(split.nodes).toHaveLength(path.nodes.length + 1);
    expect(split.nodes[1].x).toBeCloseTo(expected.x, 12);
    expect(split.nodes[1].y).toBeCloseTo(expected.y, 12);
    const edited = withEditablePath(original, split);
    const seg = pathSegments(edited);
    for (const u of [0, 0.2, 0.7, 1]) {
      const before = cubicAt([a, a.out!, b.in!, b], u * t);
      const after = shapeWorldPoint(edited, cubicAt(seg[0].curve, u));
      expect(after.x).toBeCloseTo(before.x, 10);
      expect(after.y).toBeCloseTo(before.y, 10);
    }
    const moved = moveControl(split, 1, 'in', { x: 99, y: 88 });
    expect(moved.nodes[1].in).toEqual({ x: 99, y: 88 });
    expect(shapeBounds(edited).width).toBeGreaterThan(0);
  });
  it('keeps open paths open and refuses invalid node removals', () => {
    const doc = createDocument();
    doc.addPolyline([
      { x: 0, y: 0 },
      { x: 5, y: 4 },
      { x: 10, y: 0 },
    ]);
    const p = editablePath(doc.objects[0])!;
    expect(p.closed).toBe(false);
    expect(removeNode(p, 1)!.nodes).toHaveLength(2);
    expect(removeNode(removeNode(p, 1)!, 0)).toBeUndefined();
    const next = withEditablePath(doc.objects[0], insertNode(p, 0, 0.5));
    expect(next.closed).toBe(false);
    expect(previewContour(next, 'cut').closed).toBe(false);
    expect(editablePath({ ...doc.objects[0], type: 'circle' })).toBeUndefined();
  });
});

it('moves selected anchors and their controls together and safely deletes multiple nodes', () => {
  const path = {
    closed: true,
    nodes: [
      { x: 0, y: 0, in: { x: -1, y: 0 }, out: { x: 1, y: 0 } },
      { x: 4, y: 0, in: { x: 3, y: 0 }, out: { x: 5, y: 0 } },
      { x: 6, y: 3 },
      { x: 4, y: 6 },
      { x: 0, y: 6 },
    ],
  };
  const moved = moveNodes(path, new Set([0, 1]), { x: 2.5, y: -3 });
  expect(moved.nodes[0]).toEqual({
    x: 2.5,
    y: -3,
    in: { x: 1.5, y: -3 },
    out: { x: 3.5, y: -3 },
  });
  expect(moved.nodes[1]).toEqual({
    x: 6.5,
    y: -3,
    in: { x: 5.5, y: -3 },
    out: { x: 7.5, y: -3 },
  });
  expect(moved.nodes.slice(2)).toEqual(path.nodes.slice(2));
  expect(path.nodes[0].x).toBe(0);
  expect(removeNodes(path, new Set([0, 1]))!.nodes).toEqual(
    path.nodes.slice(2),
  );
  expect(removeNodes(path, new Set([0, 1, 2]))).toBeUndefined();
  expect(
    removeNodes({ ...path, closed: false }, new Set([0, 1, 2]))!.nodes,
  ).toHaveLength(2);
  expect(
    removeNodes({ ...path, closed: false }, new Set([0, 1, 2, 3])),
  ).toBeUndefined();
});

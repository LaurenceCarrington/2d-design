// Verifies node-type constraints and exact selected-segment operations.
import { expect, it } from 'vitest';
import { createDocument } from '../src/document/document';
import {
  editablePath,
  insertNode,
  moveControl,
  moveNodes,
  withEditablePath,
  cubicAt,
  type EditablePath,
} from '../src/geometry/node-edit';
import {
  reversePath,
  selectedSegments,
  setNodeKind,
  straightenSegments,
  splitPathAtNode,
  canChamferNode,
  chamferNode,
} from '../src/geometry/node-actions';
import { parseProject, serializeProject } from '../src/io/project-json';

/** Returns distance between two document-space points in millimetres. */
function distance(
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

it('keeps smooth and symmetric handle constraints when editing, moving and saving', () => {
  const doc = createDocument();
  const id = doc.addPolyline([
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 20, y: 8 },
  ]);
  const original = doc.objects[0];
  const initial = editablePath(original)!;
  const smooth = setNodeKind(initial, new Set([1]), 'smooth');
  expect(smooth.nodes[1].kind).toBe('smooth');
  expect(smooth.nodes[1].in).toBeDefined();
  expect(smooth.nodes[1].out).toBeDefined();
  const beforeLength = distance(smooth.nodes[1], smooth.nodes[1].in!);
  const moved = moveControl(smooth, 1, 'out', { x: 10, y: 6 });
  expect(moved.nodes[1].in!.x).toBeCloseTo(10, 10);
  expect(moved.nodes[1].in!.y).toBeCloseTo(-beforeLength, 10);
  const symmetric = setNodeKind(moved, new Set([1]), 'symmetric');
  const constrained = moveControl(symmetric, 1, 'out', { x: 14, y: 3 });
  expect(constrained.nodes[1].in).toEqual({ x: 6, y: -3 });
  const translated = moveNodes(constrained, new Set([1]), { x: 2, y: 4 });
  expect(translated.nodes[1].kind).toBe('symmetric');
  doc.updateObject(id, withEditablePath(original, translated));
  const serialized = serializeProject(doc, 'Node kinds');
  expect(JSON.parse(serialized).version).toBe(21);
  const restored = createDocument(parseProject(serialized));
  expect(editablePath(restored.objects[0])!.nodes[1].kind).toBe('symmetric');
  const corner = setNodeKind(translated, new Set([1]), 'corner');
  expect(corner.nodes[1].kind).toBeUndefined();
  expect(corner.nodes[1].in).toBeUndefined();
  expect(corner.nodes[1].out).toBeUndefined();
  const independent = moveControl(corner, 1, 'out', { x: 30, y: 30 });
  expect(independent.nodes[1].in).toEqual(corner.nodes[1].in);
  expect(() =>
    parseProject(serialized.replace('"version": 21', '"version": 20')),
  ).toThrow();
});

it('makes selected nodes sharp while leaving other nodes and controls unchanged', () => {
  const path: EditablePath = {
    closed: false,
    nodes: [
      { x: 0, y: 0, out: { x: 2, y: 3 } },
      { x: 6, y: 2, in: { x: 4, y: 3 }, out: { x: 8, y: 1 } },
      { x: 12, y: 0, in: { x: 10, y: 1 }, kind: 'smooth' },
    ],
  };
  const corner = setNodeKind(path, new Set([0, 2]), 'corner');
  expect(corner.nodes).toEqual([
    { x: 0, y: 0 },
    path.nodes[1],
    { x: 12, y: 0 },
  ]);
  expect(path.nodes[0].out).toEqual({ x: 2, y: 3 });
});

it('retains exact curves and relaxes symmetric handles when subdividing', () => {
  const path: EditablePath = {
    closed: false,
    nodes: [
      {
        x: 0,
        y: 0,
        in: { x: -2, y: 0 },
        out: { x: 2, y: 0 },
        kind: 'symmetric',
      },
      {
        x: 8,
        y: 4,
        in: { x: 6, y: 4 },
        out: { x: 10, y: 4 },
        kind: 'symmetric',
      },
    ],
  };
  const split = insertNode(path, 0, 0.4);
  expect(split.nodes[0].kind).toBe('smooth');
  expect(split.nodes[2].kind).toBe('smooth');
  const original = [
    path.nodes[0],
    path.nodes[0].out!,
    path.nodes[1].in!,
    path.nodes[1],
  ];
  const first = [
    split.nodes[0],
    split.nodes[0].out!,
    split.nodes[1].in!,
    split.nodes[1],
  ];
  const second = [
    split.nodes[1],
    split.nodes[1].out!,
    split.nodes[2].in!,
    split.nodes[2],
  ];
  for (const t of [0, 0.2, 0.7, 1]) {
    const expectedFirst = cubicAt(original, 0.4 * t);
    const expectedSecond = cubicAt(original, 0.4 + 0.6 * t);
    expect(distance(cubicAt(first, t), expectedFirst)).toBeLessThan(1e-10);
    expect(distance(cubicAt(second, t), expectedSecond)).toBeLessThan(1e-10);
  }
});

it('straightens only selected segments and reverses paths without changing their curves', () => {
  const path: EditablePath = {
    closed: false,
    nodes: [
      { x: 0, y: 0, out: { x: 2, y: 4 } },
      { x: 8, y: 0, in: { x: 6, y: 4 }, out: { x: 9, y: -2 } },
      { x: 12, y: 0, in: { x: 11, y: -2 } },
    ],
  };
  expect(selectedSegments(path, new Set([0, 1]))).toEqual([0]);
  const straight = straightenSegments(path, new Set([0, 1]));
  expect(straight.nodes[0].out).toBeUndefined();
  expect(straight.nodes[1].in).toBeUndefined();
  expect(straight.nodes[1].out).toEqual(path.nodes[1].out);
  expect(straight.nodes[2].in).toEqual(path.nodes[2].in);
  const reversed = reversePath(path);
  const before = [
    path.nodes[0],
    path.nodes[0].out!,
    path.nodes[1].in!,
    path.nodes[1],
  ];
  const after = [
    reversed.nodes[1],
    reversed.nodes[1].out!,
    reversed.nodes[2].in!,
    reversed.nodes[2],
  ];
  for (const t of [0, 0.2, 0.5, 1]) {
    const a = cubicAt(before, t),
      b = cubicAt(after, 1 - t);
    expect(a.x).toBeCloseTo(b.x, 10);
    expect(a.y).toBeCloseTo(b.y, 10);
  }
});

it('splits open and closed paths without changing their Bézier segments', () => {
  const path = {
    closed: false,
    nodes: [
      { x: 0, y: 0, out: { x: 2, y: 3 } },
      { x: 8, y: 4, in: { x: 6, y: 4 }, out: { x: 10, y: 4 } },
      { x: 15, y: 1, in: { x: 13, y: 2 } },
    ],
  };
  const pieces = splitPathAtNode(path, 1)!;
  expect(pieces).toHaveLength(2);
  expect(pieces[0].nodes[1].in).toEqual(path.nodes[1].in);
  expect(pieces[0].nodes[1].out).toBeUndefined();
  expect(pieces[1].nodes[0].in).toBeUndefined();
  expect(pieces[1].nodes[0].out).toEqual(path.nodes[1].out);
  expect(splitPathAtNode(path, 0)).toBeUndefined();
  const closed = splitPathAtNode({ ...path, closed: true }, 1)![0];
  expect(closed.closed).toBe(false);
  expect(closed.nodes).toHaveLength(4);
  expect(closed.nodes[0].out).toEqual(path.nodes[1].out);
  expect(closed.nodes.at(-1)?.in).toEqual(path.nodes[1].in);
});

it('chamfers a corner by an exact setback, rejecting curved or oversized corners', () => {
  const path = {
    closed: false,
    nodes: [
      { x: -5, y: 0 },
      { x: 0, y: 0 },
      { x: 0, y: 8 },
    ],
  };
  expect(canChamferNode(path, 1)).toBe(true);
  expect(chamferNode(path, 1, 2)!.nodes).toEqual([
    { x: -5, y: 0 },
    { x: -2, y: 0 },
    { x: 0, y: 2 },
    { x: 0, y: 8 },
  ]);
  expect(chamferNode(path, 1, 5)).toBeUndefined();
  expect(
    chamferNode(
      {
        ...path,
        nodes: [
          path.nodes[0],
          { ...path.nodes[1], out: { x: 1, y: 1 } },
          path.nodes[2],
        ],
      },
      1,
      2,
    ),
  ).toBeUndefined();
});

it('splits a document path into independent objects as one undoable edit', () => {
  const document = createDocument();
  const id = document.addPolyline([
    { x: 0, y: 0 },
    { x: 5, y: 2 },
    { x: 10, y: 0 },
  ]);
  const original = document.objects[0];
  const parts = splitPathAtNode(editablePath(original)!, 1)!;
  expect(
    document.splitObject(
      id,
      parts.map((part) => withEditablePath(original, part)),
    ),
  ).toBe(true);
  expect(document.objects).toHaveLength(2);
  expect(document.objects[0].id).toBe(id);
  expect(document.objects[1].id).not.toBe(id);
  expect(
    document.objects.every((object) => object.layerId === original.layerId),
  ).toBe(true);
  expect(parseProject(serializeProject(document, 'Split')).objects).toEqual(
    document.objects,
  );
  document.undo();
  expect(document.objects).toEqual([original]);
  document.redo();
  expect(document.objects).toHaveLength(2);
});

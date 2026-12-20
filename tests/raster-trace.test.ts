// Checks conversion of fitted tracer commands into exact millimetre paths.
import { describe, expect, it } from 'vitest';
import {
  commandsToNodes,
  tracedObjects,
} from '../src/geometry/raster-trace/trace';
import { traceBinaryImage } from '../src/geometry/raster-trace/auto-tracer';
import { traceCenterlines } from '../src/geometry/raster-trace/centerline-tracer';
import { createDocument } from '../src/document/document';
import { parseProject, serializeProject } from '../src/io/project-json';

/** A closed fitted path whose final cubic returns to the first node. */
const nodes = commandsToNodes([
  { type: 'move', point: { x: 0, y: 0 } },
  {
    type: 'cubic',
    control1: { x: 2, y: 0 },
    control2: { x: 8, y: 0 },
    point: { x: 10, y: 0 },
  },
  { type: 'line', point: { x: 10, y: 10 } },
  {
    type: 'cubic',
    control1: { x: 5, y: 10 },
    control2: { x: 0, y: 5 },
    point: { x: 0, y: 0 },
  },
  { type: 'close' },
]);

describe('raster trace conversion', () => {
  it('preserves cubic handles including the closing segment', () => {
    expect(nodes).toHaveLength(3);
    expect(nodes[0]).toEqual({
      x: 0,
      y: 0,
      in: { x: 0, y: 5 },
      out: { x: 2, y: 0 },
    });
    expect(nodes[1].in).toEqual({ x: 8, y: 0 });
  });
  it('inserts scaled paths in one undoable operation', () => {
    const document = createDocument();
    const objects = tracedObjects(
      {
        paths: [{ nodes, closed: true }],
        width: 10,
        height: 10,
        preview: {} as ImageData,
      },
      0.5,
      { x: 20, y: 30 },
      document.activeLayerId,
    );
    const ids = document.pasteObjects(objects, 0);
    expect(ids).toHaveLength(1);
    expect(document.objects[0].nodes?.[0]).toEqual({
      x: 17.5,
      y: 27.5,
      in: { x: 17.5, y: 30 },
      out: { x: 18.5, y: 27.5 },
    });
    document.undo();
    expect(document.objects).toHaveLength(0);
    document.redo();
    expect(document.objects).toHaveLength(1);
  });
});

it('creates independent objects for every traced contour', () => {
  const document = createDocument();
  const objects = tracedObjects(
    {
      paths: [
        { nodes, closed: true },
        {
          nodes: nodes.map((node) => ({ ...node, x: node.x + 20 })),
          closed: true,
        },
        {
          nodes: nodes.map((node) => ({ ...node, x: node.x + 40 })),
          closed: true,
        },
      ],
      width: 50,
      height: 10,
      preview: {} as ImageData,
    },
    0.5,
    { x: 20, y: 30 },
    document.activeLayerId,
  );
  const ids = document.pasteObjects(objects, 0);
  expect(ids).toHaveLength(3);
  expect(new Set(ids).size).toBe(3);
  expect(new Set(document.objects.map((object) => object.id)).size).toBe(3);
  document.undo();
  expect(document.objects).toHaveLength(0);
  document.redo();
  expect(new Set(document.objects.map((object) => object.id)).size).toBe(3);
  expect(
    parseProject(serializeProject(document, 'Trace')).objects,
  ).toHaveLength(3);
});

it('allocates distinct pasted IDs even for ambiguous source IDs', () => {
  const document = createDocument();
  const objects = tracedObjects(
    {
      paths: [
        { nodes, closed: true },
        { nodes, closed: true },
      ],
      width: 10,
      height: 10,
      preview: {} as ImageData,
    },
    1,
    { x: 0, y: 0 },
    document.activeLayerId,
  );
  const ids = document.pasteObjects(
    objects.map((object) => ({ ...object, id: '' })),
    0,
  );
  expect(new Set(ids).size).toBe(2);
  expect(
    parseProject(serializeProject(document, 'Trace')).objects,
  ).toHaveLength(2);
});

it('rejects an incomplete trace and reports the full number of paths in either mode', () => {
  const mask = new Uint8Array(16 * 14);
  for (let y = 1; y <= 12; y++)
    for (const x of [1, 9]) mask.fill(1, y * 16 + x, y * 16 + x + 3);
  for (const trace of [traceBinaryImage, traceCenterlines]) {
    expect(() => trace(mask, 16, 14, { maximumPaths: 1 })).toThrow(
      '2 paths (limit 1)',
    );
    expect(() => trace(mask, 16, 14, { maximumPaths: 2 })).not.toThrow();
  }
});

// Checks exact line deletion, path splitting, hit testing and undoable persistence.
import { describe, expect, it } from 'vitest';
import { createDocument, objectsInPaintOrder } from '../src/document/document';
import {
  findLineDeleteHit,
  remainingLinePaths,
  straightOutline,
} from '../src/geometry/line-delete';
import { shapeVertices, shapeWorldPoint } from '../src/geometry/shape-geometry';
import { findDissectSection } from '../src/geometry/dissect';
import { generatedPath } from '../src/document/generated-artwork';
import { lineFromPoints } from '../src/geometry/line-geometry';
import { parseProject, serializeProject } from '../src/io/project-json';
import { exportSvg, snapshotForExport } from '../src/io/export-svg';
import { exportDxf } from '../src/io/export-dxf';

/** Converts an object's local open-path vertices to its actual millimetre positions. */
function worldVertices(object: Parameters<typeof shapeVertices>[0]) {
  return shapeVertices(object).map((point) => shapeWorldPoint(object, point));
}

describe('line deletion', () => {
  it('removes one side of a rotated and sheared rectangle without changing its remaining edges', () => {
    const doc = createDocument();
    const layerId = doc.addLayer();
    const id = doc.addRectangle({
      x: 10.125,
      y: -20.25,
      width: 40.75,
      height: 31.5,
      rotation: 37,
      shear: 0.25,
    });
    const original = { ...doc.objects[0] };
    const outline = straightOutline(original)!;
    const edge = 1;
    const [start, end] = [outline.points[edge], outline.points[(edge + 1) % 4]];
    const hit = findLineDeleteHit(
      doc.objects,
      { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 },
      0.01,
    );
    expect(hit?.segment).toBe(edge);
    const expected = remainingLinePaths(original, edge)![0];
    expect(doc.deleteLineSegment(id, edge)).toBe(true);
    expect(doc.objects).toHaveLength(1);
    const result = doc.objects[0];
    expect(result).toMatchObject({
      id,
      layerId,
      name: original.name,
      type: 'polyline',
    });
    expect(worldVertices(result)).toEqual(expected);
    const parsed = parseProject(serializeProject(doc, 'Cut'));
    expect(parsed.objects).toEqual(doc.objects);
    const svg = exportSvg(snapshotForExport(doc));
    expect(svg).toContain('<path d="M ');
    expect(svg).not.toContain(' Z"');
    const dxf = exportDxf(snapshotForExport(doc));
    expect(dxf).toContain('LWPOLYLINE');
    doc.undo();
    expect(doc.objects).toEqual([original]);
    doc.redo();
    expect(doc.objects).toEqual(parsed.objects);
  });
  it('splits a polyline without losing its layer, precision, ID or undo history', () => {
    const doc = createDocument();
    const points = [
      { x: 1.125, y: 2.25 },
      { x: 10.75, y: 2.25 },
      { x: 20.5, y: 7.125 },
      { x: 30.125, y: 9.75 },
    ];
    const id = doc.addPolyline(points);
    expect(doc.deleteLineSegment(id, 1)).toBe(true);
    expect(doc.objects).toHaveLength(2);
    expect(doc.objects[0].id).toBe(id);
    expect(doc.objects[1].id).not.toBe(id);
    expect(doc.objects[0].layerId).toBe(doc.objects[1].layerId);
    expect(worldVertices(doc.objects[0])).toEqual(points.slice(0, 2));
    expect(worldVertices(doc.objects[1])).toEqual(points.slice(2));
    const saved = parseProject(serializeProject(doc, 'Split'));
    expect(saved.objects).toEqual(doc.objects);
    doc.undo();
    expect(doc.objects).toHaveLength(1);
    expect(worldVertices(doc.objects[0])).toEqual(points);
    doc.redo();
    expect(doc.objects).toEqual(saved.objects);
  });
  it('uses topmost hits and the supplied world tolerance for straight segments', () => {
    const doc = createDocument();
    const bounds = lineFromPoints({ x: 0, y: 0 }, { x: 50, y: 0 }, false);
    doc.addShape('line', bounds);
    const top = doc.addShape('line', bounds);
    expect(
      findLineDeleteHit(objectsInPaintOrder(doc), { x: 25, y: 0.4 }, 0.5)
        ?.object.id,
    ).toBe(top);
    expect(
      findLineDeleteHit(objectsInPaintOrder(doc), { x: 25, y: 0.6 }, 0.5),
    ).toBeUndefined();
    expect(doc.deleteLineSegment(top, 0)).toBe(true);
    expect(doc.objects).toHaveLength(1);
    doc.undo();
    expect(doc.objects).toHaveLength(2);
  });
  it('treats an arc or closed ellipse as one exact contour and respects locked layers', () => {
    const doc = createDocument();
    const id = doc.addShape('circle', {
      x: 10,
      y: 20,
      width: 40,
      height: 40,
      rotation: 0,
    });
    const hit = findLineDeleteHit(doc.objects, { x: 30, y: 20 }, 0.1);
    expect(hit?.segment).toBeNull();
    doc.setLayerLocked(doc.activeLayerId, true);
    expect(doc.deleteLineSegment(id, null)).toBe(false);
    doc.setLayerLocked(doc.activeLayerId, false);
    expect(doc.deleteLineSegment(id, null)).toBe(true);
    expect(doc.objects).toHaveLength(0);
    doc.undo();
    expect(doc.objects[0].id).toBe(id);
  });
});

it('ignores independent fills when picking outline segments', () => {
  const doc = createDocument();
  const bounds = { x: 0, y: 0, width: 40, height: 20, rotation: 0 };
  const id = doc.addRectangle(bounds);
  doc.addFillRegion(
    bounds,
    [
      [
        { x: 0, y: 0 },
        { x: 40, y: 0 },
        { x: 40, y: 20 },
        { x: 0, y: 20 },
      ],
    ],
    { color: '#000000', opacity: 1 },
    doc.activeLayerId,
  );
  expect(
    findLineDeleteHit(doc.objects, { x: 35, y: 14.33 }, 0.01),
  ).toBeUndefined();
  expect(
    findDissectSection(doc.objects, doc.objects, { x: 40, y: 10 }, 0.01)?.object
      .id,
  ).toBe(id);
});

it('deletes only the hovered line or Bézier from a mixed path', () => {
  const doc = createDocument();
  const original = generatedPath(
    'Mixed',
    doc.activeLayerId,
    [
      { x: 0, y: 0 },
      { x: 100, y: 0, out: { x: 100, y: 20 } },
      { x: 120, y: 20, in: { x: 120, y: 0 } },
    ],
    false,
  );
  doc.insertGeneratedArtwork({ objects: [original], layers: [] });
  const first = findLineDeleteHit(doc.objects, { x: 20, y: 0 }, 0.01)!;
  expect(first.segment).toBe(0);
  expect(doc.deleteLineSegment(original.id, first.segment)).toBe(true);
  expect(doc.objects[0].nodes).toEqual(original.nodes!.slice(1));
  doc.undo();
  const second = findLineDeleteHit(doc.objects, { x: 110, y: 10 }, 0.01)!;
  expect(second.segment).toBe(1);
  expect(doc.deleteLineSegment(original.id, second.segment)).toBe(true);
  expect(doc.objects[0].nodes).toEqual([
    { x: 0, y: 0 },
    { x: 100, y: 0 },
  ]);
});

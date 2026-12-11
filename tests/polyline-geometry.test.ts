// Verifies editable polyline geometry, hit testing, transforms, and persistence.
import { describe, expect, it } from 'vitest';
import { createDocument } from '../src/document/document';
import {
  findShapeAtPoint,
  shapeBounds,
  shapePath,
  shapeVertices,
} from '../src/geometry/shape-geometry';
import {
  rectangleCentre,
  rotatePoint,
  scaleGroup,
} from '../src/geometry/rectangle-transform';
import type { RectangleObject } from '../src/document/document';
import { parseProject, serializeProject } from '../src/io/project-json';

describe('polyline geometry', () => {
  it('retains original millimetre vertices, draws an open path, and hit-tests only its segments', () => {
    const doc = createDocument();
    const points = [
      { x: 10.123456789, y: 20.123456789 },
      { x: 60.5, y: 20.1 },
      { x: 60.5, y: 70.25 },
    ];
    const id = doc.addPolyline(points);
    expect(doc.objects[0].vertices).toEqual(points);
    expect(shapeVertices(doc.objects[0])).toEqual(points);
    expect(shapePath(doc.objects[0]).endsWith('Z')).toBe(false);
    expect(findShapeAtPoint(doc.objects, { x: 60.5, y: 45 }, 0.1)?.id).toBe(id);
    expect(findShapeAtPoint(doc.objects, { x: 35, y: 45 }, 1)).toBeUndefined();
    doc.undo();
    expect(doc.objects).toHaveLength(0);
    doc.redo();
    expect(doc.objects[0].id).toBe(id);
  });
  it('scales around a fixed anchor without changing original vertices', () => {
    const doc = createDocument();
    const points = [
      { x: 10, y: 20 },
      { x: 60, y: 20 },
      { x: 60, y: 70 },
    ];
    doc.addPolyline(points);
    const object = doc.objects[0],
      frame = shapeBounds(object);
    const start = { x: frame.x + frame.width, y: frame.y + frame.height };
    const transformed = scaleGroup([object], frame, 4, start, {
      x: 110,
      y: 120,
    })[0];
    doc.updateRectangle(object.id, transformed);
    expect(doc.objects[0].vertices).toEqual(points);
    expect(shapeVertices(doc.objects[0])).toEqual([
      { x: 10, y: 20 },
      { x: 110, y: 20 },
      { x: 110, y: 120 },
    ]);
  });
  it('preserves every rotated vertex during non-uniform scaling', () => {
    const doc = createDocument();
    doc.addPolyline([
      { x: 10, y: 20 },
      { x: 60, y: 20 },
      { x: 60, y: 70 },
    ]);
    doc.updateRectangle(doc.objects[0].id, { ...doc.objects[0], rotation: 35 });
    const original = doc.objects[0],
      frame = shapeBounds(original);
    /** Maps local primitive vertices through the stored affine frame. */
    function worldPoints(shape: RectangleObject) {
      const centre = rectangleCentre(shape);
      return shapeVertices(shape).map((p) =>
        rotatePoint(
          { x: p.x + (shape.shear ?? 0) * (p.y - centre.y), y: p.y },
          centre,
          shape.rotation,
        ),
      );
    }
    const before = worldPoints(original);
    const corner = { x: frame.x + frame.width, y: frame.y + frame.height };
    const after = scaleGroup([original], frame, 4, corner, {
      x: frame.x + frame.width * 1.7,
      y: frame.y + frame.height * 0.6,
    })[0];
    doc.updateRectangle(original.id, after);
    worldPoints(doc.objects[0]).forEach((p, index) => {
      expect(p.x).toBeCloseTo(frame.x + (before[index].x - frame.x) * 1.7, 10);
      expect(p.y).toBeCloseTo(frame.y + (before[index].y - frame.y) * 0.6, 10);
    });
    expect(doc.objects[0].vertices).toEqual(original.vertices);
  });
  it('round-trips open polylines including horizontal paths and rejects degenerate points', () => {
    const doc = createDocument();
    expect(() => doc.addPolyline([{ x: 1, y: 2 }])).toThrow();
    expect(() =>
      doc.addPolyline([
        { x: 1, y: 2 },
        { x: 1, y: 2 },
      ]),
    ).toThrow();
    doc.addPolyline([
      { x: 1, y: 2 },
      { x: 20, y: 2 },
      { x: 40, y: 2 },
    ]);
    const parsed = parseProject(serializeProject(doc, 'Polyline'));
    expect(parsed.version).toBe(10);
    expect(parsed.objects).toEqual(doc.objects);
    expect(shapeBounds(parsed.objects[0]).height).toBe(0);
  });
});

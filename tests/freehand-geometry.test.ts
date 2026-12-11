// Checks freehand sample preservation, transforms, and project compatibility.
import { describe, expect, it } from 'vitest';
import { createDocument } from '../src/document/document';
import {
  findShapeAtPoint,
  shapeBounds,
  shapePath,
  shapeVertices,
} from '../src/geometry/shape-geometry';
import { scaleGroup } from '../src/geometry/rectangle-transform';
import { parseProject, serializeProject } from '../src/io/project-json';

describe('freehand geometry', () => {
  it('preserves unsmoothed samples as an open selectable and undoable stroke', () => {
    const doc = createDocument();
    const samples = [
      { x: 10.123456789, y: 20.234567891 },
      { x: 32.2, y: 25.4 },
      { x: 65.4, y: 70.6 },
    ];
    const id = doc.addFreehand(samples);
    expect(doc.objects[0]).toMatchObject({
      id,
      type: 'freehand',
      name: 'Free hand 1',
      vertices: samples,
    });
    expect(shapeVertices(doc.objects[0])).toEqual(samples);
    expect(shapePath(doc.objects[0]).endsWith('Z')).toBe(false);
    expect(findShapeAtPoint(doc.objects, samples[1], 0.01)?.id).toBe(id);
    doc.undo();
    expect(doc.objects).toHaveLength(0);
    doc.redo();
    expect(doc.objects[0].id).toBe(id);
  });
  it('retains original samples through an affine resize and project round trip', () => {
    const doc = createDocument();
    const samples = [
      { x: 10, y: 20 },
      { x: 60, y: 25 },
      { x: 40, y: 70 },
    ];
    doc.addFreehand(samples);
    const original = doc.objects[0],
      frame = shapeBounds(original);
    const end = { x: frame.x + frame.width, y: frame.y + frame.height };
    doc.updateRectangle(
      original.id,
      scaleGroup([original], frame, 4, end, { x: 110, y: 120 })[0],
    );
    expect(doc.objects[0].vertices).toEqual(samples);
    expect(shapeVertices(doc.objects[0])).toEqual([
      { x: 10, y: 20 },
      { x: 110, y: 30 },
      { x: 70, y: 120 },
    ]);
    const loaded = parseProject(serializeProject(doc, 'Stroke'));
    expect(loaded.version).toBe(10);
    expect(loaded.objects).toEqual(doc.objects);
  });
  it('handles long strokes without expanding every sample into function arguments', () => {
    const doc = createDocument();
    const samples = Array.from({ length: 140_000 }, (_, i) => ({
      x: i / 10,
      y: i % 2,
    }));
    doc.addFreehand(samples);
    expect(shapeBounds(doc.objects[0])).toMatchObject({
      x: 0,
      y: 0,
      width: 13_999.9,
      height: 1,
    });
  });
});

// Checks atomic object transfers between layers without modifying geometry.
import { describe, expect, it } from 'vitest';
import { createDocument, DEFAULT_LAYER_ID } from '../src/document/document';
import { parseProject, serializeProject } from '../src/io/project-json';

describe('moving objects between layers', () => {
  it('moves a multi-selection together as one undoable edit and preserves geometry', () => {
    const doc = createDocument();
    const first = doc.addRectangle({
      x: 1.23456789,
      y: -5,
      width: 20,
      height: 30,
      rotation: 37,
      shear: 0.2,
    });
    const second = doc.addPolyline([
      { x: 5.123456789, y: 9 },
      { x: 20, y: 25 },
      { x: 25, y: 10 },
    ]);
    const target = doc.addLayer();
    const before = doc.objects.map((object) => ({ ...object }));
    expect(doc.moveObjectsToLayer([first, second], target)).toBe(true);
    expect(doc.objects).toEqual(
      before.map((object) => ({ ...object, layerId: target })),
    );
    const parsed = parseProject(serializeProject(doc, 'Transferred'));
    expect(parsed.objects).toEqual(doc.objects);
    doc.undo();
    expect(doc.objects).toEqual(before);
    doc.redo();
    expect(doc.objects.every((object) => object.layerId === target)).toBe(true);
  });
  it('rejects hidden, locked, missing and unchanged transfers without modifying history', () => {
    const doc = createDocument();
    const id = doc.addRectangle({
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      rotation: 0,
    });
    const target = doc.addLayer();
    doc.setLayerLocked(target, true);
    const original = { ...doc.objects[0] };
    expect(doc.moveObjectsToLayer([id], target)).toBe(false);
    doc.setLayerLocked(target, false);
    doc.setLayerVisible(target, false);
    expect(doc.moveObjectsToLayer([id], target)).toBe(false);
    doc.setLayerVisible(target, true);
    expect(doc.moveObjectsToLayer([id, 'missing'], target)).toBe(false);
    expect(doc.moveObjectsToLayer([id], DEFAULT_LAYER_ID)).toBe(false);
    expect(doc.objects[0]).toEqual(original);
    doc.setLayerLocked(DEFAULT_LAYER_ID, true);
    expect(doc.moveObjectsToLayer([id], target)).toBe(false);
    expect(doc.objects[0]).toEqual(original);
  });
  it('moves selected objects from multiple layers without disturbing unselected ones', () => {
    const doc = createDocument();
    const a = doc.addRectangle({
      x: 1,
      y: 2,
      width: 3,
      height: 4,
      rotation: 0,
    });
    const untouched = doc.addRectangle({
      x: 10,
      y: 20,
      width: 30,
      height: 40,
      rotation: 0,
    });
    const middle = doc.addLayer();
    const b = doc.addRectangle({
      x: 50,
      y: 60,
      width: 70,
      height: 80,
      rotation: 0,
    });
    const target = doc.addLayer();
    expect(doc.moveObjectsToLayer([a, b], target)).toBe(true);
    expect(doc.objects.find((object) => object.id === a)?.layerId).toBe(target);
    expect(doc.objects.find((object) => object.id === b)?.layerId).toBe(target);
    expect(doc.objects.find((object) => object.id === untouched)?.layerId).toBe(
      DEFAULT_LAYER_ID,
    );
    doc.undo();
    expect(doc.objects.find((object) => object.id === b)?.layerId).toBe(middle);
    expect(doc.objects.find((object) => object.id === a)?.layerId).toBe(
      DEFAULT_LAYER_ID,
    );
  });
});

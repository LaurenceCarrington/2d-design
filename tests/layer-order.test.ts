// Verifies front-to-back reordering, history, and saved document order.
import { expect, it } from 'vitest';
import { createDocument, objectsInPaintOrder } from '../src/document/document';
import { parseProject, serializeProject } from '../src/io/project-json';

it('reorders layers without changing ownership, and preserves the order through history and save', () => {
  const doc = createDocument();
  const back = doc.addRectangle({
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    rotation: 0,
  });
  const topLayer = doc.addLayer();
  const front = doc.addRectangle({
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    rotation: 0,
  });
  expect(objectsInPaintOrder(doc).map((item) => item.id)).toEqual([
    back,
    front,
  ]);
  expect(doc.moveLayer('layer-1', topLayer, 'before')).toBe(true);
  expect(objectsInPaintOrder(doc).map((item) => item.id)).toEqual([
    front,
    back,
  ]);
  expect(doc.objects.find((item) => item.id === back)?.layerId).toBe('layer-1');
  expect(
    parseProject(serializeProject(doc, 'Layers')).layers.map(
      (layer) => layer.id,
    ),
  ).toEqual(['layer-1', topLayer]);
  doc.undo();
  expect(doc.layers.map((layer) => layer.id)).toEqual([topLayer, 'layer-1']);
  doc.redo();
  expect(doc.layers.map((layer) => layer.id)).toEqual(['layer-1', topLayer]);
  doc.setLayerLocked('layer-1', true);
  expect(doc.moveLayer('layer-1', topLayer, 'after')).toBe(false);
});

it('moves same-layer objects as a stable group without moving other layers', () => {
  const doc = createDocument();
  const bounds = { x: 0, y: 0, width: 10, height: 10, rotation: 0 };
  const a = doc.addRectangle(bounds),
    b = doc.addRectangle(bounds),
    c = doc.addRectangle(bounds),
    d = doc.addRectangle(bounds);
  const otherLayer = doc.addLayer();
  const other = doc.addRectangle(bounds);
  expect(doc.moveObjectsInLayer([a, b], d, 'before')).toBe(true);
  expect(objectsInPaintOrder(doc).map((item) => item.id)).toEqual([
    c,
    d,
    a,
    b,
    other,
  ]);
  expect(doc.objects.find((item) => item.id === other)?.layerId).toBe(
    otherLayer,
  );
  const saved = parseProject(serializeProject(doc, 'Order'));
  expect(
    objectsInPaintOrder(createDocument(saved)).map((item) => item.id),
  ).toEqual([c, d, a, b, other]);
  doc.undo();
  expect(objectsInPaintOrder(doc).map((item) => item.id)).toEqual([
    a,
    b,
    c,
    d,
    other,
  ]);
  doc.redo();
  expect(objectsInPaintOrder(doc).map((item) => item.id)).toEqual([
    c,
    d,
    a,
    b,
    other,
  ]);
  expect(doc.moveObjectsInLayer([a, other], c, 'after')).toBe(false);
  doc.setLayerLocked('layer-1', true);
  expect(doc.moveObjectsInLayer([a], c, 'after')).toBe(false);
});

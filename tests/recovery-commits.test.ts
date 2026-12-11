// Checks that recovery observers see completed edits rather than live previews.
import { expect, test } from 'vitest';
import { createDocument } from '../src/document/document';

test('publishes committed changes, undo, and layer changes without drag previews', () => {
  const document = createDocument();
  let changes = 0;
  const unsubscribe = document.subscribeCommitted(() => {
    changes++;
  });
  const id = document.addRectangle({
    x: 10,
    y: 20,
    width: 30,
    height: 40,
    rotation: 0,
  });
  expect(changes).toBe(1);
  const original = document.objects[0];
  document.updateRectangle(id, { ...original, x: 15 }, false);
  document.updateRectangle(id, { ...original, x: 20 }, false);
  expect(changes).toBe(1);
  document.updateRectangle(id, original, false);
  expect(changes).toBe(1);
  document.updateRectangle(id, { ...original, x: 25 }, false);
  document.commitRectangle(id, original);
  expect(changes).toBe(2);
  document.undo();
  expect(changes).toBe(3);
  const layer = document.addLayer();
  expect(changes).toBe(4);
  document.setActiveLayer('layer-1');
  expect(changes).toBe(5);
  document.setActiveLayer(layer);
  expect(changes).toBe(6);
  unsubscribe();
  document.undo();
  expect(changes).toBe(6);
});

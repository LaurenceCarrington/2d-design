// Verifies atomic object pasting and preservation of exact shape geometry.
import { describe, expect, it } from 'vitest';
import { createDocument } from '../src/document/document';
import { shapeVertices } from '../src/geometry/shape-geometry';

describe('document paste', () => {
  it('duplicates mixed geometry with new identities and one history entry', () => {
    const document = createDocument();
    document.addShape(
      'star',
      { x: 1.234, y: 3.456, width: 20, height: 30, rotation: 27, shear: 0.2 },
      7,
    );
    document.addArc(
      { x: 10, y: 20, width: 30, height: 30, rotation: 37 },
      15,
      120,
    );
    document.addPolyline([
      { x: 1, y: 2 },
      { x: 4, y: 9 },
      { x: 13, y: 5 },
    ]);
    const originals = [...document.objects];
    const copiedIds = document.pasteObjects(originals, 5);
    expect(copiedIds).toHaveLength(3);
    const copies = document.objects.slice(3);
    for (const [index, copy] of copies.entries()) {
      const original = originals[index];
      expect(copy.id).not.toBe(original.id);
      expect(copy.x).toBe(original.x + 5);
      expect(copy.y).toBe(original.y + 5);
      expect(copy.width).toBe(original.width);
      expect(copy.height).toBe(original.height);
      expect(copy.rotation).toBe(original.rotation);
      expect(copy.shear).toBe(original.shear);
      expect(copy.count).toBe(original.count);
      expect(copy.arcStart).toBe(original.arcStart);
      expect(copy.arcSweep).toBe(original.arcSweep);
      expect(copy.layerId).toBe(original.layerId);
    }
    expect(shapeVertices(copies[2])).toEqual(
      shapeVertices(originals[2]).map(({ x, y }) => ({ x: x + 5, y: y + 5 })),
    );
    document.undo();
    expect(document.objects).toHaveLength(3);
    document.redo();
    expect(document.objects.map((object) => object.id).slice(3)).toEqual(
      copiedIds,
    );
  });

  it('rejects a paste into hidden or locked layers without changing history', () => {
    const document = createDocument();
    document.addRectangle({ x: 10, y: 20, width: 30, height: 40, rotation: 0 });
    const original = document.objects[0];
    document.setLayerLocked(original.layerId, true);
    expect(document.pasteObjects([original], 5)).toEqual([]);
    expect(document.objects).toHaveLength(1);
    document.undo();
    expect(document.canEditLayer(original.layerId)).toBe(true);
    expect(document.objects).toHaveLength(1);
  });

  it('assigns unique names to a large pasted selection and reuses names after undo', () => {
    const seed = {
      activeLayerId: 'layer-1',
      layers: [{ id: 'layer-1', name: 'Layer 1' }],
      objects: Array.from({ length: 10000 }, (_, index) => ({
        id: `shape-${index}`,
        layerId: 'layer-1',
        name: `Rectangle ${index + 1}`,
        type: 'rectangle' as const,
        x: index,
        y: 0,
        width: 1,
        height: 1,
        rotation: 0,
      })),
    };
    const document = createDocument(seed);
    const copies = document.pasteObjects(document.objects.slice(), 5);
    expect(copies).toHaveLength(10000);
    expect(new Set(document.objects.map((object) => object.name)).size).toBe(
      20000,
    );
    expect(document.objects.at(-1)?.name).toBe('Rectangle 20000');
    document.undo();
    const next = document.addRectangle({
      x: 0,
      y: 0,
      width: 2,
      height: 2,
      rotation: 0,
    });
    expect(document.objects.find((object) => object.id === next)?.name).toBe(
      'Rectangle 10001',
    );
  });
});

// Checks layer visibility, edit locking, deletion, history, and project persistence.
import { describe, expect, it } from 'vitest';
import {
  createDocument,
  DEFAULT_LAYER_ID,
  layerType,
  objectsInPaintOrder,
} from '../src/document/document';
import { parseProject, serializeProject } from '../src/io/project-json';
import { previewContours } from '../src/geometry/preview-contours';

/** Adds a rectangle to exercise layer changes. */
function makeDocument() {
  const doc = createDocument();
  const id = doc.addRectangle({
    x: 10,
    y: 20,
    width: 30,
    height: 40,
    rotation: 0,
  });
  return { doc, id };
}

describe('layer controls', () => {
  it('defaults new and replacement layers to Artwork and round-trips version 10', () => {
    const doc = createDocument();
    expect(layerType(doc.layers[0])).toBe('artwork');
    const second = doc.addLayer();
    expect(layerType(doc.layers.find((layer) => layer.id === second)!)).toBe(
      'artwork',
    );
    const saved = parseProject(serializeProject(doc, 'Artwork'));
    expect(saved.version).toBe(10);
    expect(saved.layers.every((layer) => layer.type === 'artwork')).toBe(true);
    expect(createDocument(saved).layers).toEqual(doc.layers);
    doc.deleteLayer(second);
    doc.deleteLayer(DEFAULT_LAYER_ID);
    expect(layerType(doc.layers[0])).toBe('artwork');
    doc.undo();
    expect(layerType(doc.layers[0])).toBe('artwork');
  });
  it('preserves omitted legacy layer types as Cut and excludes Artwork from fabrication', () => {
    const old = {
      format: '2d-design',
      version: 1,
      name: 'Old',
      unit: 'mm',
      activeLayerId: DEFAULT_LAYER_ID,
      layers: [{ id: DEFAULT_LAYER_ID, name: 'Layer 1' }],
      objects: [],
    };
    const legacy = createDocument(parseProject(JSON.stringify(old)));
    expect(layerType(legacy.layers[0])).toBe('cut');
    legacy.addRectangle({ x: 0, y: 0, width: 10, height: 10, rotation: 0 });
    expect(previewContours(legacy)).toHaveLength(1);
    const artwork = legacy.addLayer();
    legacy.addRectangle({ x: 20, y: 20, width: 10, height: 10, rotation: 0 });
    expect(previewContours(legacy)).toHaveLength(1);
    expect(
      layerType(legacy.layers.find((layer) => layer.id === artwork)!),
    ).toBe('artwork');
    const saved = parseProject(serializeProject(legacy, 'Mixed'));
    expect(saved.version).toBe(10);
    const reopened = createDocument(saved);
    expect(
      layerType(
        reopened.layers.find((layer) => layer.id === DEFAULT_LAYER_ID)!,
      ),
    ).toBe('cut');
    expect(previewContours(reopened)).toHaveLength(1);
    expect(() =>
      parseProject(
        JSON.stringify({
          ...old,
          version: 9,
          layers: [{ id: DEFAULT_LAYER_ID, name: 'Layer 1', type: 'artwork' }],
        }),
      ),
    ).toThrow();
  });
  it('commits layer properties together and round-trips them as version 9', () => {
    const { doc, id } = makeDocument();
    doc.updateLayerProperties(DEFAULT_LAYER_ID, {
      name: ' Engraving ',
      type: 'engrave',
      color: '#AABBCC',
    });
    expect(doc.layers[0]).toEqual({
      id: DEFAULT_LAYER_ID,
      name: 'Engraving',
      type: 'engrave',
      color: '#aabbcc',
    });
    expect(doc.objects[0].id).toBe(id);
    const parsed = parseProject(serializeProject(doc, 'Part'));
    expect(parsed.version).toBe(9);
    expect(parsed.layers).toEqual(doc.layers);
    expect(createDocument(parsed).layers).toEqual(doc.layers);
    doc.undo();
    expect(doc.layers[0]).toEqual({
      id: DEFAULT_LAYER_ID,
      name: 'Layer 1',
      type: 'artwork',
    });
    doc.redo();
    expect(doc.layers[0]).toEqual(parsed.layers[0]);
    const invalid = JSON.parse(serializeProject(doc, 'Part'));
    invalid.layers[0].color = 'red';
    expect(() => parseProject(JSON.stringify(invalid))).toThrow();
    invalid.layers[0].color = '#aabbcc';
    invalid.layers[0].type = 'unsupported';
    expect(() => parseProject(JSON.stringify(invalid))).toThrow();
  });
  it('hides and locks a layer without changing its objects or allowing edits', () => {
    const { doc, id } = makeDocument();
    doc.setLayerVisible(DEFAULT_LAYER_ID, false);
    expect(doc.isLayerVisible(DEFAULT_LAYER_ID)).toBe(false);
    expect(doc.canEditLayer(DEFAULT_LAYER_ID)).toBe(false);
    const before = { ...doc.objects[0] };
    doc.updateRectangle(id, { ...before, x: 999 });
    expect(doc.objects[0]).toEqual(before);
    expect(() => doc.addRectangle(before)).toThrow();
    doc.undo();
    expect(doc.isLayerVisible(DEFAULT_LAYER_ID)).toBe(true);
    doc.setLayerLocked(DEFAULT_LAYER_ID, true);
    expect(doc.canEditLayer(DEFAULT_LAYER_ID)).toBe(false);
    doc.removeObject(id);
    expect(doc.objects).toHaveLength(1);
    doc.deleteLayer(DEFAULT_LAYER_ID);
    expect(doc.objects).toHaveLength(1);
    doc.undo();
    expect(doc.canEditLayer(DEFAULT_LAYER_ID)).toBe(true);
  });
  it('deletes a layer and its objects as one reversible change with a new empty layer', () => {
    const { doc, id } = makeDocument();
    doc.renameLayer(DEFAULT_LAYER_ID, 'Cut lines');
    doc.deleteLayer(DEFAULT_LAYER_ID);
    expect(doc.objects).toHaveLength(0);
    const replacement = doc.activeLayerId;
    expect(replacement).not.toBe(DEFAULT_LAYER_ID);
    expect(doc.layers).toEqual([
      { id: replacement, name: 'Layer 1', type: 'artwork' },
    ]);
    doc.undo();
    expect(doc.layers).toEqual([
      { id: DEFAULT_LAYER_ID, name: 'Cut lines', type: 'artwork' },
    ]);
    expect(doc.objects[0].id).toBe(id);
    doc.redo();
    expect(doc.activeLayerId).toBe(replacement);
    const next = doc.addRectangle({
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      rotation: 0,
    });
    expect(doc.objects.find((object) => object.id === next)?.layerId).toBe(
      replacement,
    );
  });
  it('round-trips hidden, locked, and replacement artwork-layer state', () => {
    const { doc } = makeDocument();
    doc.setLayerVisible(DEFAULT_LAYER_ID, false);
    doc.setLayerLocked(DEFAULT_LAYER_ID, true);
    const parsed = parseProject(serializeProject(doc, 'Part'));
    expect(parsed.version).toBe(10);
    expect(parsed.layers).toEqual([
      {
        id: DEFAULT_LAYER_ID,
        name: 'Layer 1',
        type: 'artwork',
        visible: false,
        locked: true,
      },
    ]);
    const loaded = createDocument(parsed);
    expect(loaded.canEditLayer(DEFAULT_LAYER_ID)).toBe(false);
    expect(loaded.isLayerVisible(DEFAULT_LAYER_ID)).toBe(false);
    loaded.setLayerLocked(DEFAULT_LAYER_ID, false);
    loaded.deleteLayer(DEFAULT_LAYER_ID);
    const replacement = parseProject(serializeProject(loaded, 'Part'));
    expect(replacement.activeLayerId).toBe(loaded.activeLayerId);
    expect(replacement.layers[0].id).not.toBe(DEFAULT_LAYER_ID);
  });

  it('preserves freehand and polyline geometry with artwork layer state', () => {
    const doc = createDocument();
    doc.addPolyline([
      { x: 1, y: 2 },
      { x: 3, y: 4 },
    ]);
    doc.addFreehand([
      { x: 5, y: 6 },
      { x: 7, y: 8 },
    ]);
    doc.setLayerLocked(DEFAULT_LAYER_ID, true);
    const parsed = parseProject(serializeProject(doc, 'Paths'));
    expect(parsed.version).toBe(10);
    expect(parsed.objects).toEqual(doc.objects);
    expect(parsed.layers[0].locked).toBe(true);
  });
});

describe('multiple layers', () => {
  it('creates an active topmost layer and assigns new objects to the selected layer', () => {
    const doc = createDocument();
    const bottom = doc.addRectangle({
      x: 0,
      y: 0,
      width: 30,
      height: 30,
      rotation: 0,
    });
    const upper = doc.addLayer();
    expect(doc.activeLayerId).toBe(upper);
    expect(doc.layers.map((layer) => layer.name)).toEqual([
      'Layer 2',
      'Layer 1',
    ]);
    const top = doc.addRectangle({
      x: 0,
      y: 0,
      width: 30,
      height: 30,
      rotation: 0,
    });
    doc.setActiveLayer(DEFAULT_LAYER_ID);
    const laterBottom = doc.addRectangle({
      x: 0,
      y: 0,
      width: 30,
      height: 30,
      rotation: 0,
    });
    expect(doc.objects.find((object) => object.id === bottom)?.layerId).toBe(
      DEFAULT_LAYER_ID,
    );
    expect(doc.objects.find((object) => object.id === top)?.layerId).toBe(
      upper,
    );
    expect(objectsInPaintOrder(doc).map((object) => object.id)).toEqual([
      bottom,
      laterBottom,
      top,
    ]);
  });
  it('isolates layer controls and restores the deleted active layer with undo', () => {
    const doc = createDocument();
    const first = doc.addRectangle({
      x: 1,
      y: 2,
      width: 3,
      height: 4,
      rotation: 0,
    });
    const upper = doc.addLayer();
    const second = doc.addRectangle({
      x: 8,
      y: 9,
      width: 10,
      height: 11,
      rotation: 0,
    });
    doc.setLayerVisible(DEFAULT_LAYER_ID, false);
    expect(doc.canEditLayer(DEFAULT_LAYER_ID)).toBe(false);
    expect(doc.canEditLayer(upper)).toBe(true);
    doc.deleteLayer(upper);
    expect(doc.activeLayerId).toBe(DEFAULT_LAYER_ID);
    expect(doc.objects.map((object) => object.id)).toEqual([first]);
    doc.undo();
    expect(doc.activeLayerId).toBe(upper);
    expect(doc.objects.map((object) => object.id)).toEqual([first, second]);
    doc.redo();
    expect(doc.objects.map((object) => object.id)).toEqual([first]);
  });
  it('round-trips ordered layers, flags, active layer and object ownership', () => {
    const doc = createDocument();
    const id = doc.addLayer();
    doc.addRectangle({ x: 3, y: 5, width: 8, height: 13, rotation: 0 });
    doc.setLayerVisible(DEFAULT_LAYER_ID, false);
    const parsed = parseProject(serializeProject(doc, 'Multiple'));
    expect(parsed.version).toBe(10);
    expect(parsed.activeLayerId).toBe(id);
    expect(parsed.layers).toEqual(doc.layers);
    expect(parsed.objects).toEqual(doc.objects);
    const malformed = JSON.parse(serializeProject(doc, 'Multiple'));
    malformed.layers.push({ ...malformed.layers[0] });
    expect(() => parseProject(JSON.stringify(malformed))).toThrow();
    malformed.layers.pop();
    malformed.objects[0].layerId = 'missing';
    expect(() => parseProject(JSON.stringify(malformed))).toThrow();
  });
});

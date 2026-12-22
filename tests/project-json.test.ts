// Checks that JSON project snapshots retain precise document data.
import { describe, expect, it } from 'vitest';
import { createDocument, layerType } from '../src/document/document';
import { parseProject, serializeProject } from '../src/io/project-json';

describe('JSON project serialization', () => {
  it('saves an empty millimetre document with its default layer', () => {
    const design = createDocument();
    expect(JSON.parse(serializeProject(design, 'Untitled 1'))).toEqual({
      format: '2d-design',
      version: 10,
      name: 'Untitled 1',
      unit: 'mm',
      activeLayerId: 'layer-1',
      layers: [{ id: 'layer-1', name: 'Layer 1', type: 'artwork' }],
      objects: [],
    });
  });

  it('preserves full-precision rectangle geometry, identity, and layer names', () => {
    const design = createDocument();
    design.renameLayer('layer-1', 'Cut lines');
    const bounds = {
      x: 0.12345678901234566,
      y: -4.000000000000001,
      width: 25.98765432109876,
      height: 8.25,
      rotation: 37.125,
      shear: -0.175,
    };
    const id = design.addRectangle(bounds);
    const snapshot = JSON.parse(serializeProject(design, 'Part'));
    expect(snapshot.layers).toEqual([
      { id: 'layer-1', name: 'Cut lines', type: 'artwork' },
    ]);
    expect(snapshot.objects).toEqual([
      {
        id,
        type: 'rectangle',
        layerId: 'layer-1',
        name: 'Rectangle 1',
        ...bounds,
      },
    ]);
    expect(snapshot.objects[0].x).toBe(bounds.x);
    expect(design.objects[0]).toMatchObject(bounds);
    expect(snapshot).not.toHaveProperty('viewport');
    expect(snapshot).not.toHaveProperty('selection');
    expect(snapshot).not.toHaveProperty('history');
  });
});

describe('JSON project loading', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9])(
    'continues reading and writing legacy project version %i',
    (version) => {
      const doc = createDocument({
        activeLayerId: 'layer-1',
        layers: [{ id: 'layer-1', name: 'Layer 1' }],
        objects: [],
      });
      const bounds = { x: 1, y: 2, width: 20, height: 10, rotation: 0 };
      if (version === 1) doc.addRectangle(bounds);
      if (version === 2) doc.addShape('ellipse', bounds);
      if (version === 3) doc.addShape('line', { ...bounds, height: 0 });
      if (version === 4)
        doc.addPolyline([
          { x: 1, y: 2 },
          { x: 5, y: 8 },
        ]);
      if (version === 5)
        doc.addFreehand([
          { x: 1, y: 2 },
          { x: 5, y: 8 },
        ]);
      if (version === 6) doc.setLayerLocked('layer-1', true);
      if (version === 7) {
        const id = doc.addLayer();
        doc.updateLayerProperties(id, {
          name: 'Layer 2',
          type: 'cut',
          color: '#303030',
        });
      }
      if (version === 8) doc.addArc(bounds, 0, 90);
      if (version === 9)
        doc.updateLayerProperties('layer-1', {
          name: 'Layer 1',
          type: 'engrave',
          color: '#303030',
        });
      const parsed = parseProject(serializeProject(doc, 'Legacy'));
      expect(parsed.version).toBe(version);
      expect(createDocument(parsed).layers).toEqual(doc.layers);
      expect(
        layerType(parsed.layers.find((layer) => layer.id === 'layer-1')!),
      ).toBe(version === 9 ? 'engrave' : 'cut');
    },
  );
  it('round-trips geometry and starts a separate document with fresh history', () => {
    const original = createDocument();
    original.renameLayer('layer-1', 'Cut lines');
    const bounds = {
      x: 0.12345678901234566,
      y: -4.000000000000001,
      width: 25.98765432109876,
      height: 8.25,
      rotation: 37.125,
      shear: -0.175,
    };
    const id = original.addRectangle(bounds);
    const parsed = parseProject(serializeProject(original, 'Part'));
    const opened = createDocument(parsed);
    expect(opened.layers).toEqual([
      { id: 'layer-1', name: 'Cut lines', type: 'artwork' },
    ]);
    expect(opened.objects).toEqual([
      {
        id,
        type: 'rectangle',
        layerId: 'layer-1',
        name: 'Rectangle 1',
        ...bounds,
      },
    ]);
    expect(opened.canUndo()).toBe(false);
    expect(opened.canRedo()).toBe(false);
    opened.addRectangle({ x: 1, y: 2, width: 3, height: 4, rotation: 0 });
    expect(opened.objects[1].name).toBe('Rectangle 2');
    opened.undo();
    expect(opened.objects).toHaveLength(1);
    expect(original.objects).toHaveLength(1);
  });

  it('rejects malformed JSON, unknown formats, and unsupported versions', () => {
    expect(() => parseProject('{')).toThrow('not valid JSON');
    expect(() => parseProject('{}')).toThrow('not a 2D Design project');
    expect(() => parseProject('{"format":"2d-design","version":32}')).toThrow(
      'version is not supported',
    );
  });

  it('rejects invalid geometry, duplicate IDs, missing layers, and unsupported data', () => {
    const design = createDocument();
    design.addRectangle({ x: 10, y: 20, width: 30, height: 40, rotation: 0 });
    const valid = JSON.parse(serializeProject(design, 'Part'));
    const invalid = [
      { ...valid, unit: 'px' },
      { ...valid, layers: [] },
      { ...valid, activeLayerId: 'missing' },
      { ...valid, objects: [{ ...valid.objects[0], width: 0 }] },
      { ...valid, objects: [{ ...valid.objects[0], y: '20' }] },
      { ...valid, objects: [{ ...valid.objects[0], layerId: 'missing' }] },
      { ...valid, objects: [valid.objects[0], valid.objects[0]] },
      { ...valid, objects: [{ ...valid.objects[0], type: 'unknown' }] },
      { ...valid, objects: [{ ...valid.objects[0], futureField: true }] },
      { ...valid, unsupported: true },
    ];
    for (const project of invalid)
      expect(() => parseProject(JSON.stringify(project))).toThrow();
    expect(() =>
      parseProject(
        serializeProject(design, 'Part').replace('"x": 10', '"x": 1e400'),
      ),
    ).toThrow();
  });
});

it('rejects arrays that coerce to valid layer, shape or stroke names', () => {
  const doc = createDocument();
  const id = doc.addRectangle({
    x: 0,
    y: 0,
    width: 40,
    height: 20,
    rotation: 0,
  });
  doc.updateObject(id, {
    ...doc.objects[0],
    stroke: { width: 2, pattern: 'solid' },
  });
  const saved = serializeProject(doc, 'Check types');
  const project = JSON.parse(saved);
  project.layers[0].type = ['engrave'];
  expect(() => parseProject(JSON.stringify(project))).toThrow(/layers/);
  project.layers[0].type = 'engrave';
  project.objects[0].type = ['rectangle'];
  expect(() => parseProject(JSON.stringify(project))).toThrow(/Object 1/);
  project.objects[0].type = 'rectangle';
  project.objects[0].stroke.pattern = ['solid'];
  expect(() => parseProject(JSON.stringify(project))).toThrow(/Object 1/);
});

it('round-trips engraving strokes without a bundled font ID at version 13', () => {
  const doc = createDocument();
  const nodes = [
    { x: 0, y: 0 },
    { x: 3, y: 0 },
    { x: 3, y: 3 },
  ];
  doc.addText(
    { x: 0, y: 0, width: 3, height: 3, rotation: 0 },
    'L',
    10,
    [nodes],
    undefined,
    [{ closed: false, nodes }],
  );
  const saved = parseProject(serializeProject(doc, 'Letter'));
  expect(saved.version).toBe(13);
  expect(
    parseProject(serializeProject(createDocument(saved), 'Letter')),
  ).toEqual(saved);
});

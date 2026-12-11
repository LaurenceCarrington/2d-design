// Checks Vectora-style font layout, engraving strokes and atomic path conversion.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as opentype from 'opentype.js';
import paper from 'paper';
import { createDocument } from '../src/document/document';
import { outlineText } from '../src/geometry/text-outline';
import { textStrokes } from '../src/geometry/text-strokes';
import { shapePath } from '../src/geometry/shape-geometry';
import { shapeWorldPoint } from '../src/geometry/shape-geometry';
import { serializeProject, parseProject } from '../src/io/project-json';
import { exportDxf } from '../src/io/export-dxf';
import { snapshotForExport } from '../src/io/export-svg';

/** Loads an unchanged bundled face from the repository. */
function font(file: string) {
  const data = readFileSync(`public/fonts/${file}`);
  return opentype.parse(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
  );
}

describe('Vectora text geometry', () => {
  it('lays out each bundled outline font with its original glyphs', () => {
    for (const file of [
      'Lato-Regular.ttf',
      'PTSerif-Regular.ttf',
      'SpaceMono-Regular.ttf',
      'FreeMono.ttf',
      'Inter-Regular.ttf',
      'JetBrainsMono-Regular.ttf',
      'Oswald-Regular.ttf',
      'montserrat-regular.ttf',
      'BebasNeue-Regular.ttf',
      'AllertaStencil-Regular.ttf',
      'SairaStencilOne-Regular.ttf',
    ]) {
      const outline = outlineText(font(file), 'Hello 2D', 0, 0, 10);
      expect(outline?.contours.length, file).toBeGreaterThan(0);
    }
  });
  it.each([
    ['HersheySans1-Display.ttf', 'HersheySans1.json', 'hershey'],
    [
      'ReliefSingleLineOutline-Regular.otf',
      'ReliefSingleLineSVG-Regular.json',
      'relief-single-line',
    ],
  ])(
    'keeps %s engraving strokes open through project save and conversion',
    (file, source, id) => {
      const face = font(file);
      const strokes = JSON.parse(
        readFileSync(`public/fonts/${source}`, 'utf8'),
      );
      const outline = outlineText(face, 'ABC', 10, 20, 10)!;
      const lines = textStrokes(face, strokes, paper, 'ABC', 10, 20, 10);
      expect(lines.length).toBeGreaterThan(0);
      expect(lines.some((line) => !line.closed)).toBe(true);
      const doc = createDocument();
      const textId = doc.addText(
        outline.bounds,
        'ABC',
        10,
        outline.contours,
        id,
        lines,
      );
      const encoded = serializeProject(doc, 'Text');
      const loaded = parseProject(encoded);
      expect(loaded.objects[0].strokePaths).toEqual(lines);
      expect(exportDxf(snapshotForExport(doc))).toContain('SPLINE');
      const ids = doc.convertTextToPaths([textId]);
      expect(ids).toHaveLength(lines.length);
      expect(doc.objects.every((object) => object.type === 'path')).toBe(true);
      expect(doc.objects.some((object) => !object.closed)).toBe(true);
      doc.undo();
      expect(doc.objects[0].type).toBe('text');
      expect(doc.objects[0].id).toBe(textId);
      doc.redo();
      expect(doc.objects.map((object) => object.id)).toEqual(ids);
    },
  );
  it('converts closed glyph contours without changing their geometry', () => {
    const outline = outlineText(font('Lato-Regular.ttf'), 'O', 10, 20, 10)!;
    const doc = createDocument();
    const id = doc.addText(outline.bounds, 'O', 10, outline.contours, 'lato');
    const original = shapePath(doc.objects[0]);
    const ids = doc.convertTextToPaths([id]);
    expect(ids).toHaveLength(2);
    expect(doc.objects.map(shapePath).join(' ')).toBe(original);
    expect(
      doc.objects.every(
        (object) => object.closed && object.layerId === 'layer-1',
      ),
    ).toBe(true);
    doc.undo();
    expect(doc.objects[0].id).toBe(id);
    expect(doc.objects[0].type).toBe('text');
  });
  it('preserves affine glyph geometry and other selected objects through conversion', () => {
    const outline = outlineText(font('Lato-Regular.ttf'), 'O', 10, 20, 10)!;
    const doc = createDocument();
    const id = doc.addText(outline.bounds, 'O', 10, outline.contours, 'lato');
    const rectangle = doc.addRectangle({
      x: 5,
      y: 5,
      width: 3,
      height: 4,
      rotation: 0,
    });
    const original = doc.objects.find((object) => object.id === id)!;
    doc.updateRectangle(id, {
      ...original,
      x: 18.75,
      y: 12.4,
      width: original.width * 1.7,
      height: original.height * 0.6,
      rotation: 37,
      shear: 0.42,
    });
    const transformed = doc.objects.find((object) => object.id === id)!;
    const before = shapeWorldPoint(transformed, {
      x: transformed.x,
      y: transformed.y,
    });
    const selection = doc.convertTextToPaths([id, rectangle]);
    expect(selection).toHaveLength(3);
    expect(selection).toContain(rectangle);
    const path = doc.objects.find((object) => object.type === 'path')!;
    expect(shapeWorldPoint(path, { x: path.x, y: path.y })).toEqual(before);
    expect(path.rotation).toBe(37);
    expect(path.shear).toBe(0.42);
    expect(parseProject(serializeProject(doc, 'Converted')).objects).toEqual(
      doc.objects,
    );
    doc.undo();
    expect(doc.objects.find((object) => object.id === id)).toEqual(transformed);
    expect(doc.objects.find((object) => object.id === rectangle)).toBeDefined();
  });
});

// Tests solid fill hit detection, history, project storage, and vector export.
import { describe, expect, it } from 'vitest';
import { createDocument, type RectangleObject } from '../src/document/document';
import { containsFillPoint, findFillTarget } from '../src/geometry/fill-hit';
import { hexToHsv, hsvToHex } from '../src/app/fill-colour';
import { parseProject, serializeProject } from '../src/io/project-json';
import { exportSvg, snapshotForExport } from '../src/io/export-svg';
import { exportPdf } from '../src/io/export-pdf';

const base: RectangleObject = {
  id: 'one',
  layerId: 'layer-1',
  name: 'Shape',
  type: 'rectangle',
  x: 0,
  y: 0,
  width: 20,
  height: 10,
  rotation: 0,
};

describe('fill interiors', () => {
  it('tests transformed rectangles, ellipses, open paths and closed arcs in millimetres', () => {
    const rect = { ...base, rotation: 90, shear: 0.5 };
    expect(containsFillPoint(rect, { x: 10, y: 5 })).toBe(true);
    expect(containsFillPoint(rect, { x: 0, y: 0 })).toBe(false);
    const ellipse = { ...base, type: 'ellipse' as const };
    expect(containsFillPoint(ellipse, { x: 10, y: 5 })).toBe(true);
    expect(containsFillPoint(ellipse, { x: 0, y: 0 })).toBe(false);
    expect(containsFillPoint({ ...base, type: 'line' }, { x: 10, y: 5 })).toBe(
      false,
    );
    const arc = {
      ...base,
      type: 'arc' as const,
      closed: true,
      arcStart: 0,
      arcSweep: 180,
    };
    expect(containsFillPoint(arc, { x: 10, y: 8 })).toBe(true);
    expect(containsFillPoint(arc, { x: 10, y: 2 })).toBe(false);
    expect(containsFillPoint({ ...arc, closed: false }, { x: 10, y: 8 })).toBe(
      false,
    );
  });
  it('tests cubic closed paths and selects the topmost hit', () => {
    const path: RectangleObject = {
      ...base,
      type: 'path',
      closed: true,
      basis: { x: 0, y: 0, width: 20, height: 10 },
      nodes: [
        { x: 0, y: 0, out: { x: 5, y: -4 } },
        { x: 20, y: 0, in: { x: 15, y: -4 } },
        { x: 20, y: 10 },
        { x: 0, y: 10 },
      ],
    };
    expect(containsFillPoint(path, { x: 10, y: 5 })).toBe(true);
    expect(containsFillPoint({ ...path, closed: false }, { x: 10, y: 5 })).toBe(
      false,
    );
    expect(findFillTarget([base, path], { x: 10, y: 5 })).toBe(path);
  });
  it('converts colours without losing their RGB values', () => {
    for (const hex of ['#f97316', '#000000', '#ffffff', '#1234ef']) {
      const hsv = hexToHsv(hex);
      expect(hsvToHex(hsv.hue, hsv.saturation, hsv.value)).toBe(hex);
    }
  });
  it('preserves fill through undo, redo, project files, SVG and PDF', () => {
    const doc = createDocument();
    const id = doc.addRectangle({
      x: 2,
      y: 3,
      width: 20,
      height: 10,
      rotation: 0,
    });
    const shape = doc.objects[0];
    doc.updateObject(id, {
      ...shape,
      fill: { color: '#3366cc', opacity: 0.4 },
    });
    doc.undo();
    expect(doc.objects[0].fill).toBeUndefined();
    doc.redo();
    expect(doc.objects[0].fill).toEqual({ color: '#3366cc', opacity: 0.4 });
    const json = serializeProject(doc, 'Fill');
    expect(parseProject(json).version).toBe(15);
    expect(parseProject(json).objects[0].fill).toEqual({
      color: '#3366cc',
      opacity: 0.4,
    });
    const snapshot = snapshotForExport(doc);
    expect(exportSvg(snapshot)).toContain('fill="#3366cc" fill-opacity="0.4"');
    expect(exportPdf(snapshot)).toContain('/ca 0.4');
    expect(exportPdf(snapshot)).toContain('B*');
  });
});

it('round-trips explicitly unfilled text while retaining legacy text defaults', () => {
  const doc = createDocument();
  const bounds = { x: 0, y: 0, width: 20, height: 20, rotation: 0 };
  const id = doc.addText(bounds, 'O', 10, [
    [
      { x: 0, y: 0 },
      { x: 20, y: 0 },
      { x: 20, y: 20 },
      { x: 0, y: 20 },
    ],
  ]);
  expect(
    parseProject(serializeProject(doc, 'Text')).objects[0].fill,
  ).toBeUndefined();
  const filled = snapshotForExport(doc);
  expect(exportSvg(filled)).toContain(
    'fill="#303030" fill-opacity="1" fill-rule="evenodd" stroke="none"',
  );
  expect(exportPdf(filled)).toContain('f*');
  doc.updateObject(id, { ...doc.objects[0], fill: null });
  const hollow = snapshotForExport(doc);
  expect(exportSvg(hollow)).not.toContain('fill="#303030"');
  expect(exportPdf(hollow)).not.toContain('f*');
  const saved = serializeProject(doc, 'Text');
  expect(parseProject(saved).version).toBe(16);
  expect(parseProject(saved).objects[0].fill).toBeNull();
  doc.undo();
  expect(doc.objects[0].fill).toBeUndefined();
  doc.redo();
  expect(doc.objects[0].fill).toBeNull();
  const unsupported = JSON.parse(saved);
  unsupported.version = 15;
  expect(() => parseProject(JSON.stringify(unsupported))).toThrow(
    'invalid or unsupported',
  );
  const badShape = JSON.parse(saved);
  badShape.objects[0] = {
    id: 'rectangle',
    layerId: 'layer-1',
    name: 'Rectangle',
    type: 'rectangle',
    ...bounds,
    fill: null,
  };
  expect(() => parseProject(JSON.stringify(badShape))).toThrow(
    'invalid or unsupported',
  );
});

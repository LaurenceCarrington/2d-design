// Checks visual line appearance, persistence, and unchanged fabrication geometry.
import { describe, expect, it } from 'vitest';
import { createDocument } from '../src/document/document';
import { parseProject, serializeProject } from '../src/io/project-json';
import { exportSvg, snapshotForExport } from '../src/io/export-svg';
import { exportPdf } from '../src/io/export-pdf';
import { exportDxf } from '../src/io/export-dxf';

describe('visual line styles', () => {
  it('saves the exact width and pattern without modifying geometry or DXF paths', () => {
    const document = createDocument();
    document.addRectangle({
      x: -1.234,
      y: 5,
      width: 20,
      height: 10,
      rotation: 37,
      shear: 0.2,
    });
    const before = document.objects[0];
    const dxf = exportDxf(snapshotForExport(document));
    document.replaceObjects([
      { ...before, stroke: { width: 0.4, pattern: 'dashed' } },
    ]);
    const result = parseProject(serializeProject(document, 'Test'));
    expect(result.version).toBe(24);
    expect(result.objects[0]).toEqual(document.objects[0]);
    expect(exportDxf(snapshotForExport(document))).toBe(dxf);
    expect(exportSvg(snapshotForExport(document))).toContain(
      'stroke-width="0.4" stroke-dasharray="1.6 0.8"',
    );
    const pdf = exportPdf(snapshotForExport(document));
    expect(pdf).toContain('1.133858267717 w');
    expect(pdf).toContain('[4.535433070866 2.267716535433] 0 d');
    document.undo();
    expect(document.objects[0]).toEqual(before);
    document.redo();
    expect(document.objects[0].stroke).toEqual({
      width: 0.4,
      pattern: 'dashed',
    });
  });
  it('renders dotted outlines with round caps and enough export margin', () => {
    const document = createDocument();
    document.addRectangle({ x: 0, y: 0, width: 10, height: 5, rotation: 0 });
    document.replaceObjects([
      { ...document.objects[0], stroke: { width: 4, pattern: 'dotted' } },
    ]);
    const snapshot = snapshotForExport(document);
    expect(snapshot.bounds).toEqual({ x: -2, y: -2, width: 14, height: 9 });
    expect(exportSvg(snapshot)).toContain(
      'stroke-width="4" stroke-dasharray="0 8" stroke-linecap="round"',
    );
    expect(exportPdf(snapshot)).toContain('1 J');
  });
  it('rejects invalid or unsupported saved styles', () => {
    const document = createDocument();
    document.addRectangle({ x: 0, y: 0, width: 10, height: 5, rotation: 0 });
    const data = JSON.parse(serializeProject(document, 'Test'));
    data.version = 24;
    for (const stroke of [
      { width: 0, pattern: 'solid' },
      { width: 0.1, pattern: 'unknown' },
      { width: 11, pattern: 'dotted' },
    ]) {
      data.objects[0].stroke = stroke;
      expect(() => parseProject(JSON.stringify(data))).toThrow();
    }
  });
});

it('includes the tips of wide mitred corners on a rotated square', () => {
  const doc = createDocument();
  doc.addRectangle({ x: 0, y: 0, width: 40, height: 40, rotation: 45 });
  doc.replaceObjects([
    { ...doc.objects[0], stroke: { width: 10, pattern: 'solid' } },
  ]);
  const { bounds } = snapshotForExport(doc);
  expect(bounds.width).toBeCloseTo(50 * Math.SQRT2, 10);
  expect(bounds.height).toBeCloseTo(50 * Math.SQRT2, 10);
});

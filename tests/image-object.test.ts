// Checks image persistence, geometry, hit testing, and fabrication safety.
import { describe, expect, it } from 'vitest';
import { createDocument } from '../src/document/document';
import {
  shapeBounds,
  findShapeAtPoint,
  shapeWorldPoint,
  isClosedFillShape,
} from '../src/geometry/shape-geometry';
import { parseProject, serializeProject } from '../src/io/project-json';
import { exportSvg, snapshotForExport } from '../src/io/export-svg';
import { exportDxf } from '../src/io/export-dxf';
import { exportPdf } from '../src/io/export-pdf';

const data = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB';

describe('embedded image objects', () => {
  it('round trips appearance, affine geometry, history, and SVG export', () => {
    const doc = createDocument();
    const id = doc.addImage(
      { x: -12.3, y: 8.2, width: 20, height: 10, rotation: 35, shear: 0.2 },
      data,
    );
    const original = doc.objects[0];
    doc.updateObject(id, {
      ...original,
      image: { data, opacity: 0.4, saturation: 0.25 },
    });
    const serialized = serializeProject(doc, 'Image');
    const project = parseProject(serialized);
    expect(project.version).toBe(22);
    expect(project.objects[0]).toEqual(doc.objects[0]);
    const svg = exportSvg(snapshotForExport(doc));
    expect(svg).toContain(`href="${data}"`);
    expect(svg).toContain('opacity="0.4"');
    expect(svg).toContain('saturate(0.25)');
    expect(() => exportDxf(snapshotForExport(doc))).toThrow('Raster images');
    expect(() => exportPdf(snapshotForExport(doc))).toThrow('Raster images');
    doc.undo();
    expect(doc.objects[0].image?.opacity).toBe(1);
    doc.undo();
    expect(doc.objects).toHaveLength(0);
    doc.redo();
    expect(doc.objects[0].id).toBe(id);
  });

  it('selects the transformed interior and calculates bounds without treating pixels as cut paths', () => {
    const doc = createDocument();
    doc.addImage(
      { x: -4, y: 3, width: 20, height: 10, rotation: 40, shear: 0.4 },
      data,
    );
    const image = doc.objects[0];
    const centre = shapeWorldPoint(image, { x: 6, y: 8 });
    expect(findShapeAtPoint(doc.objects, centre, 0)).toEqual(image);
    expect(
      findShapeAtPoint(doc.objects, { x: 200, y: 200 }, 0.4),
    ).toBeUndefined();
    expect(shapeBounds(image).width).toBeGreaterThan(0);
    expect(isClosedFillShape(image)).toBe(false);
  });
});

// Verifies exact affine reflections, history and persisted editable geometry.
import { describe, expect, it } from 'vitest';
import { createDocument } from '../src/document/document';
import {
  flipRectangle,
  rectangleCentre,
} from '../src/geometry/rectangle-transform';
import {
  shapeWorldPoint,
  shapeBounds,
  selectionBounds,
  findShapeAtPoint,
} from '../src/geometry/shape-geometry';
import {
  circularArc,
  arcEditGeometry,
  arcHandles,
} from '../src/geometry/arc-edit';
import { parseProject, serializeProject } from '../src/io/project-json';
import { exportDxf } from '../src/io/export-dxf';
import { exportSvg, snapshotForExport } from '../src/io/export-svg';

describe('selection flips', () => {
  it.each(['horizontal', 'vertical'] as const)(
    'reflects every affine point %s without rounding',
    (axis) => {
      const shape = {
        type: 'rectangle' as const,
        x: -3.7,
        y: 4.15,
        width: 9.3,
        height: 8.4,
        rotation: 37,
        shear: 0.45,
      };
      const centre = { x: 12.123, y: -4.345 };
      const next = { ...shape, ...flipRectangle(shape, centre, axis) };
      for (const [u, v] of [
        [0, 0],
        [0.2, 0.8],
        [1, 1],
      ]) {
        const p = shapeWorldPoint(shape, {
          x: shape.x + shape.width * u,
          y: shape.y + shape.height * v,
        });
        const q = shapeWorldPoint(next, {
          x: next.x + next.width * u,
          y: next.y + next.height * v,
        });
        expect(q.x).toBeCloseTo(
          axis === 'horizontal' ? 2 * centre.x - p.x : p.x,
          10,
        );
        expect(q.y).toBeCloseTo(
          axis === 'vertical' ? 2 * centre.y - p.y : p.y,
          10,
        );
      }
      const twice = flipRectangle(next, centre, axis);
      expect(twice.x).toBeCloseTo(shape.x, 10);
      expect(twice.y).toBeCloseTo(shape.y, 10);
      expect(twice.rotation).toBeCloseTo(shape.rotation, 10);
      expect(twice.shear).toBeCloseTo(shape.shear, 10);
      expect(twice.mirrored).toBe(false);
    },
  );
  it('keeps circular arc handles, hit testing, SVG, DXF and undo consistent', () => {
    const doc = createDocument();
    const id = doc.addArc(
      { x: 2, y: 3, width: 20, height: 20, rotation: 25 },
      20,
      110,
    );
    const before = doc.objects[0];
    const centre = rectangleCentre(shapeBounds(before));
    const flipped = {
      ...before,
      ...flipRectangle(before, centre, 'horizontal'),
    };
    const originalHandles = arcHandles(circularArc(before)!);
    const reflectedHandles = arcHandles(circularArc(flipped)!);
    reflectedHandles.forEach((p, i) => {
      expect(p.x).toBeCloseTo(2 * centre.x - originalHandles[i].x, 9);
      expect(p.y).toBeCloseTo(originalHandles[i].y, 9);
    });
    const arc = circularArc(flipped)!;
    expect(arcEditGeometry(flipped, arc).arcSweep).toBe(before.arcSweep);
    doc.replaceObjects([flipped]);
    expect(findShapeAtPoint(doc.objects, reflectedHandles[1], 1e-7)?.id).toBe(
      id,
    );
    expect(exportSvg(snapshotForExport(doc))).toContain('scale(-1 1)');
    expect(exportDxf(snapshotForExport(doc))).toContain('ARC');
    const saved = parseProject(serializeProject(doc, 'flip'));
    expect(saved.version).toBe(23);
    expect(saved.objects[0].mirrored).toBe(true);
    doc.undo();
    expect(doc.objects[0]).toEqual(before);
    doc.redo();
    expect(doc.objects[0]).toEqual(flipped);
  });
  it('retains the reflection when editable text is converted to paths', () => {
    const doc = createDocument();
    const id = doc.addText(
      { x: 0, y: 0, width: 10, height: 10, rotation: 12 },
      'A',
      10,
      [
        [
          { x: 0, y: 0 },
          { x: 10, y: 0 },
          { x: 5, y: 10 },
        ],
      ],
    );
    const text = doc.objects[0];
    const reflected = {
      ...text,
      ...flipRectangle(text, rectangleCentre(text), 'horizontal'),
    };
    doc.replaceObjects([reflected]);
    const original = shapeWorldPoint(reflected, { x: 0, y: 0 });
    doc.convertTextToPaths([id]);
    expect(doc.objects[0].mirrored).toBe(true);
    expect(shapeWorldPoint(doc.objects[0], { x: 0, y: 0 })).toEqual(original);
    doc.undo();
    expect(doc.objects[0]).toEqual(reflected);
  });
  it('reflects a selection together and keeps object IDs and layers', () => {
    const doc = createDocument();
    doc.addRectangle({ x: 0, y: 0, width: 5, height: 8, rotation: 15 });
    doc.addShape('star', { x: 20, y: 2, width: 8, height: 7, rotation: 40 }, 5);
    const before = [...doc.objects];
    const centre = rectangleCentre(selectionBounds(before));
    doc.replaceObjects(
      before.map((shape) => ({
        ...shape,
        ...flipRectangle(shape, centre, 'horizontal'),
      })),
    );
    expect(doc.objects.map((shape) => shape.id)).toEqual(
      before.map((shape) => shape.id),
    );
    expect(doc.objects[0].x).toBeGreaterThan(doc.objects[1].x);
    doc.undo();
    expect(doc.objects).toEqual(before);
  });
});

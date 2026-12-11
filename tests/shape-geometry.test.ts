// Checks exact primitive bounds, affine transforms, and project persistence.
import { describe, expect, it } from 'vitest';
import { createDocument } from '../src/document/document';
import {
  shapeBounds,
  shapeWorldPoint,
  selectionBounds,
  findShapeAtPoint,
  type ShapeGeometry,
} from '../src/geometry/shape-geometry';
import {
  rectangleHandles,
  rotateGroup,
  scaleGroup,
} from '../src/geometry/rectangle-transform';
import { parseProject, serializeProject } from '../src/io/project-json';

/** Compares a transformed corner against an expected world point. */
function close(
  actual: { x: number; y: number },
  expected: { x: number; y: number },
): void {
  expect(actual.x).toBeCloseTo(expected.x, 10);
  expect(actual.y).toBeCloseTo(expected.y, 10);
}

describe('shape geometry', () => {
  it('uses exact canvas bounds for rotated ellipses and Bézier hearts', () => {
    const ellipse: ShapeGeometry = {
      type: 'ellipse',
      x: 0,
      y: 0,
      width: 100,
      height: 40,
      rotation: 90,
    };
    const bounds = shapeBounds(ellipse);
    expect(bounds.x).toBeCloseTo(30);
    expect(bounds.y).toBeCloseTo(-30);
    expect(bounds.width).toBeCloseTo(40);
    expect(bounds.height).toBeCloseTo(100);
    const heart: ShapeGeometry = {
      type: 'heart',
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      rotation: 0,
    };
    const heartBounds = shapeBounds(heart);
    expect(heartBounds.width).toBeCloseTo(100);
    expect(heartBounds.height).toBeCloseTo(100);
  });
  it('preserves the exact affine result when resizing rotated and unrotated shapes together', () => {
    const shapes: ShapeGeometry[] = [
      { type: 'rectangle', x: 10, y: 20, width: 30, height: 20, rotation: 35 },
      { type: 'rectangle', x: 70, y: 15, width: 20, height: 30, rotation: 0 },
    ];
    const frame = selectionBounds(shapes);
    const start = { x: frame.x + frame.width, y: frame.y + frame.height };
    const target = {
      x: frame.x + frame.width * 1.8,
      y: frame.y + frame.height * 0.7,
    };
    const scaled = scaleGroup(shapes, frame, 4, start, target);
    const before = rectangleHandles(shapes[0], 1),
      after = rectangleHandles(scaled[0], 1);
    for (const index of [0, 2, 4, 6])
      close(after[index], {
        x: frame.x + (before[index].x - frame.x) * 1.8,
        y: frame.y + (before[index].y - frame.y) * 0.7,
      });
    expect(Math.abs(scaled[0].shear ?? 0)).toBeGreaterThan(0.01);
    const updated = selectionBounds(
      scaled.map((bounds, i) => ({ ...bounds, type: shapes[i].type })),
    );
    expect(updated.x).toBeCloseTo(frame.x);
    expect(updated.y).toBeCloseTo(frame.y);
  });
  it('keeps rotation centre and exact dimensions while bounds stay canvas aligned', () => {
    const rect: ShapeGeometry = {
      type: 'rectangle',
      x: 20,
      y: 30,
      width: 80,
      height: 40,
      rotation: 0,
    };
    const rotated = {
      ...rotateGroup([rect], { x: 60, y: 50 }, 45)[0],
      type: 'rectangle',
    } as ShapeGeometry;
    const bounds = shapeBounds(rotated);
    expect(bounds.rotation).toBe(0);
    expect(bounds.width).toBeCloseTo(120 / Math.SQRT2);
    expect(rotated.width).toBe(80);
    expect(rotated.height).toBe(40);
  });
  it('tests shape outlines rather than the interior', () => {
    const doc = createDocument();
    doc.addShape('ellipse', {
      x: 0,
      y: 0,
      width: 100,
      height: 40,
      rotation: 0,
    });
    expect(findShapeAtPoint(doc.objects, { x: 50, y: 0 }, 4)).toBeDefined();
    expect(findShapeAtPoint(doc.objects, { x: 50, y: 20 }, 4)).toBeUndefined();
  });
  it('keeps bounds-based hit filtering accurate after edits and undo', () => {
    const doc = createDocument();
    const id = doc.addShape('ellipse', {
      x: 20,
      y: 40,
      width: 60,
      height: 30,
      rotation: 35,
      shear: 0.2,
    });
    const original = doc.objects[0];
    const edge = shapeWorldPoint(original, {
      x: original.x + original.width,
      y: original.y + original.height / 2,
    });
    expect(findShapeAtPoint(doc.objects, edge, 0.001)?.id).toBe(id);
    doc.updateRectangle(id, { ...original, x: original.x + 300 });
    expect(findShapeAtPoint(doc.objects, edge, 0.001)).toBeUndefined();
    doc.undo();
    expect(findShapeAtPoint(doc.objects, edge, 0.001)?.id).toBe(id);
  });
  it('round-trips all editable shapes and count parameters', () => {
    const doc = createDocument();
    for (const type of [
      'rectangle',
      'ellipse',
      'circle',
      'polygon',
      'star',
      'heart',
    ] as const)
      doc.addShape(
        type,
        { x: 1, y: 2, width: 40, height: 30, rotation: 17, shear: 0.2 },
        type === 'polygon' ? 7 : type === 'star' ? 9 : undefined,
      );
    const parsed = parseProject(serializeProject(doc, 'Shapes'));
    expect(parsed.version).toBe(10);
    expect(parsed.objects).toEqual(doc.objects);
  });
  it('edits polygon sides as one undoable change', () => {
    const doc = createDocument();
    const id = doc.addShape(
      'polygon',
      { x: 0, y: 0, width: 40, height: 40, rotation: 0 },
      6,
    );
    doc.updateShapeCount(id, 8);
    expect(doc.objects[0].count).toBe(8);
    doc.undo();
    expect(doc.objects[0].count).toBe(6);
    doc.redo();
    expect(doc.objects[0].count).toBe(8);
  });
});

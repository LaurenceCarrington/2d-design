// Verifies exact line construction, selection, transforms, and project persistence.
import { describe, expect, it } from 'vitest';
import { createDocument } from '../src/document/document';
import {
  lineFromPoints,
  lineSelectionHandles,
} from '../src/geometry/line-geometry';
import { findShapeAtPoint, shapeBounds } from '../src/geometry/shape-geometry';
import {
  rectangleHandles,
  rotatePoint,
  scaleGroup,
  selectionHandleVisible,
} from '../src/geometry/rectangle-transform';
import { parseProject, serializeProject } from '../src/io/project-json';

/** Returns world endpoints from a segment's local geometry and rotation. */
function endpoints(line: ReturnType<typeof lineFromPoints>) {
  const centre = { x: line.x + line.width / 2, y: line.y };
  return [
    rotatePoint({ x: line.x, y: line.y }, centre, line.rotation),
    rotatePoint({ x: line.x + line.width, y: line.y }, centre, line.rotation),
  ];
}

describe('line geometry', () => {
  it.each([
    [90, 20],
    [10, 80],
    [-20, -10],
    [10, -40],
  ])('preserves both endpoints for (%i, %i)', (x, y) => {
    const start = { x: 10.4, y: 20.3 },
      end = { x, y };
    const line = lineFromPoints(start, end, false);
    const [a, b] = endpoints(line);
    expect(a.x).toBeCloseTo(start.x, 12);
    expect(a.y).toBeCloseTo(start.y, 12);
    expect(b.x).toBeCloseTo(end.x, 12);
    expect(b.y).toBeCloseTo(end.y, 12);
    expect(line.height).toBe(0);
  });
  it('snaps Shift angles while anchoring the start and retaining length', () => {
    const start = { x: 10.4, y: 20.3 },
      end = { x: 53.8, y: 34.1 };
    const line = lineFromPoints(start, end, true);
    const [a] = endpoints(line);
    expect(a.x).toBeCloseTo(start.x, 12);
    expect(a.y).toBeCloseTo(start.y, 12);
    expect(line.rotation % 45).toBeCloseTo(0);
    expect(line.width).toBeCloseTo(
      Math.hypot(end.x - start.x, end.y - start.y),
      12,
    );
  });
  it('hit-tests the segment and resizes its exact endpoints', () => {
    const doc = createDocument();
    doc.addShape(
      'line',
      lineFromPoints({ x: 10, y: 20 }, { x: 90, y: 20 }, false),
    );
    const line = doc.objects[0];
    expect(findShapeAtPoint(doc.objects, { x: 50, y: 23 }, 4)?.id).toBe(
      line.id,
    );
    expect(findShapeAtPoint(doc.objects, { x: 50, y: 25 }, 4)).toBeUndefined();
    const frame = shapeBounds(line);
    expect(selectionHandleVisible(frame, 3, 1)).toBe(true);
    expect(selectionHandleVisible(frame, 1, 1)).toBe(false);
    const handle = rectangleHandles(frame, 1)[3];
    const resized = scaleGroup([line], frame, 3, handle, {
      x: handle.x + 20,
      y: handle.y,
    })[0];
    const [a, b] = endpoints(resized);
    expect(a.x).toBeCloseTo(10);
    expect(b.x).toBeCloseTo(110);
    expect(resized.height).toBe(0);
  });
  it.each([
    [
      { x: 10, y: 20 },
      { x: 90, y: 20 },
    ],
    [
      { x: 10, y: 20 },
      { x: 10, y: 90 },
    ],
    [
      { x: 90, y: 90 },
      { x: 10, y: 20 },
    ],
  ])(
    'places handles on endpoints and connects rotation to the centre',
    (start, end) => {
      const line = lineFromPoints(start, end, false);
      const [a, b, middle, rotation] = lineSelectionHandles(line, 2);
      expect(a.x).toBeCloseTo(start.x, 12);
      expect(a.y).toBeCloseTo(start.y, 12);
      expect(b.x).toBeCloseTo(end.x, 12);
      expect(b.y).toBeCloseTo(end.y, 12);
      expect(middle.x).toBeCloseTo((start.x + end.x) / 2, 12);
      expect(middle.y).toBeCloseTo((start.y + end.y) / 2, 12);
      expect(rotation.x).toBeCloseTo(middle.x, 12);
      expect(rotation.y).toBeCloseTo(middle.y - 14, 12);
    },
  );
  it('round-trips line projects and rejects zero-length segments', () => {
    const doc = createDocument();
    expect(() =>
      doc.addShape(
        'line',
        lineFromPoints({ x: 1, y: 2 }, { x: 1, y: 2 }, false),
      ),
    ).toThrow();
    doc.addShape(
      'line',
      lineFromPoints({ x: 1.5, y: 2.5 }, { x: 40, y: 2.5 }, false),
    );
    const parsed = parseProject(serializeProject(doc, 'Line'));
    expect(parsed.version).toBe(10);
    expect(parsed.objects).toEqual(doc.objects);
  });
});

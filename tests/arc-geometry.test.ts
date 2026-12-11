// Verifies arc construction, transformed bounds, selection, and project persistence.
import { describe, expect, it } from 'vitest';
import { createDocument } from '../src/document/document';
import {
  centreArc,
  endpointArc,
  threePointArc,
} from '../src/geometry/arc-geometry';
import {
  findShapeAtPoint,
  shapeBounds,
  shapePath,
} from '../src/geometry/shape-geometry';
import { parseProject, serializeProject } from '../src/io/project-json';
import { scaleGroup } from '../src/geometry/rectangle-transform';

describe('exact arc geometry', () => {
  it('creates a centre semicircle and applies the 15-degree Shift constraint', () => {
    const arc = centreArc({ x: 10.4, y: 20.2 }, { x: 20.4, y: 24.2 }, true)!;
    expect(arc.arcStart).toBe(195);
    expect(arc.arcSweep).toBe(180);
    expect(arc.x + arc.width / 2).toBeCloseTo(10.4, 12);
  });
  it('passes through all three points and rejects collinear points', () => {
    const arc = threePointArc(
      { x: 0, y: 0 },
      { x: 5, y: -5 },
      { x: 10, y: 0 },
    )!;
    expect(arc.x).toBeCloseTo(0);
    expect(arc.y).toBeCloseTo(-5);
    expect(Math.abs(arc.arcSweep!)).toBeCloseTo(180);
    expect(
      threePointArc({ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 10, y: 0 }),
    ).toBeUndefined();
  });
  it('holds the endpoints while adjusting curvature', () => {
    const arc = endpointArc(
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 5, y: 5 },
      false,
    )!;
    expect(arc.arcSweep).toBeCloseTo(-180);
    const bounds = shapeBounds(arc);
    expect(bounds.x).toBeCloseTo(0);
    expect(bounds.width).toBeCloseTo(10);
    expect(bounds.height).toBeCloseTo(5);
    expect(
      endpointArc({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: 0 }, false),
    ).toBeUndefined();
  });
  it('keeps an affine arc exact for rendering, bounds, hit testing, and JSON', () => {
    const doc = createDocument();
    const arc = {
      type: 'arc' as const,
      x: 0,
      y: 0,
      width: 20,
      height: 10,
      rotation: 0,
      shear: 0.5,
      arcStart: 0,
      arcSweep: 90,
    };
    const id = doc.addArc(arc, arc.arcStart, arc.arcSweep);
    const bounds = shapeBounds(arc);
    expect(bounds.x).toBeCloseTo(12.5);
    expect(bounds.y).toBeCloseTo(5);
    expect(bounds.width).toBeCloseTo(Math.hypot(10, 2.5) - 2.5);
    expect(bounds.height).toBeCloseTo(5);
    expect(shapePath(arc)).toContain(' A 10 5 ');
    expect(findShapeAtPoint(doc.objects, { x: 20, y: 5 }, 0.01)?.id).toBe(id);
    expect(findShapeAtPoint(doc.objects, { x: 0, y: 5 }, 0.01)).toBeUndefined();
    const data = parseProject(serializeProject(doc, 'Arcs'));
    expect(data.version).toBe(10);
    expect(data.objects[0]).toMatchObject(arc);
  });
  it('retains exact arc bounds when a rotated arc is resized non-uniformly', () => {
    const arc = {
      type: 'arc' as const,
      x: 10,
      y: 20,
      width: 100,
      height: 60,
      rotation: 37,
      shear: 0.2,
      arcStart: 22,
      arcSweep: 215,
    };
    const frame = shapeBounds(arc);
    const start = { x: frame.x + frame.width, y: frame.y + frame.height };
    const scaled = scaleGroup([arc], frame, 4, start, {
      x: frame.x + frame.width * 1.7,
      y: frame.y + frame.height * 0.6,
    })[0];
    const actual = shapeBounds({ ...arc, ...scaled });
    expect(actual.x).toBeCloseTo(frame.x, 9);
    expect(actual.y).toBeCloseTo(frame.y, 9);
    expect(actual.width).toBeCloseTo(frame.width * 1.7, 9);
    expect(actual.height).toBeCloseTo(frame.height * 0.6, 9);
  });
});

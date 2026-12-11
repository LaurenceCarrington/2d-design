// Checks intersection parameters on unflattened ellipse and cubic geometry.
import { describe, expect, it } from 'vitest';
import {
  cubicEllipse,
  cubicIntersections,
  ellipseAt,
  ellipseIntersections,
} from '../src/geometry/curve-intersections';

const circle = {
  centre: { x: 0, y: 0 },
  u: { x: 10, y: 0 },
  v: { x: 0, y: 10 },
  start: 0,
  sweep: 360,
};

describe('curve intersection parameters', () => {
  it('finds both exact intersections between circles, including the half-angle seam', () => {
    const other = { ...circle, centre: { x: 10, y: 0 } };
    const hits = ellipseIntersections(circle, other);
    expect(hits).toHaveLength(2);
    for (const hit of hits) {
      const a = ellipseAt(circle, hit.a),
        b = ellipseAt(other, hit.b);
      expect(a.x).toBeCloseTo(5, 8);
      expect(Math.abs(a.y)).toBeCloseTo(Math.sqrt(75), 8);
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(1e-8);
    }
    expect(ellipseIntersections(circle, circle)).toHaveLength(0);
  });
  it('locates a cubic crossing a circle without replacing either curve', () => {
    const curve = [
      { x: -20, y: 0 },
      { x: -10, y: 0 },
      { x: 10, y: 0 },
      { x: 20, y: 0 },
    ];
    const hits = cubicEllipse(curve, circle);
    expect(hits).toHaveLength(2);
    expect(
      hits
        .map((hit) => ellipseAt(circle, hit.ellipse).x)
        .sort((a, b) => a - b)[0],
    ).toBeCloseTo(-10, 8);
  });
  it('uses cubic parameters for intersections between Béziers', () => {
    const a = [
      { x: 0, y: 0 },
      { x: 0, y: 10 },
      { x: 10, y: 10 },
      { x: 10, y: 0 },
    ];
    const b = [
      { x: 5, y: -1 },
      { x: 5, y: 3 },
      { x: 5, y: 7 },
      { x: 5, y: 11 },
    ];
    const hits = cubicIntersections(a, b);
    expect(hits).toHaveLength(1);
    expect(hits[0].a).toBeCloseTo(0.5, 8);
  });
});

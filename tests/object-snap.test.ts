// Checks exact object snap geometry, visibility, exclusions and screen-scaled radii.
import { describe, expect, it } from 'vitest';
import { createDocument } from '../src/document/document';
import {
  createObjectSnapIndex,
  SNAP_TYPES,
  type SnapType,
} from '../src/geometry/object-snap';

/** Enables only the categories relevant to a focused check. */
function types(...enabled: SnapType[]): Record<SnapType, boolean> {
  return Object.fromEntries(
    SNAP_TYPES.map((type) => [type, enabled.includes(type)]),
  ) as Record<SnapType, boolean>;
}
/** Creates a line without depending on the drawing renderer. */
function line(
  doc: ReturnType<typeof createDocument>,
  x: number,
  y: number,
  width: number,
  rotation = 0,
): string {
  return doc.addShape('line', { x, y, width, height: 0, rotation });
}

describe('object snapping', () => {
  it('finds endpoints, midpoints, nearest and extensions on transformed lines', () => {
    const doc = createDocument();
    line(doc, 0, 0, 10, 90);
    const index = createObjectSnapIndex(doc);
    const end = index.query({ x: 5, y: 4.9 }, 1, new Set(), types('endpoint'));
    expect(
      end.some(
        (c) => Math.abs(c.point.x - 5) < 1e-9 && Math.abs(c.point.y - 5) < 1e-9,
      ),
    ).toBe(true);
    expect(
      index.query({ x: 5.1, y: 0 }, 1, new Set(), types('midpoint'))[0].point,
    ).toEqual({ x: 5, y: 0 });
    expect(
      index.query({ x: 5.1, y: 2 }, 1, new Set(), types('nearest'))[0].point,
    ).toEqual({ x: 5, y: 2 });
    expect(
      index.query({ x: 5.1, y: 7 }, 1, new Set(), types('extension'))[0].point,
    ).toEqual({ x: 5, y: 7 });
    index.dispose();
  });
  it('finds exact centres, world-axis quadrants and circle tangents', () => {
    const doc = createDocument();
    doc.addShape('circle', {
      x: -5,
      y: -5,
      width: 10,
      height: 10,
      rotation: 0,
    });
    const index = createObjectSnapIndex(doc);
    expect(
      index.query({ x: 0.1, y: 0 }, 1, new Set(), types('centre'))[0].point,
    ).toEqual({ x: 0, y: 0 });
    expect(
      index.query({ x: 5.1, y: 0 }, 1, new Set(), types('quadrant'))[0].point.x,
    ).toBeCloseTo(5);
    const tangent = index.query(
      { x: 2.5, y: 4.3 },
      1,
      new Set(),
      types('tangent'),
      { x: 10, y: 0 },
    )[0].point;
    expect(tangent.x).toBeCloseTo(2.5);
    expect(tangent.y).toBeCloseTo(Math.sqrt(18.75));
    expect(
      index.query({ x: 2.5, y: 4.3 }, 1, new Set(), types('tangent')),
    ).toEqual([]);
    index.dispose();
  });
  it('finds intersections and perpendicular projections, excludes hidden and transformed objects but includes locked ones', () => {
    const doc = createDocument();
    const a = line(doc, 0, 0, 10);
    line(doc, 0, 0, 10, 90);
    const index = createObjectSnapIndex(doc);
    expect(
      index.query({ x: 5, y: 0 }, 0.2, new Set(), types('intersection'))[0]
        .point.x,
    ).toBeCloseTo(5);
    expect(
      index.query({ x: 4, y: 0 }, 0.2, new Set(), types('perpendicular'), {
        x: 4,
        y: 4,
      })[0].point,
    ).toEqual({ x: 4, y: 0 });
    expect(
      index.query({ x: 0, y: 0 }, 0.2, new Set([a]), types('endpoint')),
    ).toEqual([]);
    doc.setLayerLocked(doc.activeLayerId, true);
    expect(
      index.query({ x: 0, y: 0 }, 0.2, new Set(), types('endpoint')).length,
    ).toBeGreaterThan(0);
    doc.setLayerVisible(doc.activeLayerId, false);
    expect(
      index.query({ x: 0, y: 0 }, 0.2, new Set(), types('endpoint')),
    ).toEqual([]);
    index.dispose();
  });
  it('uses a caller-provided world radius and does not invent ellipse tangents', () => {
    const doc = createDocument();
    doc.addShape('ellipse', {
      x: 0,
      y: 0,
      width: 20,
      height: 10,
      rotation: 20,
      shear: 0.4,
    });
    const index = createObjectSnapIndex(doc);
    expect(
      index.query({ x: 20, y: 5 }, 1, new Set(), types('tangent'), {
        x: 30,
        y: 5,
      }),
    ).toEqual([]);
    const c = { x: 10, y: 5 };
    expect(
      index.query({ x: 10.6, y: 5 }, 8 / 10, new Set(), types('centre')).length,
    ).toBe(1);
    expect(
      index.query({ x: 10.6, y: 5 }, 8 / 20, new Set(), types('centre')),
    ).toEqual([]);
    expect(index.query(c, 1, new Set(), types('insertion'))).toEqual([]);
    index.dispose();
  });
});

describe('candidate arbitration', () => {
  it('prefers the closest point, then documented object priority ahead of grid', async () => {
    const { chooseSnap } = await import('../src/geometry/object-snap');
    const point = { x: 0, y: 0 };
    const grid = { type: 'grid' as const, point: { x: 0.2, y: 0 } };
    const endpoint = { type: 'endpoint' as const, point: { x: 0.2, y: 0 } };
    const midpoint = { type: 'midpoint' as const, point: { x: 0.1, y: 0 } };
    expect(chooseSnap(point, 10, [grid, endpoint, midpoint])).toBe(midpoint);
    expect(chooseSnap(point, 10, [grid, endpoint])).toBe(endpoint);
    expect(chooseSnap(point, 10, [grid, midpoint], (p) => p.x > 0.15)).toBe(
      grid,
    );
  });
  it('finds circular intersections and respects arc sweeps', () => {
    const doc = createDocument();
    doc.addShape('circle', {
      x: -5,
      y: -5,
      width: 10,
      height: 10,
      rotation: 0,
    });
    doc.addShape('circle', { x: 1, y: -5, width: 10, height: 10, rotation: 0 });
    const index = createObjectSnapIndex(doc);
    const hit = index.query(
      { x: 3, y: 4 },
      0.01,
      new Set(),
      types('intersection'),
    );
    expect(hit[0].point.x).toBeCloseTo(3);
    expect(hit[0].point.y).toBeCloseTo(4);
    index.dispose();
    const arcDoc = createDocument();
    arcDoc.addArc({ x: -5, y: -5, width: 10, height: 10, rotation: 0 }, 0, 90);
    const arcs = createObjectSnapIndex(arcDoc);
    expect(
      arcs.query({ x: 0, y: 0 }, 0.1, new Set(), types('centre')),
    ).toHaveLength(1);
    expect(
      arcs.query({ x: -5, y: 0 }, 0.1, new Set(), types('nearest')),
    ).toHaveLength(0);
    expect(
      arcs.query({ x: 5, y: 0 }, 0.1, new Set(), types('endpoint')),
    ).toHaveLength(1);
    arcs.dispose();
  });
});

describe('affine and gesture edge cases', () => {
  it('places ellipse quadrants on its exact transformed world bounds', () => {
    const doc = createDocument();
    doc.addShape('ellipse', {
      x: -4,
      y: -2,
      width: 8,
      height: 4,
      rotation: 35,
      shear: 0.3,
    });
    const object = doc.objects[0];
    const index = createObjectSnapIndex(doc);
    const right = index
      .query({ x: 4, y: 0 }, 4, new Set(), types('quadrant'))
      .reduce((best, c) => (c.point.x > best.point.x ? c : best));
    // The extremum is evaluated from the same affine ellipse used for rendering.
    const a = (object.rotation * Math.PI) / 180;
    const expected = Math.hypot(
      4 * Math.cos(a),
      2 * (0.3 * Math.cos(a) - Math.sin(a)),
    );
    expect(right.point.x).toBeCloseTo(expected, 12);
    index.dispose();
  });
  it('freezes other targets during a move and rebuilds after the gesture', () => {
    const doc = createDocument();
    const moving = line(doc, 0, 0, 5);
    const target = line(doc, 10, 0, 5);
    const index = createObjectSnapIndex(doc);
    expect(
      index.query({ x: 10, y: 0 }, 1, new Set([moving]), types('endpoint')),
    ).toHaveLength(1);
    doc.updateRectangle(moving, { ...doc.objects[0], x: 2 }, false);
    expect(
      index.query({ x: 10, y: 0 }, 1, new Set([moving]), types('endpoint')),
    ).toHaveLength(1);
    index.resetGesture();
    doc.updateRectangle(target, { ...doc.objects[1], x: 20 }, false);
    expect(
      index.query({ x: 10, y: 0 }, 1, new Set(), types('endpoint')),
    ).toHaveLength(0);
    expect(
      index.query({ x: 20, y: 0 }, 1, new Set(), types('endpoint')),
    ).toHaveLength(1);
    index.dispose();
  });
});

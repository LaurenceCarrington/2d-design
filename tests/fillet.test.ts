// Checks exact straight-corner fillet construction in document millimetres.
import {
  findCurvedDissectSection,
  remainingCurvedParts,
} from '../src/geometry/curved-dissect';
import { describe, expect, it } from 'vitest';
import { createDocument } from '../src/document/document';
import {
  editablePath,
  insertNode,
  withEditablePath,
} from '../src/geometry/node-edit';
import { reversePath } from '../src/geometry/node-actions';
import { findShapeAtPoint } from '../src/geometry/shape-geometry';
import { conicArc, conicPoint } from '../src/geometry/path-conic';
import { previewContour } from '../src/geometry/preview-contours';
import { parseProject, serializeProject } from '../src/io/project-json';
import { exportSvg, snapshotForExport } from '../src/io/export-svg';
import { exportDxf } from '../src/io/export-dxf';
import { exportPdf } from '../src/io/export-pdf';
import { circularFillet, filletNode } from '../src/geometry/fillet';
import type { EditablePath } from '../src/geometry/node-edit';

describe('circular fillets', () => {
  it.each([1, -1])(
    'constructs a tangent quarter circle in either direction (%i)',
    (side) => {
      const path: EditablePath = {
        closed: false,
        nodes: [
          { x: -10, y: 0 },
          { x: 0, y: 0 },
          { x: 0, y: side * 10 },
        ],
      };
      const arc = circularFillet(path, 1, 2)!;
      expect(arc.start.x).toBeCloseTo(-2, 12);
      expect(arc.start.y).toBeCloseTo(0, 12);
      expect(arc.end.x).toBeCloseTo(0, 12);
      expect(arc.end.y).toBeCloseTo(side * 2, 12);
      expect(arc.centre.x).toBeCloseTo(-2, 12);
      expect(arc.centre.y).toBeCloseTo(side * 2, 12);
      expect(arc.sweep).toBeCloseTo((side * Math.PI) / 2, 12);
    },
  );

  it('uses the requested radius and tangency for an oblique corner', () => {
    const path: EditablePath = {
      closed: false,
      nodes: [
        { x: -20, y: 0 },
        { x: 0, y: 0 },
        { x: 10, y: 10 },
      ],
    };
    const arc = circularFillet(path, 1, 3)!;
    const startRadius = {
      x: arc.start.x - arc.centre.x,
      y: arc.start.y - arc.centre.y,
    };
    const endRadius = {
      x: arc.end.x - arc.centre.x,
      y: arc.end.y - arc.centre.y,
    };
    expect(Math.hypot(startRadius.x, startRadius.y)).toBeCloseTo(3, 12);
    expect(Math.hypot(endRadius.x, endRadius.y)).toBeCloseTo(3, 12);
    expect(startRadius.x).toBeCloseTo(0, 12);
    expect(endRadius.x + endRadius.y).toBeCloseTo(0, 12);
  });

  it('rejects endpoints, oversized radii, degenerate corners and cubic neighbours', () => {
    const path: EditablePath = {
      closed: false,
      nodes: [
        { x: -5, y: 0 },
        { x: 0, y: 0 },
        { x: 0, y: 8 },
      ],
    };
    expect(circularFillet(path, 0, 1)).toBeUndefined();
    expect(circularFillet(path, 1, 5)).toBeUndefined();
    expect(circularFillet(path, 1, 0)).toBeUndefined();
    expect(circularFillet(path, 1, Infinity)).toBeUndefined();
    expect(
      circularFillet(
        { ...path, nodes: [path.nodes[0], path.nodes[1], { x: 5, y: 0 }] },
        1,
        1,
      ),
    ).toBeUndefined();
    expect(
      circularFillet(
        {
          ...path,
          nodes: [
            path.nodes[0],
            { ...path.nodes[1], out: { x: 1, y: 1 } },
            path.nodes[2],
          ],
        },
        1,
        1,
      ),
    ).toBeUndefined();
  });
});

it('preserves the conic through subdivision, reversal, affine transforms and project export', () => {
  const doc = createDocument();
  const id = doc.addRectangle({
    x: 0,
    y: 0,
    width: 20,
    height: 12,
    rotation: 0,
  });
  const source = doc.objects[0];
  const path = filletNode(editablePath(source)!, 0, 3)!;
  const originalMid = conicPoint(path.nodes[0], path.nodes[1], 0.5);
  expect(Math.hypot(originalMid.x - 3, originalMid.y - 3)).toBeCloseTo(3, 12);
  const subdivided = insertNode(path, 0, 0.37);
  for (const index of [0, 1]) {
    const p = conicPoint(
      subdivided.nodes[index],
      subdivided.nodes[index + 1],
      0.5,
    );
    expect(Math.hypot(p.x - 3, p.y - 3)).toBeCloseTo(3, 12);
  }
  expect(reversePath(reversePath(path))).toEqual(path);
  const object = {
    ...withEditablePath(source, path),
    width: 31,
    rotation: 47,
    shear: 0.3,
    mirrored: true,
  };
  doc.updateObject(id, object);
  const saved = serializeProject(doc, 'Rounded');
  expect(parseProject(saved).objects[0]).toEqual(object);
  expect(JSON.parse(saved).version).toBe(25);
  const reopened = editablePath(parseProject(saved).objects[0])!;
  const p = conicPoint(reopened.nodes[0], reopened.nodes[1], 0.5);
  expect(findShapeAtPoint([object], p, 0.001)?.id).toBe(id);
  const snapshot = snapshotForExport(doc);
  expect(exportSvg(snapshot)).toMatch(/ A [^"]+ Z/);
  expect(exportDxf(snapshot)).toMatch(/AcDbSpline\s+70\s+13\s/);
  expect(exportPdf(snapshot)).toMatch(/ c\n/);
  const contour = previewContour(object, 'cut', 0.001);
  expect(contour.closed).toBe(true);
  expect(contour.points.length).toBeGreaterThan(8);
  // Every point sampled on the preview arc lies on the original transformed ellipse.
  const first = reopened.nodes[0],
    last = reopened.nodes[1];
  const arc = conicArc(first, first.out!, last, first.weight!);
  for (const sample of contour.points.slice(0, -3)) {
    expect(
      findShapeAtPoint(
        [{ ...object, ...arc, closed: false, mirrored: false }],
        sample,
        0.0001,
      ),
    ).toBeDefined();
  }
});

it('dissects a fillet at an intersecting line and retains the other exact subarc', () => {
  const doc = createDocument();
  doc.addRectangle({ x: 0, y: 0, width: 20, height: 12, rotation: 0 });
  const source = doc.objects[0];
  const path = filletNode(editablePath(source)!, 0, 3)!;
  const obj = withEditablePath(source, path);
  const crossing = conicPoint(path.nodes[0], path.nodes[1], 0.4);
  const probe = conicPoint(path.nodes[0], path.nodes[1], 0.2);
  const boundary = {
    ...source,
    type: 'line' as const,
    id: 'cut',
    x: crossing.x - 10,
    y: crossing.y,
    width: 20,
    height: 0,
  };
  const hit = findCurvedDissectSection(obj, [obj, boundary], probe, 0.001)!;
  const parts = remainingCurvedParts(hit);
  expect(parts).toHaveLength(1);
  const result = editablePath(parts[0])!;
  expect(result.closed).toBe(false);
  expect(result.nodes[0].x).toBeCloseTo(crossing.x, 7);
  expect(result.nodes[0].y).toBeCloseTo(crossing.y, 7);
  const mid = conicPoint(result.nodes[0], result.nodes[1], 0.5);
  expect(Math.hypot(mid.x - 3, mid.y - 3)).toBeCloseTo(3, 10);
});

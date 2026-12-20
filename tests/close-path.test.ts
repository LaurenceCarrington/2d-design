// Checks atomic path closure, exact arc geometry, persistence and fabrication exports.
import { describe, expect, it } from 'vitest';
import { createDocument } from '../src/document/document';
import {
  closePath,
  canClosePath,
  pendingEndpointConnections,
} from '../src/geometry/close-path';
import { shapePath, findShapeAtPoint } from '../src/geometry/shape-geometry';
import { previewContour } from '../src/geometry/preview-contours';
import { findDissectSection } from '../src/geometry/dissect';
import { parseProject, serializeProject } from '../src/io/project-json';
import { exportSvg, snapshotForExport } from '../src/io/export-svg';
import { exportDxf } from '../src/io/export-dxf';
import { exportPdf } from '../src/io/export-pdf';
import { arcWorldEndpoints } from '../src/geometry/arc-geometry';

describe('close selected paths', () => {
  it('closes one arc as a single reversible exact edit', () => {
    const doc = createDocument();
    const arc = doc.addArc(
      { x: 40, y: 0, width: 20, height: 20, rotation: 0 },
      0,
      180,
    );
    const before = [...doc.objects];
    doc.closePaths([arc]);
    expect(doc.objects[0]).toMatchObject({
      type: 'arc',
      arcStart: 0,
      arcSweep: 180,
      closed: true,
    });
    const saved = parseProject(serializeProject(doc, 'Closed'));
    expect(saved.version).toBe(14);
    expect(saved.objects).toEqual(doc.objects);
    const snapshot = snapshotForExport(doc);
    expect(exportSvg(snapshot)).toContain(' Z');
    const dxf = exportDxf(snapshot);
    expect(dxf).toContain('\nARC\n');
    expect(dxf).toContain('\nLINE\n');
    expect(exportPdf(snapshot)).toContain('h\nS');
    expect(previewContour(doc.objects[0], 'cut').closed).toBe(true);
    expect(findShapeAtPoint([doc.objects[0]], { x: 50, y: 10 }, 0.01)?.id).toBe(
      arc,
    );
    doc.undo();
    expect(doc.objects).toEqual(before);
    doc.redo();
    expect(doc.objects).toEqual(saved.objects);
    doc.closePaths([arc]);
    doc.undo();
    expect(doc.objects).toEqual(before);
  });
  it('connects the nearest endpoints of separate paths without altering them', () => {
    const doc = createDocument();
    const first = doc.addPolyline([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
    ]);
    const second = doc.addPolyline([
      { x: 0, y: 1 },
      { x: 10, y: 1 },
    ]);
    const before = [...doc.objects];
    doc.closePaths([first, second]);
    expect(doc.objects.slice(0, 2)).toEqual(before);
    expect(doc.objects.slice(2).map((object) => object.vertices)).toEqual([
      [
        { x: 0, y: 0 },
        { x: 0, y: 1 },
      ],
      [
        { x: 10, y: 0 },
        { x: 10, y: 1 },
      ],
    ]);
    const saved = parseProject(serializeProject(doc, 'Connected'));
    expect(saved.objects).toEqual(doc.objects);
    doc.closePaths([first, second]);
    expect(doc.objects).toHaveLength(4);
    doc.undo();
    expect(doc.objects).toEqual(before);
    doc.redo();
    expect(doc.objects).toEqual(saved.objects);
  });
  it('does not create microscopic connectors from floating-point noise', () => {
    const doc = createDocument();
    const first = doc.addPolyline([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
    ]);
    const second = doc.addPolyline([
      { x: 0, y: 1e-14 },
      { x: 0, y: 10 },
      { x: 10, y: 10 + 1e-14 },
    ]);
    doc.closePaths([first, second]);
    expect(doc.objects).toHaveLength(2);
  });
  it('pairs every endpoint across three pieces, including transformed arcs', () => {
    const doc = createDocument();
    const first = doc.addPolyline([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
    ]);
    const second = doc.addPolyline([
      { x: 0, y: 1 },
      { x: 10, y: 1 },
    ]);
    const arc = doc.addArc(
      { x: 30, y: 0, width: 10, height: 10, rotation: 23 },
      0,
      180,
    );
    const before = [...doc.objects];
    doc.closePaths([first, second, arc]);
    expect(doc.objects.slice(0, 3)).toEqual(before);
    expect(doc.objects.slice(3)).toHaveLength(3);
    const points = doc.objects.slice(3).flatMap((object) => object.vertices!);
    for (const endpoint of arcWorldEndpoints(before[2]))
      expect(
        points.some(
          (point) => point.x === endpoint.x && point.y === endpoint.y,
        ),
      ).toBe(true);
    doc.undo();
    expect(doc.objects).toEqual(before);
  });
  it('preserves Bézier segments while adding a straight closing edge', () => {
    const doc = createDocument();
    doc.addPolyline([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
    ]);
    const source = {
      ...closePath(doc.objects[0]),
      closed: false,
      nodes: [
        { x: 0, y: 0, in: { x: -3, y: -3 }, out: { x: 2, y: 3 } },
        { x: 10, y: 0, in: { x: 8, y: 3 }, out: { x: 12, y: -3 } },
      ],
    };
    expect(canClosePath(source)).toBe(true);
    const result = closePath(source);
    expect(result.nodes![0].out).toEqual({ x: 2, y: 3 });
    expect(result.nodes![1].in).toEqual({ x: 8, y: 3 });
    expect(result.nodes![0].in).toBeUndefined();
    expect(result.nodes![1].out).toBeUndefined();
    expect(shapePath(result)).toContain('C 2 3 8 3 10 0 L 0 0 Z');
  });
  it('keeps closed arcs editable by Dissect Delete', () => {
    const doc = createDocument();
    const arc = doc.addArc(
      { x: 0, y: 0, width: 20, height: 20, rotation: 0 },
      0,
      180,
    );
    doc.closePaths([arc]);
    const section = findDissectSection(
      doc.objects,
      doc.objects,
      { x: 10, y: 10 },
      0.01,
    )!;
    expect(section.kind).toBe('arc-chord');
    expect(doc.deleteDissectSection(section)).toBe(true);
    expect(doc.objects).toHaveLength(1);
    expect(doc.objects[0]).toMatchObject({
      type: 'arc',
      arcStart: 0,
      arcSweep: 180,
    });
    expect(doc.objects[0].closed).toBeUndefined();
    doc.undo();
    expect(doc.objects[0].closed).toBe(true);
  });
});

it('uses selection order to break equal distances and returns the same first bridge for the toolbar', () => {
  const doc = createDocument();
  for (const y of [9, 6, 3, 0])
    doc.addShape('line', { x: 0, y, width: 100, height: 0, rotation: 0 });
  const all = pendingEndpointConnections(doc.objects, doc.objects);
  expect(all).toHaveLength(4);
  expect(all[0].map((e) => e.point)).toEqual([
    { x: 0, y: 9 },
    { x: 0, y: 6 },
  ]);
  expect(pendingEndpointConnections(doc.objects, doc.objects, true)).toEqual(
    all.slice(0, 1),
  );
});

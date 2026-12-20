// Checks deletion of straight sections bounded by intersections and existing nodes.
import { describe, expect, it } from 'vitest';
import { createDocument } from '../src/document/document';
import { findDissectSection } from '../src/geometry/dissect';
import { lineFromPoints } from '../src/geometry/line-geometry';
import { straightOutline } from '../src/geometry/line-delete';
import { parseProject, serializeProject } from '../src/io/project-json';
import { generatedPath } from '../src/document/generated-artwork';
import { curvedPreview } from '../src/geometry/curved-dissect';
import { cubicAt } from '../src/geometry/node-edit';
import { pathSegments } from '../src/geometry/shape-geometry';

/** Adds a straight line between document-millimetre points. */
function line(
  doc: ReturnType<typeof createDocument>,
  a: [number, number],
  b: [number, number],
): string {
  return doc.addShape(
    'line',
    lineFromPoints({ x: a[0], y: a[1] }, { x: b[0], y: b[1] }, false),
  );
}

describe('dissect delete', () => {
  it('removes only the hovered section between crossings and preserves boundary lines', () => {
    const doc = createDocument();
    const target = line(doc, [0, 0], [10, 0]);
    const boundary1 = line(doc, [3, -5], [3, 5]);
    const boundary2 = line(doc, [7, -5], [7, 5]);
    const original = [...doc.objects];
    const section = findDissectSection(
      doc.objects,
      doc.objects,
      { x: 5, y: 0 },
      0.1,
    )!;
    expect(section.from).toBeCloseTo(0.3, 12);
    expect(section.to).toBeCloseTo(0.7, 12);
    expect(section.start.x).toBeCloseTo(3, 12);
    expect(section.end.x).toBeCloseTo(7, 12);
    expect(doc.deleteDissectSection(section)).toBe(true);
    expect(doc.objects).toHaveLength(4);
    expect(straightOutline(doc.objects[0])!.points[1].x).toBeCloseTo(3, 12);
    expect(straightOutline(doc.objects[1])!.points).toEqual([
      { x: 7, y: 0 },
      { x: 10, y: 0 },
    ]);
    expect(doc.objects[0].id).toBe(target);
    expect(doc.objects.slice(2).map((o) => o.id)).toEqual([
      boundary1,
      boundary2,
    ]);
    const saved = parseProject(serializeProject(doc, 'Dissect'));
    doc.undo();
    expect(doc.objects).toEqual(original);
    doc.redo();
    expect(doc.objects).toEqual(saved.objects);
  });
  it('uses locked visible lines as boundaries but does not delete them', () => {
    const doc = createDocument();
    line(doc, [0, 0], [10, 0]);
    const layer = doc.addLayer();
    line(doc, [5, -5], [5, 5]);
    doc.setLayerLocked(layer, true);
    const section = findDissectSection(
      doc.objects,
      doc.objects.filter((o) => doc.canEditLayer(o.layerId)),
      { x: 2, y: 0 },
      0.1,
    )!;
    expect(section.start.x).toBe(0);
    expect(section.end.x).toBe(5);
    expect(doc.deleteDissectSection(section)).toBe(true);
    expect(doc.objects).toHaveLength(2);
    expect(doc.objects[1].type).toBe('line');
  });
  it('uses existing vertices as bounds and opens a rectangle without losing other sides', () => {
    const doc = createDocument();
    doc.addRectangle({ x: 0, y: 0, width: 10, height: 10, rotation: 0 });
    const section = findDissectSection(
      doc.objects,
      doc.objects,
      { x: 5, y: 0 },
      0.1,
    )!;
    expect(doc.deleteDissectSection(section)).toBe(true);
    expect(straightOutline(doc.objects[0])!.points).toEqual([
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
      { x: 0, y: 0 },
    ]);
  });
  it('uses exact circle intersections to bound a straight section', () => {
    const doc = createDocument();
    line(doc, [-10, 0], [10, 0]);
    doc.addShape('circle', {
      x: -5,
      y: -5,
      width: 10,
      height: 10,
      rotation: 0,
    });
    const section = findDissectSection(
      doc.objects,
      doc.objects,
      { x: 0, y: 0 },
      0.01,
    )!;
    expect(section.start.x).toBeCloseTo(-5, 12);
    expect(section.end.x).toBeCloseTo(5, 12);
    expect(doc.deleteDissectSection(section)).toBe(true);
    expect(doc.objects[2].type).toBe('circle');
  });
  it('uses Bézier outlines as boundaries without flattening them', () => {
    const doc = createDocument();
    line(doc, [0, 0], [10, 0]);
    const curve = {
      ...doc.objects[0],
      id: 'curve',
      type: 'path' as const,
      x: 4,
      y: -5,
      width: 2,
      height: 10,
      rotation: 0,
      basis: { x: 4, y: -5, width: 2, height: 10 },
      nodes: [
        { x: 4, y: -5, out: { x: 4, y: -2 } },
        { x: 6, y: 5, in: { x: 6, y: 2 } },
      ],
      closed: false,
    };
    const section = findDissectSection(
      [doc.objects[0], curve],
      doc.objects,
      { x: 2, y: 0 },
      0.01,
    )!;
    expect(section.end.x).toBeCloseTo(5, 10);
  });
});

describe('curved dissect delete', () => {
  it('deletes an elliptical section while keeping the remaining arc exact and undoable', () => {
    const doc = createDocument();
    line(doc, [-20, -5], [20, -5]);
    const id = doc.addShape('circle', {
      x: -10,
      y: -10,
      width: 20,
      height: 20,
      rotation: 0,
    });
    const before = [...doc.objects];
    const angle = (345 * Math.PI) / 180;
    const hit = findDissectSection(
      doc.objects,
      doc.objects,
      { x: 10 * Math.cos(angle), y: 10 * Math.sin(angle) },
      0.01,
    )!;
    expect(hit.kind).toBe('ellipse');
    expect(hit.from).toBeCloseTo(330 / 360, 8);
    expect(hit.to).toBeCloseTo(1, 8);
    expect(doc.deleteDissectSection(hit)).toBe(true);
    const arc = doc.objects.find((item) => item.id === id)!;
    expect(arc.type).toBe('arc');
    expect(arc.width).toBe(20);
    expect(arc.height).toBe(20);
    expect(arc.arcSweep).toBeCloseTo(330, 8);
    const saved = parseProject(serializeProject(doc, 'Curve'));
    doc.undo();
    expect(doc.objects).toEqual(before);
    doc.redo();
    expect(doc.objects).toEqual(saved.objects);
  });
  it('trims an arc against straight boundaries without converting it to Béziers', () => {
    const doc = createDocument();
    line(doc, [0, -15], [0, 15]);
    const id = doc.addArc(
      { x: -10, y: -10, width: 20, height: 20, rotation: 0 },
      0,
      180,
    );
    const hit = findDissectSection(
      doc.objects,
      doc.objects,
      { x: 7.0710678119, y: 7.0710678119 },
      0.01,
    )!;
    expect(hit.kind).toBe('ellipse');
    expect(hit.to).toBeCloseTo(0.5, 8);
    expect(doc.deleteDissectSection(hit)).toBe(true);
    expect(doc.objects.find((item) => item.id === id)).toMatchObject({
      type: 'arc',
      arcStart: 90,
      arcSweep: 90,
    });
  });
  it('splits surviving Bézier runs without altering their control geometry', () => {
    const template = createDocument();
    line(template, [0, 0], [10, 0]);
    const curve = {
      ...template.objects[0],
      type: 'path' as const,
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      rotation: 0,
      basis: { x: 0, y: 0, width: 10, height: 10 },
      nodes: [
        { x: 0, y: 0, out: { x: 0, y: 10 } },
        { x: 10, y: 0, in: { x: 10, y: 10 } },
      ],
      closed: false,
    };
    const doc = createDocument({
      layers: template.layers,
      activeLayerId: template.activeLayerId,
      objects: [curve],
    });
    line(doc, [2, -5], [2, 12]);
    line(doc, [8, -5], [8, 12]);
    // Put the curve above the crossing lines so the hovered outline is the target.
    const editable = [doc.objects[1], doc.objects[2], doc.objects[0]];
    const hit = findDissectSection(editable, editable, { x: 5, y: 7.5 }, 0.01)!;
    expect(hit.kind).toBe('cubic');
    expect(hit.from).toBeGreaterThan(0);
    expect(hit.to).toBeLessThan(1);
    expect(doc.deleteDissectSection(hit)).toBe(true);
    const paths = doc.objects.filter((object) => object.type === 'path');
    expect(paths).toHaveLength(2);
    expect(paths[0].nodes![0].out).toBeDefined();
    expect(paths[1].nodes![1].in).toBeDefined();
    expect(paths[0].nodes![1].x).toBeCloseTo(2, 8);
    expect(paths[1].nodes![0].x).toBeCloseTo(8, 8);
    const original = [
      { x: 0, y: 0 },
      { x: 0, y: 10 },
      { x: 10, y: 10 },
      { x: 10, y: 0 },
    ];
    for (const [result, start, end] of [
      [paths[0], 0, hit.from],
      [paths[1], hit.to, 1],
    ] as const) {
      const preserved = pathSegments(result)[0].curve;
      for (const fraction of [0, 0.25, 0.5, 0.75, 1]) {
        const expected = cubicAt(original, start + (end - start) * fraction);
        const actual = cubicAt(preserved, fraction);
        expect(actual.x).toBeCloseTo(expected.x, 10);
        expect(actual.y).toBeCloseTo(expected.y, 10);
      }
    }
    const saved = parseProject(serializeProject(doc, 'Bezier'));
    expect(saved.objects).toEqual(doc.objects);
    doc.undo();
    expect(doc.objects.filter((object) => object.type === 'path')).toHaveLength(
      1,
    );
  });
});

it.each([10, 30, 60])(
  'splits a straight segment of a mixed path at %i mm',
  (x) => {
    const doc = createDocument();
    const path = generatedPath(
      'Mixed',
      doc.activeLayerId,
      [
        { x: 0, y: 0 },
        { x: 100, y: 0, out: { x: 100, y: 15 } },
        { x: 105, y: 25 },
      ],
      false,
    );
    doc.insertGeneratedArtwork({ objects: [path], layers: [] });
    line(doc, [x, -10], [x, 10]);
    const section = findDissectSection(
      doc.objects,
      doc.objects,
      { x: 5, y: 0 },
      0.01,
    );
    if (section?.kind !== 'cubic')
      throw new Error('Expected mixed path section');
    expect(section.end.x).toBeCloseTo(x, 9);
    expect(curvedPreview(section).nodes![1].x).toBeCloseTo(x, 9);
    expect(doc.deleteDissectSection(section)).toBe(true);
    expect(doc.objects[0].nodes![0].x).toBeCloseTo(x, 9);
    expect(doc.objects[0].nodes![1].out).toEqual({ x: 100, y: 15 });
  },
);

it('retains the original stroke on both pieces after a straight cut', () => {
  const doc = createDocument();
  const id = line(doc, [0, 0], [40, 0]);
  const stroke = { width: 2, pattern: 'dashed' as const };
  doc.updateObject(id, { ...doc.objects[0], stroke });
  line(doc, [10, -5], [10, 5]);
  line(doc, [20, -5], [20, 5]);
  const section = findDissectSection(
    doc.objects,
    doc.objects,
    { x: 15, y: 0 },
    0.01,
  )!;
  expect(doc.deleteDissectSection(section)).toBe(true);
  expect(doc.objects.slice(0, 2).map((o) => o.stroke)).toEqual([
    stroke,
    stroke,
  ]);
});

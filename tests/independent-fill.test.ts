// Verifies derived fill geometry and independent document object behavior.
import paper from 'paper';
import { expect, it } from 'vitest';
import { createDocument } from '../src/document/document';
import { buildFillRegion } from '../src/geometry/fill-region';
import { containsFillPoint } from '../src/geometry/fill-hit';
import { parseProject, serializeProject } from '../src/io/project-json';
import { exportSvg, snapshotForExport } from '../src/io/export-svg';
import { exportPdf } from '../src/io/export-pdf';

it('makes an independent overlap that can move, copy, save and export', () => {
  const doc = createDocument();
  const a = doc.addRectangle({
    x: 0,
    y: 0,
    width: 40,
    height: 40,
    rotation: 0,
  });
  const b = doc.addRectangle({
    x: 20,
    y: 10,
    width: 40,
    height: 40,
    rotation: 0,
  });
  const first = doc.objects.find((object) => object.id === a)!;
  const second = doc.objects.find((object) => object.id === b)!;
  const region = buildFillRegion(first, [second], [], { x: 30, y: 20 })!;
  expect(region.bounds).toEqual({
    x: 20,
    y: 10,
    width: 20,
    height: 30,
    rotation: 0,
  });
  const id = doc.addFillRegion(
    region.bounds,
    region.contours,
    { color: '#3366cc', opacity: 0.5 },
    first.layerId,
  );
  const fill = doc.objects.find((object) => object.id === id)!;
  expect(containsFillPoint(fill, { x: 30, y: 20 })).toBe(true);
  expect(containsFillPoint(fill, { x: 10, y: 20 })).toBe(false);
  doc.updateRectangle(b, { ...second, x: 50 });
  expect(
    containsFillPoint(
      doc.objects.find((object) => object.id === id)!,
      { x: 30, y: 20 },
    ),
  ).toBe(true);
  const copy = doc.pasteObjects([fill], 5)[0];
  expect(
    containsFillPoint(
      doc.objects.find((object) => object.id === copy)!,
      { x: 25, y: 16 },
    ),
  ).toBe(true);
  const saved = serializeProject(doc, 'Independent fill');
  expect(
    parseProject(saved).objects.find((object) => object.id === copy)?.fill,
  ).toEqual(fill.fill);
  expect(exportSvg(snapshotForExport(doc))).toContain('stroke="none"');
  expect(exportPdf(snapshotForExport(doc))).toContain('f*');
});

it('keeps holes clear and isolates separate enclosed areas', () => {
  const doc = createDocument();
  doc.addRectangle({ x: 0, y: 0, width: 40, height: 40, rotation: 0 });
  doc.addRectangle({ x: 10, y: 10, width: 20, height: 20, rotation: 0 });
  const region = buildFillRegion(doc.objects[0], [], [doc.objects[1]], {
    x: 5,
    y: 5,
  })!;
  const id = doc.addFillRegion(
    region.bounds,
    region.contours,
    { color: '#000000', opacity: 1 },
    doc.activeLayerId,
  );
  const fill = doc.objects.find((object) => object.id === id)!;
  expect(containsFillPoint(fill, { x: 5, y: 5 })).toBe(true);
  expect(containsFillPoint(fill, { x: 20, y: 20 })).toBe(false);
});

it('converts safely resolvable older fills to selectable independent objects', async () => {
  const { detachLegacyFills } =
    await import('../src/document/detach-legacy-fills');
  const doc = createDocument();
  const outerId = doc.addRectangle({
    x: 0,
    y: 0,
    width: 40,
    height: 40,
    rotation: 0,
  });
  const innerId = doc.addRectangle({
    x: 10,
    y: 10,
    width: 20,
    height: 20,
    rotation: 0,
  });
  const outer = doc.objects[0];
  doc.updateObject(outerId, {
    ...outer,
    fill: { color: '#3366cc', opacity: 0.5, exclusions: [innerId] },
  });
  const migrated = detachLegacyFills({
    activeLayerId: doc.activeLayerId,
    layers: doc.layers,
    objects: doc.objects,
  });
  expect(migrated.objects).toHaveLength(3);
  expect(migrated.objects[0].fill).toBeUndefined();
  const fill = migrated.objects.find(
    (object) => object.type === 'fill-region',
  )!;
  expect(containsFillPoint(fill, { x: 5, y: 5 })).toBe(true);
  expect(containsFillPoint(fill, { x: 20, y: 20 })).toBe(false);
  expect(fill.fill).toEqual({ color: '#3366cc', opacity: 0.5 });
  const reopened = createDocument(migrated);
  expect(
    parseProject(serializeProject(reopened, 'Migrated')).objects,
  ).toHaveLength(3);
});

it('retains the curved boundary of a very small circle', () => {
  const doc = createDocument();
  const id = doc.addShape('circle', {
    x: 10,
    y: 10,
    width: 0.002,
    height: 0.002,
    rotation: 0,
  });
  const circle = doc.objects.find((object) => object.id === id)!;
  const inside = { x: 10.0016, y: 10.0016 };
  const geometry = buildFillRegion(circle, [], [], inside);
  expect(geometry).toBeDefined();
  const fillId = doc.addFillRegion(
    geometry!.bounds,
    geometry!.contours,
    { color: '#000000', opacity: 1 },
    circle.layerId,
  );
  const fill = doc.objects.find((object) => object.id === fillId)!;
  expect(containsFillPoint(fill, inside)).toBe(true);
  expect(containsFillPoint(fill, { x: 10.0019, y: 10.0019 })).toBe(false);
});

it('releases temporary Paper scopes after successful and empty fills', () => {
  const doc = createDocument();
  doc.addRectangle({ x: 0, y: 0, width: 40, height: 20, rotation: 0 });
  const scopes = (
    paper.PaperScope as typeof paper.PaperScope & {
      _scopes: Record<string, unknown>;
    }
  )._scopes;
  const before = Object.keys(scopes);
  for (const x of [10, 50, 10])
    buildFillRegion(doc.objects[0], [], [], { x, y: 10 });
  expect(Object.keys(scopes)).toEqual(before);
});

// Verifies enclosed fill boundaries stay connected to exact document outlines.
import { expect, it } from 'vitest';
import { createDocument } from '../src/document/document';
import {
  containsVisibleFill,
  enclosedFillBoundaries,
  findEnclosedFillTarget,
} from '../src/geometry/fill-hit';
import { parseProject, serializeProject } from '../src/io/project-json';
import { exportSvg, snapshotForExport } from '../src/io/export-svg';
import { exportPdf } from '../src/io/export-pdf';

it('finds nested regions independently of paint order and follows moved boundaries', () => {
  const doc = createDocument();
  const innerId = doc.addRectangle({
    x: 10,
    y: 10,
    width: 20,
    height: 20,
    rotation: 0,
  });
  const outerId = doc.addRectangle({
    x: 0,
    y: 0,
    width: 40,
    height: 40,
    rotation: 0,
  });
  const inner = doc.objects.find((item) => item.id === innerId)!;
  const outer = doc.objects.find((item) => item.id === outerId)!;
  expect(findEnclosedFillTarget(doc.objects, { x: 5, y: 5 })?.id).toBe(outerId);
  expect(findEnclosedFillTarget(doc.objects, { x: 20, y: 20 })?.id).toBe(
    innerId,
  );
  expect(enclosedFillBoundaries(outer, doc.objects, { x: 5, y: 5 })).toEqual([
    innerId,
  ]);
  const filled = {
    ...outer,
    fill: { color: '#3366cc', opacity: 1, exclusions: [innerId] },
  };
  doc.updateObject(outerId, filled);
  expect(containsVisibleFill(filled, { x: 20, y: 20 }, doc.objects)).toBe(
    false,
  );
  expect(containsVisibleFill(filled, { x: 5, y: 5 }, doc.objects)).toBe(true);
  doc.updateRectangle(innerId, { ...inner, x: 20 });
  expect(containsVisibleFill(filled, { x: 12, y: 20 }, doc.objects)).toBe(true);
  expect(containsVisibleFill(filled, { x: 35, y: 20 }, doc.objects)).toBe(
    false,
  );
  const saved = serializeProject(doc, 'Regions');
  expect(parseProject(saved).version).toBe(17);
  expect(
    parseProject(saved).objects.find((item) => item.id === outerId)?.fill,
  ).toEqual(filled.fill);
  const snapshot = snapshotForExport(doc);
  expect(exportSvg(snapshot)).toContain('<mask id="fill-mask-0"');
  expect(exportPdf(snapshot)).toContain('W* n');
  const pasted = doc.pasteObjects([...doc.objects], 50);
  expect(
    doc.objects.find((item) => item.id === pasted[1])?.fill?.exclusions,
  ).toEqual([pasted[0]]);
});

it('recognizes a rotated curved boundary inside a larger closed outline', () => {
  const doc = createDocument();
  doc.addRectangle({ x: 0, y: 0, width: 100, height: 100, rotation: 0 });
  const inner = doc.addShape('ellipse', {
    x: 30,
    y: 40,
    width: 20,
    height: 10,
    rotation: 35,
    shear: 0.2,
  });
  expect(
    enclosedFillBoundaries(doc.objects[0], doc.objects, { x: 10, y: 10 }),
  ).toEqual([inner]);
  expect(findEnclosedFillTarget(doc.objects, { x: 40, y: 45 })?.id).toBe(inner);
});

it('stores an overlap using both live outlines and preserves it in exports and history', () => {
  const doc = createDocument();
  const firstId = doc.addRectangle({
    x: 0,
    y: 0,
    width: 40,
    height: 40,
    rotation: 0,
  });
  const secondId = doc.addRectangle({
    x: 20,
    y: 10,
    width: 40,
    height: 40,
    rotation: 0,
  });
  const first = doc.objects.find((item) => item.id === firstId)!;
  const second = doc.objects.find((item) => item.id === secondId)!;
  const filled = {
    ...first,
    fill: { color: '#3366cc', opacity: 1, inclusions: [secondId] },
  };
  doc.updateObject(firstId, filled);
  expect(containsVisibleFill(filled, { x: 30, y: 20 }, doc.objects)).toBe(true);
  expect(containsVisibleFill(filled, { x: 10, y: 20 }, doc.objects)).toBe(
    false,
  );
  doc.updateRectangle(secondId, { ...second, x: 30 });
  expect(containsVisibleFill(filled, { x: 25, y: 20 }, doc.objects)).toBe(
    false,
  );
  const saved = serializeProject(doc, 'Overlap');
  const parsed = parseProject(saved);
  expect(parsed.version).toBe(18);
  expect(parsed.objects[0].fill).toEqual(filled.fill);
  expect(exportSvg(snapshotForExport(doc))).toContain('clipPath');
  expect(exportPdf(snapshotForExport(doc))).toContain('W* n');
  const pasted = doc.pasteObjects([...doc.objects], 100);
  expect(
    doc.objects.find((item) => item.id === pasted[0])?.fill?.inclusions,
  ).toEqual([pasted[1]]);
  doc.undo();
  expect(doc.objects).toHaveLength(2);
  doc.redo();
  expect(doc.objects).toHaveLength(4);
  const alone = doc.pasteObjects([filled], 200);
  expect(
    doc.objects.find((item) => item.id === alone[0])?.fill,
  ).toBeUndefined();
});

it('round-trips multiple regions, copies their links and exports each colour', () => {
  const doc = createDocument();
  const firstId = doc.addRectangle({
    x: 0,
    y: 0,
    width: 40,
    height: 40,
    rotation: 0,
  });
  const secondId = doc.addRectangle({
    x: 20,
    y: 10,
    width: 40,
    height: 40,
    rotation: 0,
  });
  const first = doc.objects[0];
  doc.updateObject(firstId, {
    ...first,
    fill: { color: '#ff0000', opacity: 1, exclusions: [secondId] },
    fillRegions: [{ color: '#0000ff', opacity: 0.5, inclusions: [secondId] }],
  });
  const saved = serializeProject(doc, 'Three areas');
  const parsed = parseProject(saved);
  expect(parsed.version).toBe(19);
  expect(parsed.objects[0].fillRegions).toEqual([
    { color: '#0000ff', opacity: 0.5, inclusions: [secondId] },
  ]);
  const svg = exportSvg(snapshotForExport(doc));
  expect(svg).toContain('#ff0000');
  expect(svg).toContain('#0000ff');
  const pdf = exportPdf(snapshotForExport(doc));
  expect(pdf).toContain('1 0 0 rg');
  expect(pdf).toContain('0 0 1 rg');
  const pasted = doc.pasteObjects([...doc.objects], 100);
  expect(
    doc.objects.find((item) => item.id === pasted[0])?.fillRegions?.[0]
      .inclusions,
  ).toEqual([pasted[1]]);
  const only = doc.pasteObjects([doc.objects[0]], 200);
  expect(
    doc.objects.find((item) => item.id === only[0])?.fillRegions,
  ).toBeUndefined();
  expect(() =>
    parseProject(saved.replace('"opacity": 0.5', '"opacity": 1.5')),
  ).toThrow();
});

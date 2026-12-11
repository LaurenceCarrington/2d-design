// Verifies independent gradient settings, geometry, project compatibility and vector shading.
import { expect, it } from 'vitest';
import { PDFDocument, PDFDict, PDFName } from 'pdf-lib';
import { createToolState } from '../src/app/tool-state';
import { createDocument, type ShapeFill } from '../src/document/document';
import { validFillGradient } from '../src/document/fill-gradient';
import { gradientFrame } from '../src/geometry/gradient-frame';
import { buildFillRegion } from '../src/geometry/fill-region';
import { containsFillPoint } from '../src/geometry/fill-hit';
import { previewContours } from '../src/geometry/preview-contours';
import { parseProject, serializeProject } from '../src/io/project-json';
import { exportSvg, snapshotForExport } from '../src/io/export-svg';
import { exportPdf } from '../src/io/export-pdf';
import { exportDxf } from '../src/io/export-dxf';

const fill = {
  color: '#ff0000',
  opacity: 0.75,
  gradient: { kind: 'linear', angle: 0, endColor: '#0000ff' },
} as const satisfies ShapeFill;

/** Creates an independent gradient ring using the same geometry as colour and pattern fill. */
function ring() {
  const doc = createDocument();
  doc.addRectangle({ x: -20, y: -10, width: 40, height: 20, rotation: 0 });
  doc.addRectangle({ x: -5, y: -5, width: 10, height: 10, rotation: 0 });
  const region = buildFillRegion(doc.objects[0], [], [doc.objects[1]], {
    x: -15,
    y: -8,
  })!;
  const id = doc.addFillRegion(
    region.bounds,
    region.contours,
    fill,
    doc.activeLayerId,
  );
  return { doc, id };
}

it('computes a physical angle over the entire bounding frame, with an elliptical radial alternative', () => {
  const bounds = { x: -20, y: -10, width: 40, height: 20 };
  expect(gradientFrame(bounds, fill.gradient)).toEqual({
    origin: { x: -20, y: 0 },
    xAxis: { x: 40, y: 0 },
    yAxis: { x: -0, y: 40 },
  });
  const vertical = gradientFrame(bounds, { ...fill.gradient, angle: 90 });
  expect(vertical.origin).toEqual({ x: 0, y: -10 });
  expect(vertical.xAxis.y).toBe(20);
  const diagonal = gradientFrame(bounds, { ...fill.gradient, angle: 45 });
  expect(diagonal.origin.x).toBeCloseTo(-15, 9);
  expect(diagonal.origin.y).toBeCloseTo(-15, 9);
  const radial = gradientFrame(bounds, { ...fill.gradient, kind: 'radial' });
  expect(radial).toEqual({
    origin: { x: 0, y: 0 },
    xAxis: { x: 20, y: 0 },
    yAxis: { x: 0, y: 10 },
  });
});

it('validates gradient fields and keeps all three paint tools independent', () => {
  expect(validFillGradient(fill.gradient)).toBe(true);
  expect(validFillGradient({ ...fill.gradient, angle: 360 })).toBe(false);
  expect(validFillGradient({ ...fill.gradient, endColor: 'blue' })).toBe(false);
  expect(validFillGradient({ ...fill.gradient, kind: 'conic' })).toBe(false);
  const tools = createToolState();
  const originalPattern = tools.getPatternFill();
  const originalColor = tools.getFill();
  tools.setGradientFill(fill);
  expect(tools.getGradientFill()).toEqual(fill);
  expect(tools.getPatternFill()).toEqual(originalPattern);
  expect(tools.getFill()).toEqual(originalColor);
  tools.setGradientFill({
    ...fill,
    gradient: { ...fill.gradient, angle: NaN },
  });
  expect(tools.getGradientFill()).toEqual(fill);
});

it('saves, copies, replaces, undoes and redoes gradient regions without altering outlines', () => {
  const { doc, id } = ring();
  const shape = doc.objects.find((o) => o.id === id)!;
  expect(shape.fill).toEqual(fill);
  expect(containsFillPoint(shape, { x: 0, y: 0 })).toBe(false);
  expect(containsFillPoint(shape, { x: -10, y: 0 })).toBe(true);
  doc.undo();
  expect(doc.objects).toHaveLength(2);
  doc.redo();
  expect(doc.objects.find((o) => o.id === id)?.fill).toEqual(fill);
  doc.updateObject(id, { ...shape, fill: { color: '#123456', opacity: 1 } });
  doc.undo();
  expect(doc.objects.find((o) => o.id === id)?.fill).toEqual(fill);
  const copy = doc.pasteObjects([shape], 6)[0];
  const project = parseProject(serializeProject(doc, 'Gradient'));
  expect(project.version).toBe(30);
  expect(project.objects.find((o) => o.id === copy)?.fill).toEqual(fill);
  expect(() =>
    parseProject(JSON.stringify({ ...project, version: 29 })),
  ).toThrow(/invalid/);
  const bad = JSON.parse(JSON.stringify(project));
  bad.objects.find((o: { id: string }) => o.id === id).fill.gradient.endColor =
    'bad';
  expect(() => parseProject(JSON.stringify(bad))).toThrow(/invalid/);
});

it('exports exact native SVG and PDF shading for linear and radial gradients', async () => {
  const { doc, id } = ring();
  const source = doc.objects.find((o) => o.id === id)!;
  for (const kind of ['linear', 'radial'] as const) {
    doc.updateObject(id, {
      ...source,
      fill: { ...fill, gradient: { ...fill.gradient, kind } },
    });
    const snapshot = snapshotForExport(doc);
    const svg = exportSvg(snapshot);
    expect(svg).toContain(
      kind === 'linear' ? '<linearGradient' : '<radialGradient',
    );
    expect(svg).toContain('stop-color="#ff0000"');
    expect(svg).toContain('stop-color="#0000ff"');
    expect(svg).toContain('fill="url(#fill-gradient-0)" fill-opacity="0.75"');
    const pdf = exportPdf(snapshot);
    expect(pdf).toContain('/Gradient0 sh');
    expect(pdf).toContain('/C0 [1 0 0] /C1 [0 0 1]');
    expect(pdf).toContain('W* n');
    const parsed = await PDFDocument.load(new TextEncoder().encode(pdf));
    const resources = parsed.getPage(0).node.Resources()!;
    const shadings = resources.lookup(PDFName.of('Shading'), PDFDict);
    const shading = shadings.lookup(PDFName.of('Gradient0'), PDFDict);
    expect(shading.get(PDFName.of('ShadingType'))?.toString()).toBe(
      kind === 'linear' ? '2' : '3',
    );
  }
  expect(() => exportDxf(snapshotForExport(doc))).toThrow(/Gradient fills/);
  expect(previewContours(doc)).toEqual([]);
  doc.updateLayerProperties(doc.activeLayerId, {
    name: 'Engrave',
    type: 'engrave',
    color: '#303030',
  });
  expect(() => previewContours(doc)).toThrow(/engraving depth/);
});

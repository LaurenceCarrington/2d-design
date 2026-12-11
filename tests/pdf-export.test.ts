// Verifies PDF structure, physical page dimensions, and bounded curve accuracy.
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { createDocument, type RectangleObject } from '../src/document/document';
import { heartCurves, shapeWorldPoint } from '../src/geometry/shape-geometry';
import { exportPdf, PDF_CURVE_TOLERANCE_MM } from '../src/io/export-pdf';
import { snapshotForExport, type ExportSnapshot } from '../src/io/export-svg';

type Point = { x: number; y: number };
const MM_PER_POINT = 25.4 / 72;

/** Reads uncompressed path commands from the PDF content stream. */
function commands(pdf: string): string[] {
  const match = /stream\n([\s\S]*?)endstream/.exec(pdf);
  if (!match) throw new Error('Missing PDF content stream');
  return match[1].trim().split('\n');
}

/** Converts one PDF point back into document millimetres. */
function worldPoint(x: number, y: number, snapshot: ExportSnapshot): Point {
  return {
    x: snapshot.bounds.x + x * MM_PER_POINT,
    y: snapshot.bounds.y + snapshot.bounds.height - y * MM_PER_POINT,
  };
}

/** Evaluates a PDF cubic in document millimetres. */
function cubic(points: readonly Point[], t: number): Point {
  const u = 1 - t;
  return {
    x:
      u ** 3 * points[0].x +
      3 * u * u * t * points[1].x +
      3 * u * t * t * points[2].x +
      t ** 3 * points[3].x,
    y:
      u ** 3 * points[0].y +
      3 * u * u * t * points[1].y +
      3 * u * t * t * points[2].y +
      t ** 3 * points[3].y,
  };
}

/** Checks each PDF cubic against the corresponding exact transformed conic. */
function expectConicAccuracy(
  shape: RectangleObject,
  snapshot: ExportSnapshot,
  pdf: string,
): void {
  const paths = commands(pdf);
  const move = paths.find((line) => line.endsWith(' m'));
  if (!move) throw new Error('Missing conic start');
  const first = move.split(' ').map(Number);
  let previous = worldPoint(first[0], first[1], snapshot);
  const curves = paths.filter((line) => line.endsWith(' c'));
  const start = shape.type === 'arc' ? (shape.arcStart! * Math.PI) / 180 : 0;
  const sweep =
    shape.type === 'arc' ? (shape.arcSweep! * Math.PI) / 180 : 2 * Math.PI;
  expect(curves.length).toBeGreaterThan(0);
  curves.forEach((line, index) => {
    const numbers = line.split(' ').slice(0, 6).map(Number);
    const c1 = worldPoint(numbers[0], numbers[1], snapshot);
    const c2 = worldPoint(numbers[2], numbers[3], snapshot);
    const end = worldPoint(numbers[4], numbers[5], snapshot);
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const angle = start + sweep * ((index + t) / curves.length);
      const exact = shapeWorldPoint(shape, {
        x: shape.x + shape.width * (0.5 + 0.5 * Math.cos(angle)),
        y: shape.y + shape.height * (0.5 + 0.5 * Math.sin(angle)),
      });
      const actual = cubic([previous, c1, c2, end], t);
      expect(
        Math.hypot(actual.x - exact.x, actual.y - exact.y),
      ).toBeLessThanOrEqual(PDF_CURVE_TOLERANCE_MM + 1e-8);
    }
    previous = end;
  });
}

describe('physical vector PDF export', () => {
  it('parses independently and retains physical page size, visible layers, and line paths', async () => {
    const document = createDocument();
    document.addRectangle({
      x: 10.125,
      y: -2.5,
      width: 20,
      height: 10,
      rotation: 0,
    });
    const hidden = document.addLayer();
    document.addRectangle({
      x: 1000,
      y: 1000,
      width: 20,
      height: 10,
      rotation: 0,
    });
    document.setLayerVisible(hidden, false);
    const snapshot = snapshotForExport(document);
    const pdf = exportPdf(snapshot);
    const parsed = await PDFDocument.load(new TextEncoder().encode(pdf), {
      throwOnInvalidObject: true,
    });
    expect(parsed.getPageCount()).toBe(1);
    const size = parsed.getPage(0).getSize();
    expect(size.width * MM_PER_POINT).toBeCloseTo(21, 10);
    expect(size.height * MM_PER_POINT).toBeCloseTo(11, 10);
    expect(pdf).not.toContain('/Subtype /Image');
    const paths = commands(pdf);
    expect(paths.filter((line) => line === 'S')).toHaveLength(1);
    expect(paths.filter((line) => line.endsWith(' l'))).toHaveLength(3);
    expect(paths).toContain('h');
    expect(
      Number(paths.find((line) => line.endsWith(' w'))!.split(' ')[0]) *
        MM_PER_POINT,
    ).toBeCloseTo(0.1, 10);
  });

  it.each([
    { type: 'circle' as const, width: 100, height: 100, rotation: 0, shear: 0 },
    {
      type: 'ellipse' as const,
      width: 1200,
      height: 800,
      rotation: 33,
      shear: 1.4,
    },
    {
      type: 'arc' as const,
      width: 300,
      height: 80,
      rotation: 71,
      shear: -0.7,
      start: 23,
      sweep: 275,
    },
    {
      type: 'arc' as const,
      width: 140,
      height: 200,
      rotation: -43,
      shear: 0.6,
      start: 280,
      sweep: -270,
    },
  ])(
    'bounds curve approximation in document millimetres for $type',
    (sample) => {
      const document = createDocument();
      const bounds = {
        x: 15.125,
        y: -42.5,
        width: sample.width,
        height: sample.height,
        rotation: sample.rotation,
        shear: sample.shear,
      };
      if (sample.type === 'arc')
        document.addArc(bounds, sample.start!, sample.sweep!);
      else document.addShape(sample.type, bounds);
      const snapshot = snapshotForExport(document);
      const pdf = exportPdf(snapshot);
      expectConicAccuracy(snapshot.objects[0], snapshot, pdf);
      expect(commands(pdf).includes('h')).toBe(sample.type !== 'arc');
    },
  );

  it('keeps original heart Bézier control points under an affine transform', () => {
    const document = createDocument();
    document.addShape('heart', {
      x: 10,
      y: 20,
      width: 60,
      height: 80,
      rotation: 37,
      shear: 0.6,
    });
    const snapshot = snapshotForExport(document);
    const shape = snapshot.objects[0];
    const curve = commands(exportPdf(snapshot)).find((line) =>
      line.endsWith(' c'),
    )!;
    const nums = curve.split(' ').slice(0, 6).map(Number);
    const actual = [
      worldPoint(nums[0], nums[1], snapshot),
      worldPoint(nums[2], nums[3], snapshot),
      worldPoint(nums[4], nums[5], snapshot),
    ];
    const expected = heartCurves(shape)[0]
      .slice(1)
      .map((point) => shapeWorldPoint(shape, point));
    actual.forEach((point, index) => {
      expect(point.x).toBeCloseTo(expected[index].x, 10);
      expect(point.y).toBeCloseTo(expected[index].y, 10);
    });
  });

  it('rejects pages beyond the supported physical PDF size', () => {
    const document = createDocument();
    document.addRectangle({ x: 0, y: 0, width: 6000, height: 10, rotation: 0 });
    expect(() => exportPdf(snapshotForExport(document))).toThrow('too large');
  });
});

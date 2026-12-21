// Checks export units, visible layers, and exact vector geometry independently of the browser.
import { describe, expect, it } from 'vitest';
import { createDocument, type RectangleObject } from '../src/document/document';
import { heartCurves, shapeWorldPoint } from '../src/geometry/shape-geometry';
import { snapshotForExport, exportSvg } from '../src/io/export-svg';
import { exportDxf } from '../src/io/export-dxf';

type Pair = { code: number; value: string };
/** Parses the entity section as DXF group-code/value pairs. */
function entities(text: string): Pair[][] {
  const lines = text.trimEnd().split('\n'),
    pairs: Pair[] = [];
  expect(lines.length % 2).toBe(0);
  for (let index = 0; index < lines.length; index += 2)
    pairs.push({ code: Number(lines[index]), value: lines[index + 1] });
  const start = pairs.findIndex(
    (pair, index) =>
      pair.code === 0 &&
      pair.value === 'SECTION' &&
      pairs[index + 1]?.value === 'ENTITIES',
  );
  expect(start).toBeGreaterThan(0);
  const out: Pair[][] = [];
  for (
    let index = start + 2;
    index < pairs.length && pairs[index].value !== 'ENDSEC';
    index++
  ) {
    if (pairs[index].code === 0) out.push([]);
    out.at(-1)!.push(pairs[index]);
  }
  return out;
}
/** Reads the first numeric group value from an entity. */
function number(tags: Pair[], code: number): number {
  const value = tags.find((tag) => tag.code === code)?.value;
  if (value === undefined) throw new Error(`Missing DXF group ${code}`);
  return Number(value);
}
/** Evaluates a document ellipse point in DXF world coordinates. */
function expectedPoint(
  shape: RectangleObject,
  parameter: number,
): { x: number; y: number } {
  const point = shapeWorldPoint(shape, {
    x: shape.x + shape.width * (0.5 + 0.5 * Math.cos(parameter)),
    y: shape.y + shape.height * (0.5 + 0.5 * Math.sin(parameter)),
  });
  return { x: point.x, y: -point.y };
}
/** Evaluates a native DXF ellipse from its major axis and minor-axis ratio. */
function dxfEllipsePoint(
  tags: Pair[],
  parameter: number,
): { x: number; y: number } {
  const cx = number(tags, 10),
    cy = number(tags, 20),
    ax = number(tags, 11),
    ay = number(tags, 21),
    ratio = number(tags, 40);
  return {
    x: cx + ax * Math.cos(parameter) - ay * ratio * Math.sin(parameter),
    y: cy + ay * Math.cos(parameter) + ax * ratio * Math.sin(parameter),
  };
}

it('exports only visible artwork, including locked layers, with millimetre SVG dimensions', () => {
  const document = createDocument();
  document.renameLayer('layer-1', 'Cut & <engrave>');
  document.addRectangle({
    x: 10.125,
    y: -2.5,
    width: 20,
    height: 10,
    rotation: 0,
  });
  document.setLayerLocked('layer-1', true);
  const hidden = document.addLayer();
  document.addRectangle({
    x: 1000,
    y: 1000,
    width: 20,
    height: 10,
    rotation: 0,
  });
  document.setLayerVisible(hidden, false);
  const snapshot = snapshotForExport(document),
    svg = exportSvg(snapshot);
  expect(snapshot.objects).toHaveLength(1);
  expect(snapshot.bounds).toEqual({ x: 9.625, y: -3, width: 21, height: 11 });
  expect(svg).toContain('width="21mm" height="11mm" viewBox="9.625 -3 21 11"');
  expect(svg).toContain('data-layer="Cut &amp; &lt;engrave&gt;"');
  expect(svg).not.toContain('1000');
  expect(svg).not.toMatch(/selection|grid|workspace/);
  document.setLayerVisible('layer-1', false);
  expect(() => snapshotForExport(document)).toThrow('no visible artwork');
});

it('writes native circles, arcs, straight paths and precise millimetre DXF coordinates', () => {
  const document = createDocument();
  document.addShape('line', {
    x: 12.3456789012345,
    y: -2.25,
    width: 20,
    height: 0,
    rotation: 0,
  });
  document.addShape('circle', {
    x: 20,
    y: 30,
    width: 40,
    height: 40,
    rotation: 0,
  });
  document.addArc(
    { x: -10, y: -10, width: 20, height: 20, rotation: 0 },
    0,
    90,
  );
  document.addShape('rectangle', {
    x: 5,
    y: 6,
    width: 4,
    height: 7,
    rotation: 0,
  });
  const dxf = exportDxf(snapshotForExport(document)),
    items = entities(dxf);
  expect(dxf).toMatch(/\$INSUNITS\n70\n4\n/);
  expect(items.map((item) => item[0].value)).toEqual([
    'LINE',
    'CIRCLE',
    'ARC',
    'LWPOLYLINE',
  ]);
  expect(number(items[0], 10)).toBe(12.3456789012345);
  expect(number(items[0], 20)).toBe(2.25);
  expect(number(items[1], 40)).toBe(20);
  expect(number(items[2], 50)).toBe(270);
  expect(number(items[2], 51)).toBe(0);
  expect(number(items[3], 70)).toBe(1);
});

it('keeps separately named layers distinct when DXF names need sanitizing', () => {
  const document = createDocument();
  document.renameLayer('layer-1', 'Cut/A');
  document.addRectangle({ x: 0, y: 0, width: 10, height: 10, rotation: 0 });
  const second = document.addLayer();
  document.renameLayer(second, 'Cut?A');
  document.addRectangle({ x: 20, y: 0, width: 10, height: 10, rotation: 0 });
  const items = entities(exportDxf(snapshotForExport(document)));
  const names = items.map((item) => item.find((tag) => tag.code === 8)?.value);
  expect(new Set(names)).toEqual(new Set(['Cut_A', 'Cut_A_2']));
});

describe('exact affine ellipse and arc export', () => {
  it.each([270, -270, 45, -45])(
    'preserves native circular arc endpoints and direction for sweep %s',
    (sweep) => {
      const document = createDocument();
      document.addArc(
        { x: 17, y: -8, width: 54, height: 54, rotation: 37 },
        20,
        sweep,
      );
      const shape = document.objects[0],
        tags = entities(exportDxf(snapshotForExport(document)))[0];
      expect(tags[0].value).toBe('ARC');
      const start = number(tags, 50),
        end = number(tags, 51);
      const span = (((end - start) % 360) + 360) % 360;
      expect(span).toBeCloseTo(Math.abs(sweep), 10);
      for (const fraction of [0, 0.25, 0.5, 0.75, 1]) {
        const angle = ((start + span * fraction) * Math.PI) / 180;
        const actual = {
          x: number(tags, 10) + number(tags, 40) * Math.cos(angle),
          y: number(tags, 20) + number(tags, 40) * Math.sin(angle),
        };
        const t =
          ((20 + (sweep > 0 ? 1 - fraction : fraction) * sweep) * Math.PI) /
          180;
        const expected = expectedPoint(shape, t);
        expect(actual.x).toBeCloseTo(expected.x, 10);
        expect(actual.y).toBeCloseTo(expected.y, 10);
      }
    },
  );
  it.each([220, -220, 70, -70])(
    'preserves a rotated, sheared arc with sweep %s',
    (sweep) => {
      const document = createDocument();
      document.addArc(
        {
          x: 10,
          y: -40,
          width: 94.5,
          height: 31.25,
          rotation: 37,
          shear: 0.42,
        },
        43,
        sweep,
      );
      const shape = document.objects[0],
        tags = entities(exportDxf(snapshotForExport(document)))[0];
      expect(tags[0].value).toBe('ELLIPSE');
      const start = number(tags, 41),
        end = number(tags, 42);
      for (const fraction of [0, 0.2, 0.5, 0.8, 1]) {
        const expected = expectedPoint(
          shape,
          ((43 + (sweep > 0 ? 1 - fraction : fraction) * sweep) * Math.PI) /
            180,
        );
        const actual = dxfEllipsePoint(tags, start + fraction * (end - start));
        expect(actual.x).toBeCloseTo(expected.x, 9);
        expect(actual.y).toBeCloseTo(expected.y, 9);
      }
    },
  );
  it.each([220, -220, 70, -70])(
    'preserves mirrored sheared arc geometry in DXF for sweep %s',
    (sweep) => {
      const document = createDocument();
      document.addArc(
        {
          x: 10,
          y: -40,
          width: 94.5,
          height: 31.25,
          rotation: 37,
          shear: 0.42,
          mirrored: true,
        },
        43,
        sweep,
      );
      const shape = document.objects[0],
        tags = entities(exportDxf(snapshotForExport(document)))[0];
      expect(tags[0].value).toBe('ELLIPSE');
      const start = number(tags, 41),
        end = number(tags, 42);
      for (const fraction of [0, 0.2, 0.5, 0.8, 1]) {
        const t =
          ((43 + (sweep > 0 ? fraction : 1 - fraction) * sweep) * Math.PI) /
          180;
        const expected = expectedPoint(shape, t);
        const actual = dxfEllipsePoint(tags, start + fraction * (end - start));
        expect(actual.x).toBeCloseTo(expected.x, 9);
        expect(actual.y).toBeCloseTo(expected.y, 9);
      }
    },
  );
  it('preserves a full sheared ellipse and refuses unsupported extreme aspect ratios', () => {
    const document = createDocument();
    document.addShape('ellipse', {
      x: 3,
      y: 8,
      width: 80,
      height: 20,
      rotation: -32,
      shear: -0.3,
    });
    const tags = entities(exportDxf(snapshotForExport(document)))[0];
    expect(tags[0].value).toBe('ELLIPSE');
    expect(number(tags, 41)).toBe(0);
    expect(number(tags, 42)).toBe(2 * Math.PI);
    const thin = createDocument();
    thin.addShape('ellipse', {
      x: 0,
      y: 0,
      width: 100,
      height: 0.000001,
      rotation: 0,
    });
    expect(() => exportDxf(snapshotForExport(thin))).toThrow('aspect ratio');
  });
});

it('retains legacy Bézier hearts as exact cubic DXF spline controls', () => {
  const document = createDocument();
  document.addShape('heart', {
    x: -8,
    y: 11,
    width: 40,
    height: 30,
    rotation: 32,
    shear: 0.1,
  });
  const shape = document.objects[0],
    tags = entities(exportDxf(snapshotForExport(document)))[0];
  expect(tags[0].value).toBe('SPLINE');
  expect(number(tags, 71)).toBe(3);
  expect(number(tags, 72)).toBe(23);
  expect(number(tags, 73)).toBe(19);
  const xs = tags
    .filter((tag) => tag.code === 10)
    .map((tag) => Number(tag.value));
  const ys = tags
    .filter((tag) => tag.code === 20)
    .map((tag) => Number(tag.value));
  const source = heartCurves(shape)[0][0],
    expected = shapeWorldPoint(shape, source);
  expect(xs[0]).toBeCloseTo(expected.x, 12);
  expect(ys[0]).toBeCloseTo(-expected.y, 12);
  expect(xs.at(-1)).toBeCloseTo(xs[0], 12);
  expect(ys.at(-1)).toBeCloseTo(ys[0], 12);
});

it('exports only the original outline beneath an independent solid fill', () => {
  const doc = createDocument();
  const bounds = { x: 0, y: 0, width: 40, height: 20, rotation: 0 };
  doc.addRectangle(bounds);
  const outline = entities(exportDxf(snapshotForExport(doc)));
  doc.addFillRegion(
    bounds,
    [
      [
        { x: 0, y: 0 },
        { x: 40, y: 0 },
        { x: 40, y: 20 },
        { x: 0, y: 20 },
      ],
    ],
    { color: '#112233', opacity: 1 },
    doc.activeLayerId,
  );
  expect(entities(exportDxf(snapshotForExport(doc)))).toEqual(outline);
});

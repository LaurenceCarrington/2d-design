// Verifies clipped line patterns, physical spacing, project persistence and fabrication export.
import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { createDocument, type ShapeFill } from '../src/document/document';
import {
  DEFAULT_FILL_PATTERN,
  FILL_PATTERN_OPTIONS,
  isBasicFillPattern,
  validFillPattern,
} from '../src/document/fill-pattern';
import { createToolState } from '../src/app/tool-state';
import { buildFillRegion } from '../src/geometry/fill-region';
import { containsFillPoint } from '../src/geometry/fill-hit';
import {
  patternFillSegments,
  worldHatchSegment,
} from '../src/geometry/pattern-fill';
import { patternTile } from '../src/geometry/pattern-tile';
import { previewContours } from '../src/geometry/preview-contours';
import { parseProject, serializeProject } from '../src/io/project-json';
import { exportSvg, snapshotForExport } from '../src/io/export-svg';
import { exportPdf } from '../src/io/export-pdf';
import { exportDxf } from '../src/io/export-dxf';

const fill = {
  color: '#3366cc',
  opacity: 0.6,
  pattern: { kind: 'hatch', angle: 0, spacing: 4, width: 0.5 },
} as const satisfies ShapeFill;

/** Creates a detached rectangular ring; underlying cutting outlines remain separate objects. */
function ring(style: ShapeFill = fill) {
  const doc = createDocument();
  doc.addRectangle({ x: -20, y: -20, width: 40, height: 40, rotation: 0 });
  doc.addRectangle({ x: -10, y: -10, width: 20, height: 20, rotation: 0 });
  const region = buildFillRegion(doc.objects[0], [], [doc.objects[1]], {
    x: -15,
    y: -15,
  })!;
  const id = doc.addFillRegion(
    region.bounds,
    region.contours,
    style,
    doc.activeLayerId,
  );
  return { doc, id };
}

describe('pattern fill geometry', () => {
  it('clips evenly spaced horizontal lines to the connected region and its holes', () => {
    const { doc, id } = ring();
    const shape = doc.objects.find((object) => object.id === id)!;
    const visible = new Map(doc.objects.map((o) => [o.id, o]));
    const lines = patternFillSegments(shape, fill, visible);
    expect(lines).toHaveLength(15);
    expect(lines[0]).toEqual([
      { x: -20, y: -18 },
      { x: 20, y: -18 },
    ]);
    expect(lines.filter(([p]) => p.y === -6)).toEqual([
      [
        { x: -20, y: -6 },
        { x: -10, y: -6 },
      ],
      [
        { x: 10, y: -6 },
        { x: 20, y: -6 },
      ],
    ]);
    for (const [a, b] of lines) {
      expect(Number.isInteger((a.y + 18) / 4)).toBe(true);
      expect(a.y).toBe(b.y);
      expect(containsFillPoint(shape, { x: (a.x + b.x) / 2, y: a.y })).toBe(
        true,
      );
    }
    const cross = {
      ...fill,
      pattern: { ...fill.pattern, kind: 'crosshatch' as const },
    };
    const crossed = patternFillSegments(shape, cross, visible);
    expect(crossed).toHaveLength(30);
    expect(
      crossed.slice(lines.length).every(([a, b]) => Math.abs(a.x - b.x) < 1e-8),
    ).toBe(true);
  });

  it('moves and rotates the pattern with its fill while preserving the pitch', () => {
    const { doc, id } = ring();
    const original = doc.objects.find((object) => object.id === id)!;
    doc.updateRectangle(id, { ...original, x: 50, y: 20, rotation: 90 });
    const shape = doc.objects.find((object) => object.id === id)!;
    const lines = patternFillSegments(
      shape,
      fill,
      new Map(doc.objects.map((o) => [o.id, o])),
    );
    expect(lines).toHaveLength(15);
    const [a, b] = worldHatchSegment(shape, lines[0]);
    expect(a.x).toBeCloseTo(b.x, 8);
    expect(Math.abs(a.y - b.y)).toBeCloseTo(40, 8);
    expect(a.x).toBeCloseTo(88, 8);
  });

  it('clips legacy fill references and curved outlines without altering the original circle', () => {
    const doc = createDocument();
    doc.addRectangle({ x: 0, y: 0, width: 20, height: 20, rotation: 0 });
    doc.addShape('circle', { x: 0, y: 0, width: 20, height: 20, rotation: 0 });
    const [rect, circle] = doc.objects;
    const visible = new Map(doc.objects.map((o) => [o.id, o]));
    const included = { ...fill, inclusions: [circle.id] };
    const lines = patternFillSegments(rect, included, visible);
    expect(lines).toHaveLength(5);
    const [a, b] = lines[0];
    expect(a.x).toBeCloseTo(4, 2);
    expect(b.x).toBeCloseTo(16, 2);
    expect(doc.objects[1]).toEqual(circle);
    expect(patternFillSegments(rect, included, new Map())).toEqual([]);
  });

  it('validates limits and keeps solid and patterned settings independent', () => {
    const tools = createToolState();
    expect(validFillPattern(DEFAULT_FILL_PATTERN)).toBe(true);
    expect(validFillPattern({ ...DEFAULT_FILL_PATTERN, spacing: 0 })).toBe(
      false,
    );
    expect(validFillPattern({ ...DEFAULT_FILL_PATTERN, width: 5 })).toBe(false);
    tools.setPatternFill(fill);
    expect(tools.getPatternFill()).toEqual(fill);
    tools.setFill('#112233', 1);
    expect(tools.getPatternFill()).toEqual(fill);
    tools.setPatternFill({ ...fill, pattern: { ...fill.pattern, angle: NaN } });
    expect(tools.getPatternFill()).toEqual(fill);
  });
});

it('round-trips pattern metadata, undo/redo, copy and validates project versions', () => {
  const { doc, id } = ring();
  const shape = doc.objects.find((object) => object.id === id)!;
  doc.undo();
  expect(doc.objects).toHaveLength(2);
  doc.redo();
  expect(doc.objects.find((object) => object.id === id)?.fill).toEqual(fill);
  const copyId = doc.pasteObjects([shape], 5)[0];
  const project = parseProject(serializeProject(doc, 'Hatch'));
  expect(project.version).toBe(28);
  expect(project.objects.find((object) => object.id === copyId)?.fill).toEqual(
    fill,
  );
  expect(() =>
    parseProject(JSON.stringify({ ...project, version: 27 })),
  ).toThrow(/invalid/);
  const bad = JSON.parse(JSON.stringify(project));
  bad.objects.find((o: { id: string }) => o.id === id).fill.pattern.spacing = 0;
  expect(() => parseProject(JSON.stringify(bad))).toThrow(/invalid/);
});

it('exports real vector hatch lines and previews engraving without a solid fill', async () => {
  const { doc, id } = ring();
  doc.updateLayerProperties(doc.activeLayerId, {
    name: 'Engrave',
    type: 'engrave',
    color: '#303030',
  });
  const snapshot = snapshotForExport(doc);
  const svg = exportSvg(snapshot);
  expect(svg).toContain(
    'stroke="#3366cc" stroke-opacity="0.6" stroke-width="0.5"',
  );
  expect(svg).toContain('M -20 -18 L 20 -18');
  expect(svg).toContain('clip-rule="evenodd"');
  const pdf = exportPdf(snapshot);
  expect(pdf).toContain('/PatternFill0 gs');
  expect(pdf).toContain('/CA 0.6');
  expect(
    (await PDFDocument.load(new TextEncoder().encode(pdf))).getPageCount(),
  ).toBe(1);
  const dxf = exportDxf(snapshot);
  expect((dxf.match(/\nLINE\n/g) ?? []).length).toBe(15);
  const paths = previewContours(doc).filter((p) => p.id.startsWith(id));
  expect(paths).toHaveLength(15);
  expect(
    paths.every(
      (p) => !p.closed && !p.filledEngravingGroup && p.points.length === 2,
    ),
  ).toBe(true);
});

describe('expanded repeating motifs', () => {
  for (const { kind, label } of FILL_PATTERN_OPTIONS.filter(
    ({ kind }) => !isBasicFillPattern(kind),
  )) {
    it(`${label} repeats exact line geometry without duplicate seams`, () => {
      const doc = createDocument();
      const tile = patternTile(kind);
      const spacing = 4;
      doc.addRectangle({
        x: -10,
        y: -20,
        width: tile.width * spacing * 2,
        height: tile.height * spacing * 2,
        rotation: 0,
      });
      const shape = doc.objects[0];
      const style = {
        ...fill,
        pattern: { ...fill.pattern, kind, spacing, angle: 0 },
      };
      const lines = patternFillSegments(shape, style, new Map());
      const length = lines.reduce(
        (sum, [a, b]) => sum + Math.hypot(b.x - a.x, b.y - a.y),
        0,
      );
      const expected =
        tile.strokes.reduce(
          (sum, [a, b, c, d]) => sum + Math.hypot(c - a, d - b),
          0,
        ) *
        spacing *
        4;
      expect(lines.length).toBeGreaterThan(0);
      expect(length).toBeCloseTo(expected, 6);
    });

    it(`${label} clips to a rotated repeating region and preserves holes`, () => {
      const { doc, id } = ring();
      const original = doc.objects.find((o) => o.id === id)!;
      const style = { ...fill, pattern: { ...fill.pattern, kind, angle: 37 } };
      doc.updateObject(id, { ...original, fill: style });
      const shape = doc.objects.find((o) => o.id === id)!;
      const visible = new Map(doc.objects.map((o) => [o.id, o]));
      const lines = patternFillSegments(shape, style, visible);
      expect(lines.length).toBeGreaterThan(0);
      for (const [a, b] of lines) {
        expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThan(1e-9);
        for (const t of [0.1, 0.5, 0.9])
          expect(
            containsFillPoint(shape, {
              x: a.x + (b.x - a.x) * t,
              y: a.y + (b.y - a.y) * t,
            }),
          ).toBe(true);
      }
      const snapshot = snapshotForExport(doc);
      expect(exportSvg(snapshot)).toContain('stroke-linecap="round"');
      expect(exportPdf(snapshot)).toContain('1 J');
      expect((exportDxf(snapshot).match(/\nLINE\n/g) ?? []).length).toBe(
        lines.length,
      );
      const project = parseProject(serializeProject(doc, label));
      expect(project.version).toBe(29);
      expect(project.objects.find((o) => o.id === id)?.fill).toEqual(style);
      expect(() =>
        parseProject(JSON.stringify({ ...project, version: 28 })),
      ).toThrow(/invalid/);
      doc.updateLayerProperties(doc.activeLayerId, {
        name: 'Engrave',
        type: 'engrave',
        color: '#303030',
      });
      expect(
        previewContours(doc).filter((p) => p.id.startsWith(id)),
      ).toHaveLength(lines.length);
    });
  }
});

it('saves optional background paint and exports it under the pattern without adding fabrication lines', async () => {
  const background = { color: '#00ff00', opacity: 0.35 };
  const pattern = { ...fill.pattern, background };
  const { doc, id } = ring({ ...fill, pattern });
  const project = parseProject(serializeProject(doc, 'Two colours'));
  expect(project.version).toBe(31);
  expect(project.objects.find((o) => o.id === id)?.fill?.pattern).toEqual(
    pattern,
  );
  expect(() =>
    parseProject(JSON.stringify({ ...project, version: 30 })),
  ).toThrow(/invalid/);
  for (const bad of [
    { color: 'red', opacity: 1 },
    { ...background, opacity: 2 },
    { ...background, unexpected: true },
    null,
  ]) {
    expect(validFillPattern({ ...pattern, background: bad })).toBe(false);
  }
  const snapshot = snapshotForExport(doc);
  const svg = exportSvg(snapshot);
  expect(svg).toContain(
    'fill="#00ff00" fill-opacity="0.35" fill-rule="evenodd" stroke="none"',
  );
  expect(svg.indexOf('fill="#00ff00"')).toBeLessThan(
    svg.indexOf('stroke="#3366cc"'),
  );
  const pdf = exportPdf(snapshot);
  expect(pdf).toContain('0 1 0 rg');
  expect(pdf).toContain('/ca 0.35');
  expect(pdf).toContain('/CA 0.6');
  expect(
    (await PDFDocument.load(new TextEncoder().encode(pdf))).getPageCount(),
  ).toBe(1);
  expect(exportDxf(snapshot)).toEqual(exportDxf(snapshotForExport(ring().doc)));
});

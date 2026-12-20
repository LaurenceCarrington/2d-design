// Checks the generators through native insertion, persistence and document history.
import { exportSvg, snapshotForExport } from '../src/io/export-svg';
import { describe, it, expect } from 'vitest';
import { CATALOG, defaults } from '../src/geometry/generators/catalog';
import { detachLegacyFills } from '../src/document/detach-legacy-fills';
import { exportDxf } from '../src/io/export-dxf';
import { generate } from '../src/geometry/generators/geometry';
import { createDocument } from '../src/document/document';
import { prepareGeneratedArtwork } from '../src/document/generated-artwork';
import { serializeProject, parseProject } from '../src/io/project-json';
import { selectionBounds } from '../src/geometry/shape-geometry';
import { GENERATOR_TOOLS, TOOL_CATALOG } from '../src/ui/tool-catalog';

it('exposes every generator through the tool catalogue', () => {
  expect(Object.keys(GENERATOR_TOOLS)).toHaveLength(11);
  expect(new Set(Object.values(GENERATOR_TOOLS).map((t) => t.family))).toEqual(
    new Set(Object.keys(CATALOG)),
  );
  for (const tool of Object.values(GENERATOR_TOOLS))
    expect(TOOL_CATALOG[tool.id]).toBe(tool);
  expect(CATALOG.box.profiles.map((p) => p.id)).toEqual([
    'finger-box',
    'open-box',
  ]);
  expect(() =>
    generate('box', 'tab-slot', defaults(CATALOG.box.profiles[0])),
  ).toThrow(/available profile/);
});

describe('Box Joint', () => {
  for (const profile of CATALOG.box.profiles)
    it(profile.label, () => {
      const generated = generate('box', profile.id, defaults(profile));
      const design = createDocument();
      const artwork = prepareGeneratedArtwork(design, generated, {
        x: -12.125,
        y: 23.75,
      });
      design.insertGeneratedArtwork(artwork);
      expect(generated.parts.map((part) => part.name)).toEqual([
        'Front',
        'Back',
        'Left',
        'Right',
        'Base',
        ...(profile.id === 'finger-box' ? ['Top'] : []),
      ]);
      expect(design.objects).toHaveLength(generated.parts.length);
      expect(
        design.objects.every((obj) => obj.type === 'path' && obj.closed),
      ).toBe(true);
      const b = selectionBounds(design.objects);
      expect(b.width).toBeCloseTo(generated.bounds.width, 6);
      expect(b.height).toBeCloseTo(generated.bounds.height, 6);
      expect(b.x + b.width / 2).toBeCloseTo(-12.125, 6);
      expect(b.y + b.height / 2).toBeCloseTo(23.75, 6);
      expect(parseProject(serializeProject(design, 'Box')).objects).toEqual(
        design.objects,
      );
      design.undo();
      expect(design.objects).toHaveLength(0);
      expect(design.layers).toHaveLength(1);
      design.redo();
      expect(design.objects).toEqual(artwork.objects);
    });
});

it('preflights the active layer and rejects invalid dimensions', () => {
  const design = createDocument();
  const p = CATALOG.box.profiles[0];
  const r = generate('box', p.id, defaults(p));
  design.setLayerLocked(design.activeLayerId, true);
  expect(() => prepareGeneratedArtwork(design, r, { x: 0, y: 0 })).toThrow(
    /unlock/,
  );
  expect(design.objects).toHaveLength(0);
  expect(() => generate('box', p.id, { ...defaults(p), width: NaN })).toThrow(
    /width/i,
  );
});

for (const tool of Object.values(GENERATOR_TOOLS)) {
  const family = tool.family;
  for (const profile of CATALOG[family].profiles) {
    it('inserts, saves and undoes ' + profile.label, () => {
      const result = generate(family, profile.id, defaults(profile));
      const design = createDocument();
      const art = prepareGeneratedArtwork(design, result, { x: -24, y: 5 });
      design.insertGeneratedArtwork(art);
      expect(design.objects.length).toBeGreaterThan(0);
      const svg = exportSvg(snapshotForExport(design));
      expect(svg).not.toMatch(/NaN|Infinity|undefined/);
      if (family === 'qr') expect(svg).toContain('fill="#000000"');
      if (family === 'jigsaw') expect(svg).toMatch(/C[ -]?[0-9]/);
      expect(parseProject(serializeProject(design, 'Test')).objects).toEqual(
        design.objects,
      );
      expect(generate(family, profile.id, defaults(profile))).toEqual(result);
      design.undo();
      expect(design.objects).toHaveLength(0);
      design.redo();
      expect(design.objects).toEqual(art.objects);
    });
  }
}

it('shares puzzle seams, preserves curves and interlocks complementary divider slots', () => {
  const puzzle = generate(
    'jigsaw',
    'jigsaw',
    defaults(CATALOG.jigsaw.profiles[0]),
  );
  expect(puzzle.parts[0].contours).toHaveLength(8);
  const art = prepareGeneratedArtwork(createDocument(), puzzle, { x: 0, y: 0 });
  expect(art.objects[1].nodes?.some((n) => n.out)).toBe(true);
  const box = generate(
    'compartment',
    'compartment',
    defaults(CATALOG.compartment.profiles[0]),
  );
  expect(box.parts.length).toBe(12);
  expect(box.metrics.Compartments).toBe('20');
});

it('preserves exact bores and rejects incompatible sizes', () => {
  const v = defaults(CATALOG.gear.profiles[0]);
  const gear = generate('gear', 'gear', v);
  expect(gear.parts[0].contours[1]).toEqual({ center: [0, 0], radius: 3 });
  expect(gear.bounds.width).toBeCloseTo(52, 2);
  expect(() => generate('gear', 'gear', { ...v, bore: 50 })).toThrow(/bore/);
  expect(() => generate('gear', 'gear', { ...v, teeth: 20.5 })).toThrow(
    /whole/,
  );
  expect(() =>
    generate('hinge', 'paired', {
      ...defaults(CATALOG.hinge.profiles[0]),
      spacing: 0.5,
      width: 2000,
      height: 2000,
    }),
  ).toThrow();
});

it('leaves the QR quiet zone uncut, fills the modules and rejects blank content', () => {
  const profile = CATALOG.qr.profiles[0],
    v = defaults(profile);
  const qr = generate('qr', profile.id, { ...v, content: 'ABC', size: 29 });
  const artwork = prepareGeneratedArtwork(createDocument(), qr, {
    x: 14.5,
    y: 14.5,
  });
  expect(
    artwork.objects.every((object) => object.fill?.color === '#000000'),
  ).toBe(true);
  expect(selectionBounds(artwork.objects)).toMatchObject({
    x: 4,
    y: 4,
    width: 21,
    height: 21,
  });
  expect(() => generate('qr', profile.id, { ...v, content: '  ' })).toThrow(
    /text/,
  );
});

it('sizes the kerf coupon and graduated gauge from their nominal dimensions', () => {
  const result = generate('kerf', 'kerf', defaults(CATALOG.kerf.profiles[0]));
  expect(result.parts[0].contours).toHaveLength(11);
  expect(result.metrics['Kerf per cut']).toBe('Gap ÷ 11');
  const gauge = generate(
    'thickness',
    'thickness',
    defaults(CATALOG.thickness.profiles[0]),
  );
  expect(gauge.metrics['First slot']).toBe('2.800 mm');
  expect(gauge.metrics['Last slot']).toBe('3.200 mm');
});

it('keeps the sliding cover between the two rails with the requested play', () => {
  const box = generate(
    'sliding',
    'sliding',
    defaults(CATALOG.sliding.profiles[0]),
  );
  expect(box.parts).toHaveLength(11);
  expect(box.metrics.Lid).toBe('113.70 × 76.70 mm');
  expect(box.parts[5].contours[1]).toMatchObject({ radius: 6 });
});

it('varies the Voronoi design by seed and spaces openings inside the border', () => {
  const v = defaults(CATALOG.voronoi.profiles[0]);
  const cells = generate('voronoi', 'voronoi', v).parts[0].contours;
  expect(cells).toHaveLength(25);
  expect(
    generate('voronoi', 'voronoi', { ...v, seed: 43 }).parts[0].contours,
  ).not.toEqual(cells);
  for (const cell of cells.slice(1)) {
    expect(
      'points' in cell &&
        cell.points.every(([x, y]) => x >= 5 && y >= 5 && x <= 115 && y <= 55),
    ).toBe(true);
  }
});

it.each(CATALOG.qr.profiles)(
  'keeps filled $id modules attached after reopening',
  (profile) => {
    const doc = createDocument();
    const generated = generate('qr', profile.id, defaults(profile));
    doc.insertGeneratedArtwork(
      prepareGeneratedArtwork(doc, generated, { x: 10, y: 10 }),
    );
    const reopened = createDocument(
      detachLegacyFills(parseProject(serializeProject(doc, 'QR'))),
    );
    expect(reopened.objects).toEqual(doc.objects);
    expect(exportDxf(snapshotForExport(reopened))).toEqual(
      exportDxf(snapshotForExport(doc)),
    );
  },
);

// Checks the remaining box generator through native insertion, persistence and document history.
import { describe, it, expect } from 'vitest';
import { CATALOG, defaults } from '../src/geometry/generators/catalog';
import { generate } from '../src/geometry/generators/geometry';
import { createDocument } from '../src/document/document';
import { prepareGeneratedArtwork } from '../src/document/generated-artwork';
import { serializeProject, parseProject } from '../src/io/project-json';
import { selectionBounds } from '../src/geometry/shape-geometry';
import { GENERATOR_TOOLS, TOOL_CATALOG } from '../src/ui/tool-catalog';

it('only exposes the Box Joint tool and its two box profiles', () => {
  expect(Object.keys(GENERATOR_TOOLS)).toEqual(['generator-box']);
  expect(
    Object.values(TOOL_CATALOG)
      .filter((t) => t.group === 'generators')
      .map((t) => t.id),
  ).toEqual(['generator-box']);
  expect(Object.keys(CATALOG)).toEqual(['box']);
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

// Verifies world-space baseline placement, glyph spacing and editable project persistence.
import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import opentype from 'opentype.js';
import { createDocument } from '../src/document/document';
import { layoutPathText, textBaseline } from '../src/geometry/text-on-path';
import {
  measureGuide,
  projectGuide,
  sampleGuide,
  textTrack,
} from '../src/geometry/text-guide';
import { outlineText } from '../src/geometry/text-outline';
import { parseProject, serializeProject } from '../src/io/project-json';

const bytes = readFileSync('public/fonts/Lato-Regular.ttf');
const font = opentype.parse(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
);
const loaded = {
  font,
  definition: { name: 'Lato', id: 'lato', file: 'Lato-Regular.ttf' },
};

it('matches ordinary kerned glyph outlines along a straight baseline', () => {
  const text = 'AV A',
    size = 8;
  const regular = outlineText(
    font,
    text,
    2,
    10 - (font.ascender * size) / font.unitsPerEm,
    size,
  )!;
  const result = layoutPathText(loaded, text, size, [
    { x: 2, y: 10 },
    { x: 100, y: 10 },
  ]);
  result.outline.contours.forEach((c, i) =>
    c.forEach((n, j) => {
      const expected = regular.contours[i][j];
      for (const key of ['x', 'y'] as const)
        expect(n[key]).toBeCloseTo(expected[key], 10);
    }),
  );
  expect(() =>
    layoutPathText(loaded, text, size, [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ]),
  ).toThrow(/length/);
});
it('persists independent curved text and preserves its original guide', () => {
  const doc = createDocument();
  doc.addShape('circle', { x: 0, y: 0, width: 40, height: 40, rotation: 35 });
  const guide = doc.objects[0],
    baseline = textBaseline(guide);
  expect(baseline.at(-1)).toEqual(baseline[0]);
  const { outline } = layoutPathText(loaded, 'Circle', 8, baseline);
  const id = doc.addText(outline.bounds, 'Circle', 8, outline.contours, 'lato');
  doc.updateObject(id, { ...doc.objects[1], textBaseline: baseline });
  expect(parseProject(serializeProject(doc, 'Curve')).objects).toEqual(
    doc.objects,
  );
  expect(doc.objects[0]).toBe(guide);
  expect(() => layoutPathText(loaded, 'A\nB', 8, baseline)).toThrow(
    /single line/,
  );
});

it('moves text along a straight guide and changes perpendicular clearance in millimetres', () => {
  const points = [
    { x: 5, y: 10 },
    { x: 105, y: 10 },
  ];
  const { outline } = layoutPathText(loaded, 'AV', 8, points);
  const position = { start: 17.125, gap: 3.75 };
  const moved = layoutPathText(loaded, 'AV', 8, points, position).outline;
  moved.contours.forEach((c, i) =>
    c.forEach((p, j) => {
      const previous = outline.contours[i][j];
      expect(p.x - previous.x).toBeCloseTo(position.start, 12);
      expect(p.y - previous.y).toBeCloseTo(-position.gap, 12);
    }),
  );
  const doc = createDocument();
  const id = doc.addText(moved.bounds, 'AV', 8, moved.contours, 'lato');
  doc.updateObject(id, {
    ...doc.objects[0],
    textBaseline: points,
    textGuidePosition: position,
  });
  expect(parseProject(serializeProject(doc, 'Moved')).objects).toEqual(
    doc.objects,
  );
});

it('wraps text across a closed seam, including on an offset contour', () => {
  const doc = createDocument();
  doc.addShape('circle', { x: 0, y: 0, width: 40, height: 40, rotation: 0 });
  const points = textBaseline(doc.objects[0]);
  const track = textTrack(measureGuide(points), 2);
  const nearSeam = layoutPathText(loaded, 'AV', 8, points, {
    start: track.length - 2,
    gap: 2,
  });
  const wrapped = layoutPathText(loaded, 'AV', 8, points, {
    start: -2,
    gap: 2,
  });
  expect(wrapped).toEqual(nearSeam);
  const sample = sampleGuide(track, 1);
  expect(projectGuide(track, sample).start).toBeCloseTo(1, 10);
  expect(() => textTrack(measureGuide(points), -30)).toThrow(/tight/);
});

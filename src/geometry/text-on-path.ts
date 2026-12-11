// Places rigid glyph outlines and engraving strokes along a sampled document-space baseline.
import type { LoadedTextFont } from '../app/text-fonts';
import type {
  DocumentPoint,
  PathNode,
  RectangleObject,
  TextStrokePath,
  TextGuidePosition,
} from '../document/document';
import { guideStart, measureGuide, sampleGuide, textTrack } from './text-guide';
import { previewContour } from './preview-contours';
import { pathBasis } from './node-edit';
import {
  outlineText,
  textAdvanceWidth,
  type TextOutline,
} from './text-outline';
import { textStrokes } from './text-strokes';

/** Snapshots a guide in world millimetres. Only baseline measurement uses the 0.005 mm flattening tolerance. */
export function textBaseline(guide: RectangleObject): DocumentPoint[] {
  if (['text', 'fill-region', 'image'].includes(guide.type))
    throw new Error('Choose a single outline as the text guide.');
  const { points, closed } = previewContour(guide, 'score', 0.005);
  return closed ? [...points, points[0]] : [...points];
}

/** Measures advances along the polyline and transforms each whole glyph about its baseline midpoint. */
export function layoutPathText(
  loaded: LoadedTextFont,
  text: string,
  size: number,
  baseline: readonly DocumentPoint[],
  position?: TextGuidePosition,
): { outline: TextOutline; strokes?: TextStrokePath[] } {
  if (/[\r\n]/.test(text))
    throw new Error('Use a single line of text along a path.');
  const chars = Array.from(text.replace(/\t/g, '    '));
  const { font } = loaded,
    scale = size / font.unitsPerEm;
  const track = textTrack(measureGuide(baseline), position?.gap ?? 0);
  const width = textAdvanceWidth(font, text, size);
  if (width > track.length + 1e-9)
    throw new RangeError(
      'The text exceeds the guide length. Shorten the text or reduce its font size.',
    );
  const glyphs = chars.map((c) => font.charToGlyph(c));
  const contours: PathNode[][] = [],
    strokes: TextStrokePath[] = [];
  let cursor = guideStart(track, position?.start ?? 0, width);
  for (const [i, char] of chars.entries()) {
    const advance = (glyphs[i].advanceWidth ?? 0) * scale;
    const { x: cx, y: cy, ux, uy } = sampleGuide(track, cursor + advance / 2);
    const place = (p: DocumentPoint): DocumentPoint => ({
      x: cx + p.x * ux - p.y * uy,
      y: cy + p.x * uy + p.y * ux,
    });
    const node = (p: PathNode): PathNode => ({
      ...place(p),
      ...(p.in ? { in: place(p.in) } : {}),
      ...(p.out ? { out: place(p.out) } : {}),
    });
    const x = -advance / 2,
      y = -font.ascender * scale;
    const glyph = outlineText(font, char, x, y, size);
    if (glyph) {
      for (const contour of glyph.contours) contours.push(contour.map(node));
      if (loaded.strokes && loaded.paper)
        for (const stroke of textStrokes(
          font,
          loaded.strokes,
          loaded.paper,
          char,
          x,
          y,
          size,
        ))
          strokes.push({ ...stroke, nodes: stroke.nodes.map(node) });
    }
    cursor +=
      advance +
      (glyphs[i + 1]
        ? font.getKerningValue(glyphs[i], glyphs[i + 1]) * scale
        : 0);
  }
  if (!contours.length) throw new Error('Enter text with visible glyphs.');
  const bounds = {
    ...pathBasis({ nodes: contours.flat(), closed: false }),
    rotation: 0,
  };
  return {
    outline: { bounds, contours },
    ...(strokes.length ? { strokes } : {}),
  };
}

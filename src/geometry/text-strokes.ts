// Converts Vectora's original single-line glyph paths to exact millimetre Béziers.
import { disposePaperScope } from './paper-scope';
import type { Font } from 'opentype.js';
import type { StrokeFont } from '../app/text-fonts';
import type { PathNode, TextStrokePath } from '../document/document';

/** Lays out unfilled engraving strokes using the display font's kerning and advances. */
export function textStrokes(
  font: Font,
  strokes: StrokeFont,
  paper: typeof import('paper'),
  text: string,
  x: number,
  y: number,
  size: number,
): TextStrokePath[] {
  const scope = new paper.PaperScope();
  const result: TextStrokePath[] = [];
  const baseline = y + (font.ascender / font.unitsPerEm) * size;
  try {
    scope.setup(new scope.Size(1, 1));
    for (const [lineIndex, line] of text
      .replace(/\r\n?/g, '\n')
      .replace(/\t/g, '    ')
      .split('\n')
      .entries()) {
      const chars = Array.from(line);
      const glyphs = chars.map((character) => font.charToGlyph(character));
      let cursor = x;
      for (const [index, character] of chars.entries()) {
        const glyph = strokes.glyphs[character];
        if (!glyph)
          throw new Error(
            `This engraving font has no single-line path for “${character}”.`,
          );
        const source = new scope.CompoundPath({
          insert: false,
          pathData: glyph.path,
        });
        const factor = size / strokes.unitsPerEm;
        const lineY = baseline + lineIndex * size * 1.2;
        for (const path of source.children as paper.Path[]) {
          const nodes: PathNode[] = path.segments.map((segment) => {
            const px = cursor + segment.point.x * factor,
              py = lineY - segment.point.y * factor;
            return {
              x: px,
              y: py,
              ...(segment.handleIn.isZero()
                ? {}
                : {
                    in: {
                      x: px + segment.handleIn.x * factor,
                      y: py - segment.handleIn.y * factor,
                    },
                  }),
              ...(segment.handleOut.isZero()
                ? {}
                : {
                    out: {
                      x: px + segment.handleOut.x * factor,
                      y: py - segment.handleOut.y * factor,
                    },
                  }),
            };
          });
          if (nodes.length >= 2) result.push({ nodes, closed: path.closed });
        }
        source.remove();
        cursor += ((glyphs[index].advanceWidth ?? 0) * size) / font.unitsPerEm;
        if (glyphs[index + 1])
          cursor +=
            (font.getKerningValue(glyphs[index], glyphs[index + 1]) * size) /
            font.unitsPerEm;
      }
    }
  } finally {
    disposePaperScope(scope);
  }
  return result;
}

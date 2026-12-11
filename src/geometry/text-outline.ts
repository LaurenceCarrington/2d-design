// Converts a bundled font's glyphs to exact document-space cubic contours.
import type { Font, PathCommand } from 'opentype.js';
import type {
  PathNode,
  RectangleObject,
  TextStrokePath,
} from '../document/document';
import type { RectangleBounds } from '../document/rectangle';
import { shapeWorldPoint } from './shape-geometry';

/** Exact glyph contours and their immutable millimetre frame. */
export interface TextOutline {
  readonly bounds: RectangleBounds;
  readonly contours: readonly (readonly PathNode[])[];
}
/** Finds the original typing anchor from saved geometry without changing its frame. */
export function textOrigin(
  font: Font,
  object: RectangleObject,
): { x: number; y: number } {
  if (
    object.type !== 'text' ||
    !object.text ||
    !object.basis ||
    !object.fontSize
  )
    throw new Error('The text has invalid geometry.');
  if (object.textBaseline?.length) {
    const start = object.textBaseline[0];
    return {
      x: start.x,
      y: start.y - (font.ascender * object.fontSize) / font.unitsPerEm,
    };
  }
  const original = outlineText(
    font,
    object.text,
    0,
    0,
    object.fontSize,
    !object.fontId,
  );
  if (!original) throw new Error('The text has no visible outlines.');
  return {
    x: object.basis.x - original.bounds.x,
    y: object.basis.y - original.bounds.y,
  };
}
/** Reframes changed glyphs while retaining the exact existing affine transform. */
export function replaceTextGeometry(
  original: RectangleObject,
  outline: TextOutline,
  text: string,
  fontSize: number,
  fontId: string,
  strokePaths?: readonly TextStrokePath[],
): RectangleObject {
  const basis = original.basis;
  if (!basis) throw new Error('The text has invalid geometry.');
  const sx = original.width / basis.width,
    sy = original.height / basis.height;
  const width = outline.bounds.width * sx,
    height = outline.bounds.height * sy;
  const localCentre = {
    x:
      original.x + (outline.bounds.x + outline.bounds.width / 2 - basis.x) * sx,
    y:
      original.y +
      (outline.bounds.y + outline.bounds.height / 2 - basis.y) * sy,
  };
  const centre = shapeWorldPoint(original, localCentre);
  const { strokePaths: _oldStrokes, ...previous } = original;
  return {
    ...previous,
    x: centre.x - width / 2,
    y: centre.y - height / 2,
    width,
    height,
    text,
    fontSize,
    fontId,
    contours: outline.contours,
    basis: {
      x: outline.bounds.x,
      y: outline.bounds.y,
      width: outline.bounds.width,
      height: outline.bounds.height,
    },
    ...(strokePaths ? { strokePaths } : {}),
  };
}
/** Measures one line using Vectora's per-glyph advances and pair kerning. */
export function textAdvanceWidth(
  font: Font,
  text: string,
  size: number,
): number {
  const glyphs = Array.from(text.replace(/\t/g, '    '), (character) =>
    font.charToGlyph(character),
  );
  let width = 0;
  for (const [index, glyph] of glyphs.entries()) {
    width += ((glyph.advanceWidth ?? 0) * size) / font.unitsPerEm;
    if (glyphs[index + 1])
      width +=
        (font.getKerningValue(glyph, glyphs[index + 1]) * size) /
        font.unitsPerEm;
  }
  return width;
}
/** Converts quadratic font curves exactly to cubic Béziers, retaining closed contours. */
export function outlineText(
  font: Font,
  text: string,
  x: number,
  y: number,
  size: number,
  legacy = false,
): TextOutline | undefined {
  if (!text.trim()) return;
  for (const char of text) {
    if (char !== '\n' && char !== '\r' && char !== '\t' && !font.hasChar(char))
      throw new Error(`The bundled font does not support “${char}”.`);
  }
  const commands: PathCommand[] = [];
  const baseline = y + (font.ascender / font.unitsPerEm) * size;
  for (const [index, line] of text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .entries()) {
    if (legacy) {
      commands.push(
        ...font.getPath(
          line.replace(/\t/g, '    '),
          x,
          baseline + index * size * 1.2,
          size,
        ).commands,
      );
      continue;
    }
    const glyphs = Array.from(line.replace(/\t/g, '    '), (character) =>
      font.charToGlyph(character),
    );
    let cursor = x;
    for (const [glyphIndex, glyph] of glyphs.entries()) {
      commands.push(
        ...glyph.getPath(
          cursor,
          baseline + index * size * 1.2,
          size,
          undefined,
          font,
        ).commands,
      );
      cursor += ((glyph.advanceWidth ?? 0) * size) / font.unitsPerEm;
      if (glyphs[glyphIndex + 1])
        cursor +=
          (font.getKerningValue(glyph, glyphs[glyphIndex + 1]) * size) /
          font.unitsPerEm;
    }
  }
  const contours: PathNode[][] = [];
  let nodes: PathNode[] = [];
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  /** Includes control points in a stable affine basis, without rounding them. */
  function point(px: number, py: number): { x: number; y: number } {
    minX = Math.min(minX, px);
    minY = Math.min(minY, py);
    maxX = Math.max(maxX, px);
    maxY = Math.max(maxY, py);
    return { x: px, y: py };
  }
  /** Font glyph contours close implicitly; preserve any control at a repeated start. */
  function closeContour(): void {
    if (!nodes.length) return;
    const last = nodes[nodes.length - 1];
    const first = nodes[0];
    const repeated = last.x === first.x && last.y === first.y;
    if (nodes.length > 1 && repeated) {
      nodes[0] = { ...first, ...(last.in ? { in: last.in } : {}) };
      nodes.pop();
    }
    if (nodes.length < 2)
      throw new Error('The font contains an invalid glyph outline.');
    contours.push(nodes);
    nodes = [];
  }
  for (const command of commands) {
    if (command.type === 'M') {
      closeContour();
      nodes = [point(command.x, command.y)];
      continue;
    }
    if (!nodes.length)
      throw new Error('The font contains an invalid glyph outline.');
    if (command.type === 'Z') {
      closeContour();
      continue;
    }
    const previous = nodes[nodes.length - 1];
    const end = point(command.x, command.y);
    if (command.type === 'L') nodes.push(end);
    else {
      const c1 =
        command.type === 'Q'
          ? point(
              previous.x + (2 * (command.x1 - previous.x)) / 3,
              previous.y + (2 * (command.y1 - previous.y)) / 3,
            )
          : point(command.x1, command.y1);
      const c2 =
        command.type === 'Q'
          ? point(
              end.x + (2 * (command.x1 - end.x)) / 3,
              end.y + (2 * (command.y1 - end.y)) / 3,
            )
          : point(command.x2, command.y2);
      nodes[nodes.length - 1] = { ...previous, out: c1 };
      nodes.push({ ...end, in: c2 });
    }
  }
  closeContour();
  if (!contours.length || !(maxX > minX) || !(maxY > minY))
    throw new Error('The text has no usable closed outlines.');
  return {
    bounds: {
      x: minX,
      y: minY,
      width: maxX - minX,
      height: maxY - minY,
      rotation: 0,
    },
    contours,
  };
}

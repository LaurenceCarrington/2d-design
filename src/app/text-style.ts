// Rebuilds editable text using a bundled font without changing its affine frame.
import type { RectangleObject } from '../document/document';
import {
  outlineText,
  replaceTextGeometry,
  textOrigin,
} from '../geometry/text-outline';
import { layoutPathText } from '../geometry/text-on-path';
import { textStrokes } from '../geometry/text-strokes';
import { loadTextFont } from './text-fonts';

/** Prepares an exact font or size change; the caller decides whether to commit it. */
export async function prepareTextStyle(
  original: RectangleObject,
  fontId: string,
  size: number,
): Promise<RectangleObject> {
  if (
    original.type !== 'text' ||
    !original.text ||
    !Number.isFinite(size) ||
    size < 0.1 ||
    size > 1000
  )
    throw new Error('The text or font size is invalid.');
  const [old, next] = await Promise.all([
    loadTextFont(original.fontId ?? 'montserrat'),
    loadTextFont(fontId),
  ]);
  if (original.textBaseline) {
    const { outline, strokes } = layoutPathText(
      next,
      original.text,
      size,
      original.textBaseline,
      original.textGuidePosition,
    );
    return replaceTextGeometry(
      original,
      outline,
      original.text,
      size,
      fontId,
      strokes,
    );
  }
  const origin = textOrigin(old.font, original);
  const outline = outlineText(
    next.font,
    original.text,
    origin.x,
    origin.y,
    size,
  );
  if (!outline) throw new Error('The text has no visible outlines.');
  const strokes =
    next.strokes && next.paper
      ? textStrokes(
          next.font,
          next.strokes,
          next.paper,
          original.text,
          origin.x,
          origin.y,
          size,
        )
      : undefined;
  return replaceTextGeometry(
    original,
    outline,
    original.text,
    size,
    fontId,
    strokes,
  );
}

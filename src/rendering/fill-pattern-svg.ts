// Renders repeating line motifs in the shape's local millimetre frame.
import { isBasicFillPattern, type FillPattern } from '../document/fill-pattern';
import { patternTile } from '../geometry/pattern-tile';

/** Creates an SVG tile anchored to the object's origin. */
export function createFillPatternSvg(
  id: string,
  pattern: FillPattern,
  color: string,
  x: number,
  y: number,
  opacity = 1,
): SVGPatternElement {
  const ns = 'http://www.w3.org/2000/svg';
  const tile = document.createElementNS(ns, 'pattern');
  const { spacing, angle, width, kind } = pattern;
  const motif = patternTile(kind);
  const w = motif.width * spacing,
    h = motif.height * spacing;
  for (const [key, value] of Object.entries({
    id,
    patternUnits: 'userSpaceOnUse',
    width: w,
    height: h,
    patternTransform: `translate(${x} ${y}) rotate(${angle})`,
  }))
    tile.setAttribute(key, String(value));
  const lines = document.createElementNS(ns, 'path');
  if (pattern.background) {
    const background = document.createElementNS(ns, 'rect');
    background.setAttribute('width', String(w));
    background.setAttribute('height', String(h));
    background.setAttribute('fill', pattern.background.color);
    background.setAttribute('fill-opacity', String(pattern.background.opacity));
    background.setAttribute('stroke', 'none');
    tile.append(background);
    lines.setAttribute('stroke-opacity', String(opacity));
  }
  if (isBasicFillPattern(kind)) {
    lines.setAttribute(
      'd',
      `M0 ${spacing / 2} H${spacing}` +
        (kind === 'crosshatch' ? ` M${spacing / 2} 0 V${spacing}` : ''),
    );
  } else {
    const paths: string[] = [];
    // Include neighbouring strokes at seams so rounded joints are not clipped
    // away by the SVG tile boundary. Fabrication repeats each unique edge once.
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++)
        for (const [x1, y1, x2, y2] of motif.strokes) {
          const a = x1 * spacing + i * w,
            b = y1 * spacing + j * h;
          const c = x2 * spacing + i * w,
            d = y2 * spacing + j * h;
          if (
            Math.max(a, c) + width / 2 < 0 ||
            Math.min(a, c) - width / 2 > w ||
            Math.max(b, d) + width / 2 < 0 ||
            Math.min(b, d) - width / 2 > h
          )
            continue;
          paths.push(`M${a} ${b} L${c} ${d}`);
        }
    lines.setAttribute('d', paths.join(' '));
    lines.setAttribute('stroke-linecap', 'round');
  }
  lines.setAttribute('stroke', color);
  lines.setAttribute('fill', 'none');
  lines.setAttribute('stroke-width', String(width));
  tile.append(lines);
  return tile;
}

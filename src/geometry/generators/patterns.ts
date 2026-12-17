// Shared puzzle seams, inset Voronoi cells and locally encoded QR engraving paths.
import { encode } from 'uqr';
import {
  draft,
  path,
  rect,
  randomSource,
  requireFit,
  type Parameters,
} from './profiles';
import type { Contour, Point } from './geometry';

/** Each row or column is a single open seam with cubic tabs shared by both neighbours. */
export function jigsaw(v: Parameters) {
  const { width: w, height: h, columns, rows } = v,
    random = randomSource(v.seed);
  const unit = Math.min(w / columns, h / rows),
    depth = (unit * v.tab) / 100;
  requireFit(unit >= 5, 'Each piece must be at least 5 mm wide and high.');
  const result = draft(),
    contours = [rect(0, 0, w, h)];
  /** Use identical local coordinates for horizontal and vertical seams. */
  function seam(
    vertical: boolean,
    index: number,
    count: number,
    length: number,
    spacing: number,
  ) {
    const points: Point[] = [],
      curves: Record<number, [Point, Point]> = {};
    /** Project a distance along the seam and a signed offset onto the panel. */
    function at(u: number, offset = 0): Point {
      const cross = index * spacing + offset;
      return vertical ? [cross, u] : [u, cross];
    }
    points.push(at(0));
    for (let i = 0; i < count; i++) {
      const x = (i + 0.5) * length + (random() - 0.5) * unit * 0.16;
      const d = random() < 0.5 ? depth : -depth;
      points.push(at(x - unit * 0.22));
      curves[points.length - 1] = [at(x + unit * 0.08), at(x - unit * 0.29, d)];
      points.push(at(x, d));
      curves[points.length - 1] = [at(x + unit * 0.29, d), at(x - unit * 0.08)];
      points.push(at(x + unit * 0.22));
    }
    points.push(at(length * count));
    contours.push({ points, closed: false, curves });
  }
  for (let i = 1; i < rows; i++) seam(false, i, columns, w / columns, h / rows);
  for (let i = 1; i < columns; i++) seam(true, i, rows, h / rows, w / columns);
  result.parts.push({ name: 'Puzzle', contours });
  result.metrics = {
    Pieces: String(rows * columns),
    'Tab depth': depth.toFixed(2) + ' mm',
  };
  result.notes.push(
    'The outer border and each shared seam are separate paths. Avoid cutting a shared edge twice.',
  );
  return result;
}

/** Clip a convex polygon against the inward side of a unit-normal half-plane. */
function clip(points: Point[], nx: number, ny: number, limit: number): Point[] {
  const output: Point[] = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length];
    const da = a[0] * nx + a[1] * ny - limit,
      db = b[0] * nx + b[1] * ny - limit;
    if (da <= 0) output.push(a);
    if (da <= 0 !== db <= 0) {
      const t = da / (da - db);
      output.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
    }
  }
  return output;
}

/** Inset both sides of every bisector by half the requested web width. */
export function voronoi(v: Parameters) {
  const { width: w, height: h, border: b, web, cells: n } = v;
  const random = randomSource(v.seed),
    sites: Point[] = [];
  const result = draft(),
    contours = [rect(0, 0, w, h)];
  requireFit(Math.min(w, h) > 2 * b + web, 'Reduce the border or web width.');
  for (let i = 0; i < n * 100 && sites.length < n; i++) {
    const x = b + random() * (w - 2 * b),
      y = b + random() * (h - 2 * b);
    if (sites.every(([u, v]) => Math.hypot(x - u, y - v) > web + 0.5))
      sites.push([x, y]);
  }
  requireFit(
    sites.length === n,
    'Reduce the web width or cell count to fit the panel.',
  );
  for (const site of sites) {
    let polygon: Point[] = [
      [b, b],
      [w - b, b],
      [w - b, h - b],
      [b, h - b],
    ];
    for (const other of sites) {
      if (site === other) continue;
      const dx = other[0] - site[0],
        dy = other[1] - site[1],
        len = Math.hypot(dx, dy);
      polygon = clip(
        polygon,
        dx / len,
        dy / len,
        ((other[0] + site[0]) * dx + (other[1] + site[1]) * dy) / 2 / len -
          web / 2,
      );
    }
    contours.push(path(polygon, true));
  }
  result.parts.push({ name: 'Voronoi panel', contours });
  result.metrics = { Openings: String(n), 'Web width': web + ' mm' };
  result.notes.push(
    'Check the narrowest bridges against your material and measured kerf.',
  );
  return result;
}

/** Merge neighbouring dark modules on each scanline into editable solid rectangles. */
export function qrCode(id: string, v: Parameters, text: string) {
  requireFit(
    !!text.trim() && new TextEncoder().encode(text).length <= 240,
    'Enter 1–240 bytes of text or a URL.',
  );
  const qr = encode(text, { ecc: id === 'qr-H' ? 'H' : 'M', border: 4 });
  const unit = v.size / qr.size;
  requireFit(
    unit >= 0.2,
    'Increase the width to allow at least 0.2 mm per module.',
  );
  const result = draft(),
    contours: Contour[] = [];
  qr.data.forEach((row, y) => {
    for (let x = 0; x < row.length;) {
      if (!row[x]) {
        x++;
        continue;
      }
      const start = x;
      while (row[x]) x++;
      contours.push(rect(start * unit, y * unit, (x - start) * unit, unit));
    }
  });
  result.parts.push({ name: 'QR code', contours, solid: true });
  result.guides.push(rect(0, 0, v.size, v.size));
  result.margin = 4 * unit;
  result.metrics = {
    Module: unit.toFixed(3) + ' mm',
    'Clear margin': result.margin.toFixed(2) + ' mm',
    'QR version': String(qr.version),
  };
  result.notes.push(
    'Use a light background and an Engrave layer. The outer margin is a guide only. Export filled artwork as SVG.',
  );
  return result;
}

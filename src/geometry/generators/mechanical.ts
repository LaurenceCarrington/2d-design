// Spur gears and clock dials in mm. All angles within this module are radians.
import { draft, requireFit, circle, path, type Parameters } from './profiles';
import type { Point, Contour } from './geometry';

const turn = 2 * Math.PI;
/** Map polar dimensions to screen-down document axes. */
function polar(r: number, a: number): Point {
  return [r * Math.cos(a), r * Math.sin(a)];
}

/** Unshifted 20° full-depth involutes with radial root relief below the base circle. */
export function gear(v: Parameters) {
  const { teeth: n, module: m, bore } = v;
  const pitch = (m * n) / 2,
    pressure = turn / 18,
    base = pitch * Math.cos(pressure),
    root = pitch - 1.25 * m,
    tip = pitch + m;
  requireFit(
    bore / 2 < root - m / 2,
    'Reduce the bore to leave material beneath the teeth.',
  );
  const low = Math.sqrt(Math.max(0, (root / base) ** 2 - 1)),
    high = Math.sqrt((tip / base) ** 2 - 1);
  const half = Math.PI / (2 * n) + Math.tan(pressure) - pressure;
  // Linear interpolation error is bounded by max |p″| times the parameter step squared / 8.
  const tolerance = 0.005;
  const steps = Math.ceil(
    (high - low) * Math.sqrt((base * Math.hypot(1, high)) / (8 * tolerance)),
  );
  const points: Point[] = [];
  /** Sample the tip and root lands to the same chord tolerance. */
  function land(r: number, from: number, to: number) {
    const count = Math.ceil((to - from) * Math.sqrt(r / (8 * tolerance)));
    for (let i = 0; i <= count; i++)
      points.push(polar(r, from + ((to - from) * i) / count));
  }
  /** The involute rolls through t radians from its base circle. */
  function offset(t: number) {
    return half - t + Math.atan(t);
  }
  for (let tooth = 0; tooth < n; tooth++) {
    const a = (turn * tooth) / n;
    for (let i = 0; i <= steps; i++) {
      const t = low + ((high - low) * i) / steps;
      points.push(polar(base * Math.hypot(1, t), a - offset(t)));
    }
    land(tip, a - offset(high), a + offset(high));
    for (let i = steps; i >= 0; i--) {
      const t = low + ((high - low) * i) / steps;
      points.push(polar(base * Math.hypot(1, t), a + offset(t)));
    }
    land(root, a + offset(low), a + turn / n - offset(low));
  }
  const result = draft();
  result.parts.push({
    name: 'Spur gear',
    contours: [path(points, true), ...(bore ? [circle(bore / 2)] : [])],
  });
  result.guides.push(circle(pitch), circle(base));
  result.metrics = {
    'Pitch diameter': 2 * pitch + ' mm',
    'Tip diameter': (2 * tip).toFixed(3) + ' mm',
    'Root diameter': (2 * root).toFixed(3) + ' mm',
  };
  result.notes.push(
    'Pair at half the sum of the pitch diameters. Flank approximation ≤ 0.005 mm. Straight root relief, no backlash or kerf allowance. Test the mesh before use.',
  );
  return result;
}

/** Single-line upright numerals made of seven individually editable segments. */
function numberStrokes(value: number, at: Point, h: number): Contour[] {
  const digits = [
    'abcdef',
    'bc',
    'abdeg',
    'abcdg',
    'bcfg',
    'acdfg',
    'acdefg',
    'abc',
    'abcdefg',
    'abcdfg',
  ];
  const lines = [
    [0, 0, 1, 0],
    [1, 0, 1, 1],
    [1, 1, 1, 2],
    [0, 2, 1, 2],
    [0, 1, 0, 2],
    [0, 0, 0, 1],
    [0, 1, 1, 1],
  ];
  const text = String(value),
    out: Contour[] = [];
  for (let i = 0; i < text.length; i++) {
    const x =
      at[0] +
      (i - (text.length - 1) / 2) * h * 0.72 -
      (text[i] === '1' ? 0.5 : 0.25) * h;
    const y = at[1] - h / 2;
    for (const letter of digits[Number(text[i])]) {
      const [a, b, c, d] = lines[letter.charCodeAt(0) - 97];
      out.push(
        path([
          [x + (a * h) / 2, y + (b * h) / 2],
          [x + (c * h) / 2, y + (d * h) / 2],
        ]),
      );
    }
  }
  return out;
}

/** Space markers clockwise from twelve, keeping the bore and dial exact circles. */
export function clock(id: string, v: Parameters) {
  const r = v.diameter / 2,
    h = v.numeral ?? 0,
    outer = r * 0.94,
    label = outer - v.tick - 0.9 * h;
  requireFit(
    label > v.hole / 2 + 0.85 * h && label * Math.sin(Math.PI / 12) > 0.82 * h,
    'Reduce the number height, marks or centre hole for this dial.',
  );
  const result = draft(),
    contours: Contour[] = [circle(r), circle(v.hole / 2)];
  for (let i = 0; i < 60; i++) {
    const a = (turn * i) / 60 - turn / 4;
    if (i % 5 && id === 'minimal') continue;
    contours.push(
      path([polar(outer, a), polar(outer - v.tick * (i % 5 ? 0.45 : 1), a)]),
    );
    if (i % 5 === 0 && h)
      contours.push(...numberStrokes(i / 5 || 12, polar(label, a), h));
  }
  result.parts.push({ name: 'Clock face', contours });
  result.guides.push(circle(label));
  result.metrics = { 'Hour marks': '12', 'Centre hole': v.hole + ' mm' };
  result.notes.push(
    'Move the open markers and numerals to a Score layer. Keep the two circles on Cut.',
  );
  return result;
}

// Millimetre test pieces and flexible sheet patterns.
import { rectangleOutline } from './structural';
import { draft, rect, path, requireFit, type Parameters } from './profiles';

/** Alternate the bridges in adjacent rows and clip every slit to the border. */
export function livingHinge(id: string, v: Parameters) {
  const { width: w, height: h, border: b, length: l, bridge, thickness: t } = v;
  const pitch = (v.spacing * 100) / v.flex,
    repeat = l + bridge;
  const rows = Math.floor((h - 2 * b) / pitch) + 1;
  requireFit(
    rows >= 3 && w - 2 * b >= repeat * 1.5 && l > bridge,
    'Allow at least three rows and one and a half repeats. Cuts must exceed bridges.',
  );
  requireFit(
    rows * (2 + Math.ceil(w / repeat)) <= 2000,
    'Increase spacing or cut length to keep the pattern below 2,000 slits.',
  );
  const result = draft(),
    contours = [rect(0, 0, w, h)];
  for (let i = 0; i < rows; i++) {
    const y = (h - (rows - 1) * pitch) / 2 + i * pitch;
    const odd = (id === 'paired' ? Math.floor(i / 2) : i) % 2;
    for (let start = b - (odd * repeat) / 2; start < w - b; start += repeat) {
      const a = Math.max(b, start),
        z = Math.min(w - b, start + l);
      if (z - a < 0.1) continue;
      const bend = Math.min(pitch * 0.35, (z - a) / 5);
      contours.push(
        id === 'chevron'
          ? path([
              [a, y],
              [
                (a + z) / 2,
                y + (i === rows - 1 ? -1 : i === 0 ? 1 : odd ? -1 : 1) * bend,
              ],
              [z, y],
            ])
          : path([
              [a, y],
              [z, y],
            ]),
      );
    }
  }
  result.parts.push({ name: 'Living hinge', contours });
  result.guides.push(rect(b, b, w - 2 * b, h - 2 * b));
  result.metrics = {
    Slits: String(contours.length - 1),
    'Row pitch': pitch.toFixed(2) + ' mm',
    'Pitch / thickness': (pitch / t).toFixed(2),
  };
  result.notes.push(
    'Flexibility adjusts slit density. Test the bend on a sample of the same thickness and grain.',
  );
  return result;
}

/** N strips have N−1 internal kerfs and two cuts against the frame. */
export function kerfTest(v: Parameters) {
  const { pieces: n, strip: s, length: h, border: b } = v,
    w = n * s;
  const result = draft(),
    contours = [rect(0, 0, w + 2 * b, h + 2 * b), rect(b, b, w, h)];
  for (let i = 1; i < n; i++)
    contours.push(
      path([
        [b + i * s, b],
        [b + i * s, b + h],
      ]),
    );
  result.parts.push({ name: 'Kerf test', contours });
  result.metrics = {
    'Sheet thickness': v.thickness + ' mm',
    'Nominal strip span': w.toFixed(2) + ' mm',
    'Kerf per cut': 'Gap ÷ ' + (n + 1),
  };
  result.notes.push(
    'Measure with compensation off. Keep all strips inside the frame and close the gaps to one side. Divide the remaining gap by ' +
      (n + 1) +
      '.',
  );
  return result;
}

/** Remove calibrated slots from a continuous comb, with a reference notch at the narrow end. */
export function thicknessTest(v: Parameters) {
  const { steps: n, increment: d, thickness: t, depth: h, web } = v;
  const first = t - ((n - 1) * d) / 2;
  requireFit(
    first >= 0.1,
    'Reduce the increment or slot count so every slot is at least 0.1 mm.',
  );
  const cuts: ParametersRect[] = [];
  let x = web;
  for (let i = 0; i < n; i++) {
    const width = first + i * d;
    cuts.push([x, 0, width, h]);
    x += width + web;
  }
  const result = draft();
  result.parts.push({
    name: 'Thickness gauge',
    contours: rectangleOutline(
      [[0, 0, x, h + 2 * web]],
      [...cuts, [0, h + 1.5 * web, web / 2, web / 2]],
    ),
  });
  result.metrics = {
    'First slot': first.toFixed(3) + ' mm',
    'Last slot': (first + (n - 1) * d).toFixed(3) + ' mm',
    'Slot count': String(n),
  };
  result.notes.push(
    'Start at the notched end. Each slot is ' +
      d +
      ' mm wider than the previous one. Cut width affects the actual fit.',
  );
  return result;
}
/** Rectangle arguments for the orthogonal outline builder. */
type ParametersRect = [number, number, number, number];

// Validates workbench parameters and measures the generated millimetre contours.
import { livingHinge, kerfTest, thicknessTest } from './workshop';
import { compartmentBox, slidingBox } from './boxes';
import { gear, clock } from './mechanical';
import { jigsaw, qrCode, voronoi } from './patterns';
import type { Draft } from './profiles';
import { boxJoint } from './structural';
import { CATALOG, type Family, type Values } from './catalog';
/** A coordinate pair in the units of its containing geometry. */
export type Point = [number, number];
/** One editable path with optional cubic controls indexed by outgoing segment, or an exact circle in millimetres. */
export type Contour =
  | {
      points: Point[];
      closed: boolean;
      curves?: Record<number, [Point, Point]>;
    }
  | { center: Point; radius: number };
/** Contours sharing one physical part. */
export interface Part {
  name: string;
  contours: Contour[];
  solid?: boolean;
}
/** Validated contours, independent construction guides and physical measurements. */
export interface Generated {
  name: string;
  parts: Part[];
  guides: Contour[];
  metrics: Record<string, string>;
  notes: string[];
  /** Empty space around a code, included for preview and centring only. */
  margin?: number;
  bounds: { x: number; y: number; width: number; height: number };
}
/** Rejects an invalid parameter combination before generating further geometry. */
function check(ok: boolean, message: string): asserts ok {
  if (!ok) throw new Error(message);
}
/** Checks profile inputs, constructs its parts and measures the complete layout in millimetres. */
export function generate(
  family: Family,
  id: string,
  values: Values,
): Generated {
  const profile = CATALOG[family]?.profiles.find((p) => p.id === id);
  check(!!profile, 'Choose an available profile.');
  const v: Record<string, number> = {};
  for (const f of profile.fields) {
    const x = values[f.key];
    check(
      typeof x === 'number' &&
        Number.isFinite(x) &&
        x >= f.min &&
        x <= f.max &&
        (!(f.step === 1 && f.unit === '') || Number.isInteger(x)),
      `${f.label} must be ${f.min}–${f.max}${f.unit ? ` ${f.unit}` : ''}${f.step === 1 && f.unit === '' ? ' (whole numbers)' : ''}.`,
    );
    v[f.key] = x;
  }
  const builders: Record<Family, () => Draft> = {
    box: () => boxJoint(id, v),
    hinge: () => livingHinge(id, v),
    gear: () => gear(v),
    kerf: () => kerfTest(v),
    compartment: () => compartmentBox(v),
    sliding: () => slidingBox(v),
    qr: () =>
      qrCode(id, v, typeof values.content === 'string' ? values.content : ''),
    jigsaw: () => jigsaw(v),
    voronoi: () => voronoi(v),
    thickness: () => thicknessTest(v),
    clock: () => clock(id, v),
  };
  const { parts, guides, notes, metrics, margin = 0 } = builders[family]();
  // Remove shared sample endpoints and closing duplicates before creating editable paths.
  for (const part of parts)
    for (const contour of part.contours)
      if ('points' in contour && !contour.curves) {
        contour.points = contour.points.filter(
          (p, i, all) =>
            !i || Math.hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1]) > 1e-8,
        );
        const a = contour.points[0],
          b = contour.points.at(-1)!;
        if (contour.closed && Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-8)
          contour.points.pop();
        check(
          contour.points.length >= (contour.closed ? 3 : 2),
          'A generated edge is too small.',
        );
      }
  const all = parts.flatMap((p) =>
    p.contours.flatMap((c) =>
      'points' in c
        ? c.points
        : [
            [c.center[0] - c.radius, c.center[1] - c.radius],
            [c.center[0] + c.radius, c.center[1] + c.radius],
          ],
    ),
  );
  check(
    all.length <= 50000 && all.every((p) => p.every(Number.isFinite)),
    'Profile is too complex or contains invalid geometry.',
  );
  const xs = all.map((p) => p[0]),
    ys = all.map((p) => p[1]),
    x = Math.min(...xs),
    y = Math.min(...ys),
    width = Math.max(...xs) - x,
    height = Math.max(...ys) - y;
  check(width > 0 && height > 0, 'Profile must have positive dimensions.');
  return {
    name: profile.label,
    parts,
    guides,
    metrics,
    notes,
    bounds: {
      x: x - margin,
      y: y - margin,
      width: width + 2 * margin,
      height: height + 2 * margin,
    },
  };
}
/** Serializes trusted numeric preview geometry, preserving open cuts and exact circles. */
export function contourSVG(c: Contour): string {
  if ('radius' in c)
    return `<circle cx="${c.center[0]}" cy="${c.center[1]}" r="${c.radius}"/>`;
  return `<path d="${c.points.map((p, i) => (c.curves?.[i - 1] ? `C${c.curves[i - 1].join(' ')} ${p}` : `${i ? 'L' : 'M'}${p}`)).join(' ')}${c.closed ? 'Z' : ''}"/>`;
}

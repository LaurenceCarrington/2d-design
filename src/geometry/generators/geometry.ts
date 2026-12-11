// Generates box joint contours and validates millimetre geometry. Ported from Vectora.
import { boxJoint } from './structural';
import { CATALOG, type Family, type Values } from './catalog';
/** A coordinate pair in the units of its containing geometry. */
export type Point = [number, number];
/** One editable open or closed polyline, or an exact circle in millimetres. */
export type Contour =
  { points: Point[]; closed: boolean } | { center: Point; radius: number };
/** Contours sharing one physical part. */
export interface Part {
  name: string;
  contours: Contour[];
}
/** Validated contours, independent construction guides and physical measurements. */
export interface Generated {
  name: string;
  parts: Part[];
  guides: Contour[];
  metrics: Record<string, string>;
  notes: string[];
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
  const { parts, guides, notes, metrics } = boxJoint(id, v);
  // Remove shared sample endpoints and closing duplicates before creating editable paths.
  for (const part of parts)
    for (const contour of part.contours)
      if ('points' in contour) {
        contour.points = contour.points.filter(
          (p, i, all) =>
            !i || Math.hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1]) > 1e-8,
        );
        const a = contour.points[0],
          b = contour.points.at(-1)!;
        if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-8) contour.points.pop();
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
    bounds: { x, y, width, height },
  };
}
/** Serializes trusted numeric preview geometry, preserving open cuts and exact circles. */
export function contourSVG(c: Contour): string {
  if ('radius' in c)
    return `<circle cx="${c.center[0]}" cy="${c.center[1]}" r="${c.radius}"/>`;
  return `<path d="${c.points.map((p, i) => `${i ? 'L' : 'M'}${p[0]},${p[1]}`).join(' ')}${c.closed ? 'Z' : ''}"/>`;
}

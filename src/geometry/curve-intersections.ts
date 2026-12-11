// Computes intersections on exact cubic and affine-ellipse geometry in millimetres.
import paper from 'paper';
import type { DocumentPoint, RectangleObject } from '../document/document';
import { shapeWorldPoint } from './shape-geometry';

/** An affine ellipse represented by its centre and two radius vectors. */
export interface EllipseFrame {
  centre: DocumentPoint;
  u: DocumentPoint;
  v: DocumentPoint;
  start: number;
  sweep: number;
}
/** Extracts an exact ellipse frame, retaining signed arc angles and affine transforms. */
export function ellipseFrame(
  object: RectangleObject,
): EllipseFrame | undefined {
  if (
    object.type !== 'circle' &&
    object.type !== 'ellipse' &&
    object.type !== 'arc'
  )
    return;
  const x = object.x + object.width / 2,
    y = object.y + object.height / 2;
  const centre = shapeWorldPoint(object, { x, y });
  const px = shapeWorldPoint(object, { x: x + object.width / 2, y });
  const py = shapeWorldPoint(object, { x, y: y + object.height / 2 });
  return {
    centre,
    u: { x: px.x - centre.x, y: px.y - centre.y },
    v: { x: py.x - centre.x, y: py.y - centre.y },
    start: object.type === 'arc' ? object.arcStart! : 0,
    sweep: object.type === 'arc' ? object.arcSweep! : 360,
  };
}
/** Evaluates the exact ellipse at a normalized parameter. */
export function ellipseAt(frame: EllipseFrame, t: number): DocumentPoint {
  const angle = ((frame.start + frame.sweep * t) * Math.PI) / 180;
  return {
    x:
      frame.centre.x +
      frame.u.x * Math.cos(angle) +
      frame.v.x * Math.sin(angle),
    y:
      frame.centre.y +
      frame.u.y * Math.cos(angle) +
      frame.v.y * Math.sin(angle),
  };
}
/** Maps a world point into the ellipse's unit-circle coordinates. */
function unit(frame: EllipseFrame, point: DocumentPoint): DocumentPoint {
  const x = point.x - frame.centre.x,
    y = point.y - frame.centre.y,
    det = frame.u.x * frame.v.y - frame.u.y * frame.v.x;
  return {
    x: (x * frame.v.y - y * frame.v.x) / det,
    y: (y * frame.u.x - x * frame.u.y) / det,
  };
}
/** Maps a point on an ellipse to its arc parameter, excluding points outside an arc. */
export function ellipseParameter(
  frame: EllipseFrame,
  point: DocumentPoint,
): number | undefined {
  const p = unit(frame, point),
    angle = (Math.atan2(p.y, p.x) * 180) / Math.PI;
  const mod = (x: number) => ((x % 360) + 360) % 360;
  const travelled = mod(Math.sign(frame.sweep) * (angle - frame.start));
  if (travelled > Math.abs(frame.sweep) + 1e-7) return;
  return Math.min(1, travelled / Math.abs(frame.sweep));
}
/** Isolates all real polynomial roots in a bounded interval using derivative roots. */
function roots(coefficients: number[], lo: number, hi: number): number[] {
  const c = [...coefficients];
  const scale = Math.max(...c.map(Math.abs));
  if (!Number.isFinite(scale) || scale === 0) return [];
  while (c.length > 1 && Math.abs(c[c.length - 1]) < scale * 1e-14) c.pop();
  if (c.length === 1) return [];
  if (c.length === 2) {
    const x = -c[0] / c[1];
    return x >= lo && x <= hi ? [x] : [];
  }
  const derivative = c.slice(1).map((value, i) => value * (i + 1));
  const stops = [lo, ...roots(derivative, lo, hi), hi];
  const value = (x: number) =>
    c.reduceRight((sum, coefficient) => sum * x + coefficient, 0);
  const result: number[] = [];
  for (let i = 0; i < stops.length; i++) {
    const left = stops[i],
      right = stops[i + 1],
      f = value(left);
    const magnitude = c.reduceRight(
      (sum, coefficient) => sum * Math.abs(left) + Math.abs(coefficient),
      0,
    );
    if (Math.abs(f) <= Math.max(1, magnitude) * 1e-12) result.push(left);
    if (right === undefined || f * value(right) >= 0) continue;
    let a = left,
      b = right,
      fa = f;
    for (let step = 0; step < 70; step++) {
      const m = (a + b) / 2,
        fm = value(m);
      if (fa * fm <= 0) b = m;
      else {
        a = m;
        fa = fm;
      }
    }
    result.push((a + b) / 2);
  }
  return result.filter((x, i) => i === 0 || Math.abs(x - result[i - 1]) > 1e-9);
}
/** Multiplies two low-order-first polynomials. */
function multiply(a: number[], b: number[]): number[] {
  const result = Array(a.length + b.length - 1).fill(0);
  a.forEach((x, i) =>
    b.forEach((y, j) => {
      result[i + j] += x * y;
    }),
  );
  return result;
}
/** Finds ellipse parameters where an exact cubic meets an exact affine ellipse. */
export function cubicEllipse(
  curve: readonly DocumentPoint[],
  ellipse: EllipseFrame,
): { cubic: number; ellipse: number }[] {
  const p = curve.map((point) => unit(ellipse, point));
  const poly = (key: 'x' | 'y') => [
    p[0][key],
    3 * (p[1][key] - p[0][key]),
    3 * (p[2][key] - 2 * p[1][key] + p[0][key]),
    p[3][key] - 3 * p[2][key] + 3 * p[1][key] - p[0][key],
  ];
  const x = multiply(poly('x'), poly('x')),
    y = multiply(poly('y'), poly('y'));
  const equation = x.map((v, i) => v + y[i]);
  equation[0] -= 1;
  return roots(equation, 0, 1).flatMap((t) => {
    const u = 1 - t;
    const point = {
      x:
        u ** 3 * curve[0].x +
        3 * u * u * t * curve[1].x +
        3 * u * t * t * curve[2].x +
        t ** 3 * curve[3].x,
      y:
        u ** 3 * curve[0].y +
        3 * u * u * t * curve[1].y +
        3 * u * t * t * curve[2].y +
        t ** 3 * curve[3].y,
    };
    const parameter = ellipseParameter(ellipse, point);
    return parameter === undefined ? [] : [{ cubic: t, ellipse: parameter }];
  });
}
/** Finds exact-curve intersection parameters using Paper's Bézier intersection solver. */
export function cubicIntersections(
  a: readonly DocumentPoint[],
  b: readonly DocumentPoint[],
): { a: number; b: number }[] {
  /** Builds a standalone Paper curve; its handles are vectors from the endpoints. */
  function curve(p: readonly DocumentPoint[]): paper.Curve {
    return new paper.Curve(
      new paper.Segment([p[0].x, p[0].y], undefined, [
        p[1].x - p[0].x,
        p[1].y - p[0].y,
      ]),
      new paper.Segment(
        [p[3].x, p[3].y],
        [p[2].x - p[3].x, p[2].y - p[3].y],
        undefined,
      ),
    );
  }
  return curve(a)
    .getIntersections(curve(b))
    .map((hit) => ({ a: hit.time, b: hit.intersection!.time }));
}
/** Finds both parameters of an isolated crossing within one cubic loop. */
export function cubicSelfIntersections(
  points: readonly DocumentPoint[],
): number[] {
  const curve = new paper.Curve(
    new paper.Segment([points[0].x, points[0].y], undefined, [
      points[1].x - points[0].x,
      points[1].y - points[0].y,
    ]),
    new paper.Segment(
      [points[3].x, points[3].y],
      [points[2].x - points[3].x, points[2].y - points[3].y],
      undefined,
    ),
  );
  return curve
    .getIntersections(curve)
    .flatMap((hit) => [hit.time, hit.intersection!.time]);
}
/** Finds exact ellipse intersections using the tangent-half-angle quartic. */
export function ellipseIntersections(
  a: EllipseFrame,
  b: EllipseFrame,
): { a: number; b: number }[] {
  const p = unit(b, a.centre),
    pu = unit(b, { x: a.centre.x + a.u.x, y: a.centre.y + a.u.y }),
    pv = unit(b, { x: a.centre.x + a.v.x, y: a.centre.y + a.v.y });
  const ux = pu.x - p.x,
    uy = pu.y - p.y,
    vx = pv.x - p.x,
    vy = pv.y - p.y;
  const x = [p.x + ux, 2 * vx, p.x - ux],
    y = [p.y + uy, 2 * vy, p.y - uy];
  const xx = multiply(x, x),
    yy = multiply(y, y),
    sub = [1, 0, 2, 0, 1];
  const polynomial = xx.map((value, i) => value + yy[i] - sub[i]);
  const max = Math.max(...polynomial.map(Math.abs));
  if (max < 1e-12) return []; // Coincident ellipses have no isolated crossing.
  let last = polynomial.length - 1;
  while (last > 0 && Math.abs(polynomial[last]) < max * 1e-14) last--;
  const limit =
    1 +
    Math.max(
      ...polynomial.slice(0, last).map((v) => Math.abs(v / polynomial[last])),
      0,
    );
  const angles = roots(polynomial.slice(0, last + 1), -limit, limit).map(
    (t) => 2 * Math.atan(t),
  );
  if (Math.abs(polynomial[4]) < max * 1e-12) angles.push(Math.PI);
  return angles.flatMap((angle) => {
    const point = {
      x: a.centre.x + a.u.x * Math.cos(angle) + a.v.x * Math.sin(angle),
      y: a.centre.y + a.u.y * Math.cos(angle) + a.v.y * Math.sin(angle),
    };
    const ta = ellipseParameter(a, point),
      tb = ellipseParameter(b, point);
    return ta === undefined || tb === undefined ? [] : [{ a: ta, b: tb }];
  });
}

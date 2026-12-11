// Constructs laser-cut finger-jointed box panels. Ported from Vectora.
import type { Part, Contour, Point, Generated } from './geometry';
/** Axis-aligned rectangle in millimetres: x, y, width, height. */
type Rect = [number, number, number, number];
/** Box geometry before layout bounds are measured. */
type Draft = Omit<Generated, 'name' | 'bounds'>;
/** Constructs a closed polygon in millimetres. */
const poly = (points: Point[], closed = true): Contour => ({ points, closed });
/** Rejects an invalid parameter combination before generating further geometry. */
function check(ok: boolean, message: string): asserts ok {
  if (!ok) throw new Error(message);
}
/** Formats a physical measurement for the preview. */
const mm = (value: number) => `${Number(value.toFixed(3))} mm`;
/** Exact axis-aligned union/difference, using a bounded coordinate-compressed cell grid. */
export function rectangleOutline(add: Rect[], remove: Rect[] = []): Contour[] {
  const round = (x: number) => Number(x.toFixed(8));
  const all = [...add, ...remove];
  check(
    all.every((r) => r.every(Number.isFinite) && r[2] > 0 && r[3] > 0),
    'Every panel feature must have positive dimensions.',
  );
  const xs = [
      ...new Set(all.flatMap(([x, , w]) => [round(x), round(x + w)])),
    ].sort((a, b) => a - b),
    ys = [
      ...new Set(all.flatMap(([, y, , h]) => [round(y), round(y + h)])),
    ].sort((a, b) => a - b),
    nx = xs.length - 1,
    ny = ys.length - 1;
  check(
    nx * ny <= 100000,
    'Too many panel features. Increase finger width or reduce the dimensions.',
  );
  const cells = new Uint8Array(nx * ny),
    xi = new Map(xs.map((x, i) => [x, i])),
    yi = new Map(ys.map((y, i) => [y, i]));
  const paint = (rects: Rect[], value: number) => {
    for (const [x, y, w, h] of rects)
      for (let j = yi.get(round(y))!; j < yi.get(round(y + h))!; j++)
        cells.fill(
          value,
          j * nx + xi.get(round(x))!,
          j * nx + xi.get(round(x + w))!,
        );
  };
  paint(add, 1);
  paint(remove, 0);
  const edges = new Map<number, number>(),
    stride = nx + 1;
  const edge = (a: number, b: number) => {
    check(
      !edges.has(a),
      'Features touch at a single point. Increase their spacing.',
    );
    edges.set(a, b);
  };
  for (let y = 0; y < ny; y++)
    for (let x = 0; x < nx; x++)
      if (cells[y * nx + x]) {
        const a = y * stride + x,
          b = a + 1,
          c = a + stride + 1,
          d = a + stride;
        if (!y || !cells[(y - 1) * nx + x]) edge(a, b);
        if (x === nx - 1 || !cells[y * nx + x + 1]) edge(b, c);
        if (y === ny - 1 || !cells[(y + 1) * nx + x]) edge(c, d);
        if (!x || !cells[y * nx + x - 1]) edge(d, a);
      }
  const contours: Contour[] = [];
  while (edges.size) {
    const start = edges.keys().next().value!,
      ids: number[] = [];
    let current = start;
    do {
      ids.push(current);
      const next = edges.get(current);
      check(next !== undefined, 'Panel outline is disconnected.');
      edges.delete(current);
      current = next;
    } while (current !== start);
    const pts: Point[] = ids.map((i) => [
      xs[i % stride],
      ys[Math.floor(i / stride)],
    ]);
    contours.push(
      poly(
        pts.filter((p, i) => {
          const a = pts[(i + pts.length - 1) % pts.length],
            b = pts[(i + 1) % pts.length];
          return (
            Math.abs(
              (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]),
            ) > 1e-9
          );
        }),
      ),
    );
  }
  check(contours.length > 0, 'No material remains in this panel.');
  return contours;
}
/** Translates an entire contour set in millimetres without mutating its points. */
function shifted(contours: Contour[], dx: number, dy: number): Contour[] {
  return contours.map((c) =>
    'radius' in c
      ? { center: [c.center[0] + dx, c.center[1] + dy], radius: c.radius }
      : poly(
          c.points.map(([x, y]) => [x + dx, y + dy]),
          c.closed,
        ),
  );
}
/** Builds a closed or open-top box with complementary joints. */
export function boxJoint(id: string, v: Record<string, number>): Draft {
  const parts: Part[] = [],
    guides: Contour[] = [],
    notes: string[] = [],
    metrics: Record<string, string> = {};
  const w = v.width,
    d = v.depth,
    h = v.height,
    t = v.thickness,
    c = v.fit;
  check(
    Math.min(w, d, h) > 4 * t,
    'Panel dimensions must exceed four sheet thicknesses.',
  );
  const counts = new Map<number, number>();
  for (const length of [w, d, h]) {
    let count = Math.max(3, Math.floor((length - 2 * t) / v.finger));
    if (count % 2 === 0) count--;
    check(
      count <= 101,
      'Too many fingers. Increase target finger width (maximum 101 divisions per edge).',
    );
    check(
      (length - 2 * t) / count > Math.max(t, c * 2),
      'Finger divisions must be wider than sheet thickness and clearance.',
    );
    counts.set(length, count);
  }
  /** Builds a panel with matching edge notches (bottom, right, top, left). */
  function face(
    name: string,
    a: number,
    b: number,
    phase: (number | null)[],
    corners: boolean,
    x: number,
    y: number,
  ) {
    const cuts: Rect[] = [];
    for (let edge = 0; edge < 4; edge++) {
      const mode = phase[edge];
      if (mode === null) continue;
      const length = edge % 2 ? b : a,
        count = counts.get(length)!,
        pitch = (length - 2 * t) / count;
      for (let i = 0; i < count; i++)
        if (i % 2 === mode) {
          const start = Math.max(t, t + i * pitch - c / 2),
            end = Math.min(length - t, t + (i + 1) * pitch + c / 2);
          cuts.push(
            edge === 0
              ? [start, b - t, end - start, t]
              : edge === 2
                ? [start, 0, end - start, t]
                : edge === 1
                  ? [a - t, start, t, end - start]
                  : [0, start, t, end - start],
          );
        }
    }
    if (corners)
      cuts.push(
        [0, 0, t, t],
        [a - t, 0, t, t],
        [0, b - t, t, t],
        [a - t, b - t, t, t],
      );
    const contours = rectangleOutline([[0, 0, a, b]], cuts);
    check(
      contours.length === 1,
      'Finger settings disconnect a panel. Increase finger width.',
    );
    parts.push({ name, contours: shifted(contours, x, y) });
  }
  const g = v.gap,
    top = id === 'finger-box';
  face('Front', w, h, [1, 1, top ? 1 : null, 1], false, 0, 0);
  face('Back', w, h, [1, 1, top ? 1 : null, 1], false, w + g, 0);
  face('Left', d, h, [1, 0, top ? 1 : null, 0], true, 0, h + g);
  face('Right', d, h, [1, 0, top ? 1 : null, 0], true, d + g, h + g);
  face('Base', w, d, [0, 0, 0, 0], true, 0, 2 * (h + g));
  if (top) face('Top', w, d, [0, 0, 0, 0], true, w + g, 2 * (h + g));
  metrics['Outside size'] = `${w} × ${d} × ${h} mm`;
  metrics['Inside size'] =
    `${w - 2 * t} × ${d - 2 * t} × ${h - (top ? 2 : 1) * t} mm`;
  metrics['Sheet thickness'] = mm(t);
  metrics['Panels'] = String(parts.length);
  metrics['Finger pitch · W / D / H'] =
    [w, d, h]
      .map((l) => ((l - 2 * t) / counts.get(l)!).toFixed(2))
      .join(' / ') + ' mm';
  notes.push(
    'Joint clearance widens the notches. Dimensions are finished-part outlines; apply measured kerf compensation in your cutting software.',
  );
  return { parts, guides, notes, metrics };
}

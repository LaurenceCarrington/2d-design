// Finds and removes exact elliptical and cubic outline sections.
import type { DocumentPoint, RectangleObject } from '../document/document';
import {
  cubicAt,
  editablePath,
  insertNode,
  nearestSegment,
  withEditablePath,
  type EditablePath,
} from './node-edit';
import { straightOutline } from './line-delete';
import { conicArc } from './path-conic';
import { textContourShapes } from './shape-geometry';
import { arcWorldEndpoints } from './arc-geometry';
import { lineFromPoints } from './line-geometry';
import {
  findDissectSection,
  remainingDissectPaths,
  type DissectSection,
} from './dissect';
import {
  cubicEllipse,
  cubicIntersections,
  cubicSelfIntersections,
  ellipseAt,
  ellipseFrame,
  ellipseIntersections,
  type EllipseFrame,
} from './curve-intersections';

/** A removable cubic or elliptical interval and the exact path owning it. */
export interface CurvedDissectSection {
  readonly kind: 'ellipse' | 'cubic' | 'arc-chord';
  readonly object: RectangleObject;
  readonly segment: number;
  readonly from: number;
  readonly to: number;
  readonly start: DocumentPoint;
  readonly end: DocumentPoint;
  readonly path?: EditablePath;
  readonly chord?: DissectSection;
}

/** Describes the entire segment between two anchors for Line Delete. */
export function wholePathSegment(
  object: RectangleObject,
  segment: number,
): CurvedDissectSection | undefined {
  if (object.type !== 'path') return;
  const path = editablePath(object)!;
  const start = path.nodes[segment];
  const end =
    path.nodes[segment + 1] ?? (path.closed ? path.nodes[0] : undefined);
  if (!start || !end) return;
  return { kind: 'cubic', object, path, segment, from: 0, to: 1, start, end };
}
/** Extracts one cubic segment in world coordinates, preserving its handles. */
function pathCurve(path: EditablePath, index: number): DocumentPoint[] {
  const a = path.nodes[index],
    b = path.nodes[(index + 1) % path.nodes.length];
  // Straight segments use distance fractions for picking and splitting.
  // Controls at thirds keep the intersection solver on that same scale.
  if (!a.out && !b.in) {
    const dx = (b.x - a.x) / 3,
      dy = (b.y - a.y) / 3;
    return [a, { x: a.x + dx, y: a.y + dy }, { x: b.x - dx, y: b.y - dy }, b];
  }
  return [a, a.out ?? a, b.in ?? b, b];
}
/** Presents straight and cubic outlines as exact cubic segments for intersections. */
function boundaryCurves(object: RectangleObject): DocumentPoint[][] {
  const straight = straightOutline(object);
  if (straight) {
    const count = straight.closed
      ? straight.points.length
      : straight.points.length - 1;
    return Array.from({ length: count }, (_, index) => {
      const a = straight.points[index],
        b = straight.points[(index + 1) % straight.points.length];
      return [a, a, b, b];
    });
  }
  if (object.type === 'text')
    return textContourShapes(object).flatMap((contour) =>
      boundaryCurves(contour),
    );
  const path = editablePath(object);
  if (!path) return [];
  return Array.from(
    { length: path.closed ? path.nodes.length : path.nodes.length - 1 },
    (_, index) => pathCurve(path, index),
  );
}
/** Finds the closest ellipse parameter using screen-independent millimetre distances. */
function nearestEllipse(frame: EllipseFrame, point: DocumentPoint): number {
  const distance = (t: number) => {
    const p = ellipseAt(frame, t);
    return (p.x - point.x) ** 2 + (p.y - point.y) ** 2;
  };
  let best = 0;
  for (let i = 1; i <= 128; i++)
    if (distance(i / 128) < distance(best)) best = i / 128;
  let lo = Math.max(0, best - 1 / 128),
    hi = Math.min(1, best + 1 / 128);
  for (let i = 0; i < 50; i++) {
    const a = lo + (hi - lo) / 3,
      b = hi - (hi - lo) / 3;
    if (distance(a) < distance(b)) hi = b;
    else lo = a;
  }
  return (lo + hi) / 2;
}
/** Chooses the interval containing the pointer between distinct cut parameters. */
function interval(cuts: number[], at: number): [number, number] {
  cuts.sort((a, b) => a - b);
  const unique = cuts.filter(
    (cut, index) => index === 0 || cut - cuts[index - 1] > 1e-9,
  );
  const next = unique.findIndex((cut) => cut > at + 1e-10);
  const i = next < 0 ? unique.length - 2 : Math.max(0, next - 1);
  return [unique[i], unique[i + 1]];
}
/** Finds a bounded curved section after an outline has been hit. */
export function findCurvedDissectSection(
  object: RectangleObject,
  visible: readonly RectangleObject[],
  point: DocumentPoint,
  tolerance: number,
): CurvedDissectSection | undefined {
  let ellipse = ellipseFrame(object);
  if (ellipse && object.type === 'arc' && object.closed) {
    const [a, b] = arcWorldEndpoints(object);
    const chord = {
      ...object,
      ...lineFromPoints(a, b, false),
      type: 'line' as const,
    };
    const hit = findDissectSection(visible, [chord], point, tolerance);
    if (hit?.kind === 'straight')
      return {
        kind: 'arc-chord',
        object,
        segment: -2,
        from: hit.from,
        to: hit.to,
        start: hit.start,
        end: hit.end,
        chord: hit,
      };
  }
  const path = ellipse ? undefined : editablePath(object);
  const nearest = path && nearestSegment(path, point, tolerance);
  if (!ellipse && (!path || !nearest)) return;
  const segment = nearest?.index ?? -1;
  const weighted = path?.nodes[segment];
  if (weighted?.weight) {
    const end = path!.nodes[(segment + 1) % path!.nodes.length];
    ellipse = ellipseFrame({
      ...object,
      ...conicArc(weighted, weighted.out!, end, weighted.weight),
      mirrored: false,
      closed: false,
    });
  }
  const target =
    !ellipse && path && nearest ? pathCurve(path, segment) : undefined;
  const at = ellipse ? nearestEllipse(ellipse, point) : nearest!.t;
  const cuts =
    ellipse && !weighted?.weight && object.type !== 'arc'
      ? [0, 0.25, 0.5, 0.75, 1]
      : [0, 1];
  if (target) cuts.push(...cubicSelfIntersections(target));
  for (const boundary of visible) {
    const otherEllipse = ellipseFrame(boundary);
    if (otherEllipse) {
      if (boundary.id === object.id) continue;
      if (ellipse)
        cuts.push(
          ...ellipseIntersections(ellipse, otherEllipse).map((hit) => hit.a),
        );
      else
        cuts.push(
          ...cubicEllipse(target!, otherEllipse).map((hit) => hit.cubic),
        );
      if (boundary.type === 'arc' && boundary.closed) {
        const [a, b] = arcWorldEndpoints(boundary);
        const chord = [a, a, b, b];
        if (ellipse)
          cuts.push(...cubicEllipse(chord, ellipse).map((hit) => hit.ellipse));
        else
          cuts.push(...cubicIntersections(target!, chord).map((hit) => hit.a));
      }
    } else {
      const curves = boundaryCurves(boundary);
      const nodes = boundary.nodes?.some((n) => n.weight)
        ? editablePath(boundary)?.nodes
        : undefined;
      for (let i = 0; i < curves.length; i++) {
        if (boundary.id === object.id && i === segment) continue;
        const node = nodes?.[i];
        if (node?.weight) {
          const end = nodes![(i + 1) % nodes!.length];
          const frame = ellipseFrame({
            ...boundary,
            ...conicArc(node, node.out!, end, node.weight),
            mirrored: false,
          })!;
          cuts.push(
            ...(ellipse
              ? ellipseIntersections(ellipse, frame).map((h) => h.a)
              : cubicEllipse(target!, frame).map((h) => h.cubic)),
          );
          continue;
        }
        if (ellipse)
          cuts.push(
            ...cubicEllipse(curves[i], ellipse).map((hit) => hit.ellipse),
          );
        else
          cuts.push(
            ...cubicIntersections(target!, curves[i]).map((hit) => hit.a),
          );
      }
    }
  }
  const [from, to] = interval(
    cuts.filter((t) => Number.isFinite(t) && t >= 0 && t <= 1),
    at,
  );
  const preview = ellipse ? ellipseAt(ellipse, from) : cubicAt(target!, from);
  const end = ellipse ? ellipseAt(ellipse, to) : cubicAt(target!, to);
  return {
    kind: ellipse && !weighted?.weight ? 'ellipse' : 'cubic',
    object,
    segment,
    from,
    to,
    start: preview,
    end,
    ...(path ? { path } : {}),
  };
}
/** Creates the exact elliptical arc occupying one normalized interval. */
export function ellipseSection(
  object: RectangleObject,
  from: number,
  to: number,
): RectangleObject {
  const frame = ellipseFrame(object)!;
  return {
    ...object,
    type: 'arc',
    arcStart: frame.start + frame.sweep * from,
    arcSweep: frame.sweep * (to - from),
  };
}
/** Splits a cubic path at both cut parameters without approximating its Béziers. */
function splitPath(section: CurvedDissectSection): {
  path: EditablePath;
  cut: number;
} {
  let path = section.path!,
    cut = section.segment;
  // Fillet cuts use ellipse angles. Each normalized rational subarc has its own parameterization.
  const weight = path.nodes[cut].weight;
  if (weight) {
    const half = Math.acos(weight);
    const parameter = (fraction: number, angle: number) =>
      Math.sin(fraction * angle) /
      (Math.sin(fraction * angle) + Math.sin((1 - fraction) * angle));
    if (section.to < 1 - 1e-10)
      path = insertNode(path, cut, parameter(section.to, half));
    if (section.from > 1e-10) {
      path = insertNode(
        path,
        cut,
        parameter(section.from / section.to, half * section.to),
      );
      cut++;
    }
    return { path, cut };
  }
  if (section.to < 1 - 1e-10)
    path = insertNode(path, section.segment, section.to);
  if (section.from > 1e-10) {
    path = insertNode(path, section.segment, section.from / section.to);
    cut++;
  }
  return { path, cut };
}
/** Produces the exact highlighted portion of a curved target. */
export function curvedPreview(section: CurvedDissectSection): RectangleObject {
  if (section.kind === 'arc-chord')
    return {
      ...section.chord!.object,
      ...lineFromPoints(section.start, section.end, false),
    };
  if (section.kind === 'ellipse')
    return ellipseSection(
      { ...section.object, closed: false },
      section.from,
      section.to,
    );
  const { path, cut } = splitPath(section);
  const a = path.nodes[cut],
    b = path.nodes[(cut + 1) % path.nodes.length];
  return withEditablePath(section.object, {
    nodes: [
      { ...a, in: undefined },
      { ...b, out: undefined, weight: undefined },
    ],
    closed: false,
  });
}
/** Rebuilds the surviving arcs or Bézier runs, retaining exact controls. */
export function remainingCurvedParts(
  section: CurvedDissectSection,
): RectangleObject[] {
  if (section.kind === 'arc-chord') {
    const { closed: _closed, ...arc } = section.object;
    const runs = remainingDissectPaths(section.chord!) ?? [];
    return [
      arc,
      ...runs.map((nodes) =>
        withEditablePath(section.object, { nodes, closed: false }),
      ),
    ];
  }
  if (section.kind === 'ellipse') {
    if (section.object.type !== 'arc')
      return [ellipseSection(section.object, section.to, section.from + 1)];
    const { closed: _closed, ...open } = section.object;
    const arcs = [
      [0, section.from],
      [section.to, 1],
    ]
      .filter(([a, b]) => b - a > 1e-10)
      .map(([a, b]) => ellipseSection(open, a, b));
    if (!section.object.closed) return arcs;
    const [a, b] = arcWorldEndpoints(section.object);
    return [
      ...arcs,
      withEditablePath(section.object, { nodes: [a, b], closed: false }),
    ];
  }
  const { path, cut } = splitPath(section),
    n = path.nodes.length;
  const runs = path.closed
    ? [Array.from({ length: n }, (_, i) => path.nodes[(cut + 1 + i) % n])]
    : [path.nodes.slice(0, cut + 1), path.nodes.slice(cut + 1)];
  return runs
    .filter((nodes) => nodes.length >= 2)
    .map((nodes) => {
      const copy = nodes.map((node) => ({ ...node }));
      delete copy[0].in;
      delete copy[copy.length - 1].out;
      delete copy[copy.length - 1].weight;
      return withEditablePath(section.object, { nodes: copy, closed: false });
    });
}

// Defines editable path nodes and exact Bézier splitting in document millimetres.
import type { PathNode, RectangleObject } from '../document/document';
import type { WorldPoint } from '../rendering/viewport';
import { heartCurves, pathLocalNodes, shapeWorldPoint } from './shape-geometry';
import { conicPoint } from './path-conic';
import { straightOutline } from './line-delete';

/** A node-editable outline in world coordinates, independent of its object frame. */
export interface EditablePath {
  readonly nodes: readonly PathNode[];
  readonly closed: boolean;
}
/** Reads exact editable anchors, retaining cubic controls and the current affine transform. */
export function editablePath(
  object: RectangleObject,
): EditablePath | undefined {
  if (object.type === 'path')
    return {
      closed: object.closed ?? false,
      nodes: pathLocalNodes(object).map((n) => ({
        ...shapeWorldPoint(object, n),
        ...(n.weight ? { weight: n.weight } : {}),
        ...(n.kind ? { kind: n.kind } : {}),
        ...(n.in ? { in: shapeWorldPoint(object, n.in) } : {}),
        ...(n.out ? { out: shapeWorldPoint(object, n.out) } : {}),
      })),
    };
  if (object.type === 'heart') {
    const curves = heartCurves(object).map((c) =>
      c.map((p) => shapeWorldPoint(object, p)),
    );
    return {
      closed: true,
      nodes: curves.map((curve, i) => ({
        ...curve[0],
        in: curves[(i + curves.length - 1) % curves.length][2],
        out: curve[1],
      })),
    };
  }
  const outline = straightOutline(object);
  return outline && { nodes: outline.points, closed: outline.closed };
}
/** Builds an affine basis enclosing the path's world-space anchors and controls in millimetres. */
export function pathBasis(path: EditablePath) {
  let x = Infinity,
    y = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (const node of path.nodes) {
    for (const point of [node, node.in, node.out]) {
      if (!point) continue;
      x = Math.min(x, point.x);
      y = Math.min(y, point.y);
      right = Math.max(right, point.x);
      bottom = Math.max(bottom, point.y);
    }
  }
  const width = right - x || 1,
    height = bottom - y || 1;
  return { x, y, width, height };
}
/** Reframes world-space anchors and controls without changing their geometric positions. */
export function withEditablePath(
  original: RectangleObject,
  path: EditablePath,
): RectangleObject {
  const basis = pathBasis(path);
  const {
    count: _count,
    vertices: _vertices,
    basis: _basis,
    arcStart: _start,
    arcSweep: _sweep,
    shear: _shear,
    mirrored: _mirrored,
    ...base
  } = original;
  return {
    ...base,
    type: 'path',
    ...basis,
    rotation: 0,
    basis,
    nodes: path.nodes,
    closed: path.closed,
  };
}
/** Translates selected anchors and their cubic controls by a document-space delta. */
export function moveNodes(
  path: EditablePath,
  indices: ReadonlySet<number>,
  delta: WorldPoint,
): EditablePath {
  const shift = (point: WorldPoint): WorldPoint => ({
    x: point.x + delta.x,
    y: point.y + delta.y,
  });
  return {
    ...path,
    nodes: path.nodes.map((node, index) =>
      indices.has(index)
        ? {
            ...shift(node),
            ...(node.weight ? { weight: node.weight } : {}),
            ...(node.kind ? { kind: node.kind } : {}),
            ...(node.in ? { in: shift(node.in) } : {}),
            ...(node.out ? { out: shift(node.out) } : {}),
          }
        : node,
    ),
  };
}
/** Moves a node and translates its attached controls by the same displacement. */
export function moveNode(
  path: EditablePath,
  index: number,
  target: WorldPoint,
): EditablePath {
  const node = path.nodes[index];
  if (!node) return path;
  return moveNodes(path, new Set([index]), {
    x: target.x - node.x,
    y: target.y - node.y,
  });
}
/** Moves one control and maintains the selected node's tangent constraint. */
export function moveControl(
  path: EditablePath,
  index: number,
  side: 'in' | 'out',
  target: WorldPoint,
): EditablePath {
  return {
    ...path,
    nodes: path.nodes.map((node, i) => {
      if (i !== index) return node;
      const next = { ...node, [side]: target };
      const opposite = side === 'in' ? 'out' : 'in';
      const other = node[opposite];
      if (!node.kind || !other) return next;
      const dx = target.x - node.x,
        dy = target.y - node.y;
      const length = Math.hypot(dx, dy);
      if (length === 0) {
        if (node.kind === 'symmetric')
          next[opposite] = { x: node.x, y: node.y };
        return next;
      }
      const otherLength =
        node.kind === 'symmetric'
          ? length
          : Math.hypot(other.x - node.x, other.y - node.y);
      next[opposite] = {
        x: node.x - (dx * otherLength) / length,
        y: node.y - (dy * otherLength) / length,
      };
      return next;
    }),
  };
}
/** Evaluates a cubic Bézier at a parameter in [0,1]. */
export function cubicAt(c: readonly WorldPoint[], t: number): WorldPoint {
  const u = 1 - t;
  return {
    x:
      u ** 3 * c[0].x +
      3 * u * u * t * c[1].x +
      3 * u * t * t * c[2].x +
      t ** 3 * c[3].x,
    y:
      u ** 3 * c[0].y +
      3 * u * u * t * c[1].y +
      3 * u * t * t * c[2].y +
      t ** 3 * c[3].y,
  };
}
/** Finds the closest parameter on an exact line or cubic for a pointer hit. */
export function nearestSegment(
  path: EditablePath,
  point: WorldPoint,
  tolerance: number,
): { index: number; t: number } | undefined {
  const count = path.closed ? path.nodes.length : path.nodes.length - 1;
  let best: { index: number; t: number } | undefined,
    bestDistance = tolerance;
  for (let i = 0; i < count; i++) {
    const a = path.nodes[i],
      b = path.nodes[(i + 1) % path.nodes.length];
    let t = 0;
    if (!a.out && !b.in) {
      const dx = b.x - a.x,
        dy = b.y - a.y,
        len = dx * dx + dy * dy;
      t = len
        ? Math.max(
            0,
            Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / len),
          )
        : 0;
    } else {
      const c = [a, a.out ?? a, b.in ?? b, b];
      const at = (t: number) =>
        a.weight ? conicPoint(a, b, t) : cubicAt(c, t);
      // Parameter search is used only for picking; subdivision below retains the exact curve.
      let nearest = Infinity,
        k = 0;
      for (let j = 0; j <= 64; j++) {
        const q = at(j / 64),
          d = Math.hypot(q.x - point.x, q.y - point.y);
        if (d < nearest) {
          nearest = d;
          k = j;
        }
      }
      let lo = Math.max(0, (k - 1) / 64),
        hi = Math.min(1, (k + 1) / 64);
      for (let j = 0; j < 40; j++) {
        const m1 = lo + (hi - lo) / 3,
          m2 = hi - (hi - lo) / 3,
          p1 = at(m1),
          p2 = at(m2);
        if (
          Math.hypot(p1.x - point.x, p1.y - point.y) <
          Math.hypot(p2.x - point.x, p2.y - point.y)
        )
          hi = m2;
        else lo = m1;
      }
      t = (lo + hi) / 2;
    }
    const q = a.weight
      ? conicPoint(a, b, t)
      : a.out || b.in
        ? cubicAt([a, a.out ?? a, b.in ?? b, b], t)
        : { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
    const d = Math.hypot(q.x - point.x, q.y - point.y);
    if (d <= bestDistance && t > 1e-8 && t < 1 - 1e-8) {
      best = { index: i, t };
      bestDistance = d;
    }
  }
  return best;
}
/** Keep an exact subdivision smooth when it shortens one symmetric handle. */
function preserveSplitConstraint(node: PathNode): PathNode {
  if (node.kind !== 'symmetric' || !node.in || !node.out) return node;
  const incoming = Math.hypot(node.in.x - node.x, node.in.y - node.y);
  const outgoing = Math.hypot(node.out.x - node.x, node.out.y - node.y);
  return Math.abs(incoming - outgoing) > Math.max(1, incoming, outgoing) * 1e-12
    ? { ...node, kind: 'smooth' }
    : node;
}

/** Splits a segment using de Casteljau, retaining its exact cubic geometry. */
export function insertNode(
  path: EditablePath,
  index: number,
  t: number,
): EditablePath {
  const nodes = path.nodes.map((n) => ({ ...n })),
    next = (index + 1) % nodes.length,
    a = nodes[index],
    b = nodes[next];
  const lerp = (p: WorldPoint, q: WorldPoint): WorldPoint => ({
    x: p.x + (q.x - p.x) * t,
    y: p.y + (q.y - p.y) * t,
  });
  let node: PathNode;
  if (a.weight && a.out) {
    // Homogeneous de Casteljau, followed by normalizing both endpoint weights to one.
    const left = 1 - t + t * a.weight,
      right = (1 - t) * a.weight + t;
    const middle = Math.sqrt((1 - t) * left + t * right);
    const weightedControl = { x: a.out.x * a.weight, y: a.out.y * a.weight };
    const first = lerp(a, weightedControl);
    nodes[index] = {
      ...a,
      out: { x: first.x / left, y: first.y / left },
      weight: left / middle,
    };
    const control = lerp(weightedControl, b);
    node = {
      ...conicPoint(a, b, t),
      out: { x: control.x / right, y: control.y / right },
      weight: right / middle,
    };
  } else if (a.out || b.in) {
    const ab = lerp(a, a.out ?? a),
      bc = lerp(a.out ?? a, b.in ?? b),
      cd = lerp(b.in ?? b, b),
      abc = lerp(ab, bc),
      bcd = lerp(bc, cd),
      centre = lerp(abc, bcd);
    nodes[index] = preserveSplitConstraint({ ...a, out: ab });
    nodes[next] = preserveSplitConstraint({ ...b, in: cd });
    node = { ...centre, in: abc, out: bcd };
  } else node = lerp(a, b);
  nodes.splice(index + 1, 0, node);
  return { ...path, nodes };
}
/** Deletes selected anchors only if the remaining open or closed path remains valid. */
export function removeNodes(
  path: EditablePath,
  indices: ReadonlySet<number>,
): EditablePath | undefined {
  const nodes = path.nodes.flatMap((n, i) => {
    if (indices.has(i)) return [];
    if (n.weight && indices.has((i + 1) % path.nodes.length)) {
      const { weight, out, ...anchor } = n;
      return [anchor];
    }
    return [n];
  });
  if (
    nodes.length === path.nodes.length ||
    nodes.length < (path.closed ? 3 : 2)
  )
    return;
  return { ...path, nodes };
}

/** Deletes an anchor only when the remaining open or closed path remains valid. */
export function removeNode(
  path: EditablePath,
  index: number,
): EditablePath | undefined {
  return removeNodes(path, new Set([index]));
}

// Applies explicit node and segment actions to exact document-space Bézier paths.
import type { PathNode } from '../document/document';
import type { EditablePath } from './node-edit';

/** Tangent behaviour selected for one or more path anchors. */
export type NodeKind = 'corner' | 'smooth' | 'symmetric';

/** Makes selected corners sharp or aligns their handles for smooth node types. */
export function setNodeKind(
  path: EditablePath,
  indices: ReadonlySet<number>,
  kind: NodeKind,
): EditablePath {
  const nodes = path.nodes.map((node, index): PathNode => {
    if (!indices.has(index)) return node;
    if (
      node.weight ||
      path.nodes[(index + path.nodes.length - 1) % path.nodes.length].weight
    )
      return node;
    if (kind === 'corner') {
      const { kind: _kind, in: _incoming, out: _outgoing, ...corner } = node;
      return corner;
    }
    const previous =
      index > 0
        ? path.nodes[index - 1]
        : path.closed
          ? path.nodes.at(-1)
          : undefined;
    const next =
      index + 1 < path.nodes.length
        ? path.nodes[index + 1]
        : path.closed
          ? path.nodes[0]
          : undefined;
    const out = node.out && { x: node.out.x - node.x, y: node.out.y - node.y };
    const incoming = node.in && {
      x: node.x - node.in.x,
      y: node.y - node.in.y,
    };
    const tangent =
      out && Math.hypot(out.x, out.y) > 1e-12
        ? out
        : incoming && Math.hypot(incoming.x, incoming.y) > 1e-12
          ? incoming
          : {
              x: (next?.x ?? node.x) - (previous?.x ?? node.x),
              y: (next?.y ?? node.y) - (previous?.y ?? node.y),
            };
    const length = Math.hypot(tangent.x, tangent.y);
    if (length < 1e-12) return { ...node, kind };
    const unit = { x: tangent.x / length, y: tangent.y / length };
    const incomingLength = node.in
      ? Math.hypot(node.in.x - node.x, node.in.y - node.y)
      : previous
        ? Math.hypot(previous.x - node.x, previous.y - node.y) / 3
        : 0;
    const outgoingLength = node.out
      ? Math.hypot(node.out.x - node.x, node.out.y - node.y)
      : next
        ? Math.hypot(next.x - node.x, next.y - node.y) / 3
        : 0;
    const equalLength =
      incomingLength && outgoingLength
        ? (incomingLength + outgoingLength) / 2
        : incomingLength || outgoingLength;
    const inLength = kind === 'symmetric' ? equalLength : incomingLength;
    const outLength = kind === 'symmetric' ? equalLength : outgoingLength;
    return {
      ...node,
      kind,
      ...(previous && inLength
        ? {
            in: {
              x: node.x - unit.x * inLength,
              y: node.y - unit.y * inLength,
            },
          }
        : {}),
      ...(next && outLength
        ? {
            out: {
              x: node.x + unit.x * outLength,
              y: node.y + unit.y * outLength,
            },
          }
        : {}),
    };
  });
  return { ...path, nodes };
}

/** Finds segments whose two endpoint anchors are selected. */
export function selectedSegments(
  path: EditablePath,
  indices: ReadonlySet<number>,
): number[] {
  const count = path.closed ? path.nodes.length : path.nodes.length - 1;
  return Array.from({ length: count }, (_, index) => index).filter(
    (index) =>
      indices.has(index) && indices.has((index + 1) % path.nodes.length),
  );
}

/** Removes only the handles belonging to segments between selected anchors. */
export function straightenSegments(
  path: EditablePath,
  indices: ReadonlySet<number>,
): EditablePath {
  const nodes = path.nodes.map((node) => ({ ...node }));
  for (const index of selectedSegments(path, indices)) {
    delete nodes[index].weight;
    delete (nodes[index] as { out?: unknown }).out;
    delete (nodes[(index + 1) % nodes.length] as { in?: unknown }).in;
  }
  return { ...path, nodes };
}

/** Reverses traversal while retaining every exact segment and Bézier control. */
export function reversePath(path: EditablePath): EditablePath {
  return {
    ...path,
    nodes: [...path.nodes]
      .reverse()
      .map(({ in: incoming, out, weight, ...node }, i) => {
        const previous =
          path.nodes[(path.nodes.length * 2 - 2 - i) % path.nodes.length];
        return {
          ...node,
          ...(out && !weight ? { in: out } : {}),
          ...(previous.weight
            ? { weight: previous.weight, out: previous.out }
            : incoming
              ? { out: incoming }
              : {}),
        };
      }),
  };
}

/** Splits one node in world millimetres while retaining exact line and Bézier segments. */
export function splitPathAtNode(
  path: EditablePath,
  index: number,
): EditablePath[] | undefined {
  const count = path.nodes.length;
  if (!Number.isInteger(index) || index < 0 || index >= count) return;
  if (!path.closed && (index === 0 || index === count - 1)) return;
  const original = path.nodes[index];
  const { in: _incoming, ...start } = original;
  const { out: _outgoing, weight: _weight, ...end } = original;
  if (path.closed) {
    const between = Array.from(
      { length: count - 1 },
      (_, step) => path.nodes[(index + step + 1) % count],
    );
    return [{ closed: false, nodes: [start, ...between, end] }];
  }
  return [
    { closed: false, nodes: [...path.nodes.slice(0, index), end] },
    { closed: false, nodes: [start, ...path.nodes.slice(index + 1)] },
  ];
}

/** Identifies an interior corner joining two nondegenerate straight segments. */
export function canChamferNode(path: EditablePath, index: number): boolean {
  const count = path.nodes.length;
  if (
    !Number.isInteger(index) ||
    index < 0 ||
    index >= count ||
    (!path.closed && (index === 0 || index === count - 1))
  )
    return false;
  const previous = path.nodes[(index + count - 1) % count];
  const node = path.nodes[index];
  const next = path.nodes[(index + 1) % count];
  const ax = previous.x - node.x,
    ay = previous.y - node.y;
  const bx = next.x - node.x,
    by = next.y - node.y;
  const aLength = Math.hypot(ax, ay),
    bLength = Math.hypot(bx, by);
  return (
    !previous.out &&
    !node.in &&
    !node.out &&
    !next.in &&
    aLength > 1e-9 &&
    bLength > 1e-9 &&
    Math.abs(ax * by - ay * bx) > aLength * bLength * 1e-10
  );
}

/** Replaces a straight corner by a chamfer with equal setback in millimetres. */
export function chamferNode(
  path: EditablePath,
  index: number,
  distance: number,
): EditablePath | undefined {
  if (
    !canChamferNode(path, index) ||
    !Number.isFinite(distance) ||
    distance <= 0
  )
    return;
  const node = path.nodes[index];
  const previous =
    path.nodes[(index + path.nodes.length - 1) % path.nodes.length];
  const next = path.nodes[(index + 1) % path.nodes.length];
  const previousLength = Math.hypot(previous.x - node.x, previous.y - node.y);
  const nextLength = Math.hypot(next.x - node.x, next.y - node.y);
  // Leave both adjoining segments positive, with a 1 nanometre numerical tolerance.
  if (distance >= Math.min(previousLength, nextLength) - 1e-6) return;
  const along = (p: PathNode, length: number): PathNode => ({
    x: node.x + ((p.x - node.x) * distance) / length,
    y: node.y + ((p.y - node.y) * distance) / length,
  });
  const nodes = [...path.nodes];
  nodes.splice(
    index,
    1,
    along(previous, previousLength),
    along(next, nextLength),
  );
  return { ...path, nodes };
}

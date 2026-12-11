// Plans simultaneous fillets or chamfers against the original millimetre path.
import type { PathNode } from '../document/document';
import { filletNode } from './fillet';
import { canChamferNode, chamferNode } from './node-actions';
import type { EditablePath } from './node-edit';

/** Either a complete replacement path or an explanation the corner dialog can show. */
type CornerResult = { path: EditablePath } | { error: string };

/** Trims each corner independently and checks the combined trim on every shared edge. */
export function editCorners(
  path: EditablePath,
  indices: ReadonlySet<number>,
  action: 'fillet' | 'chamfer',
  size: number,
): CornerResult {
  const dimension = action === 'fillet' ? 'radius' : 'distance';
  if (!indices.size) return { error: 'Select at least one corner.' };
  if (!(size > 0) || !Number.isFinite(size))
    return { error: `Enter a positive ${dimension} in millimetres.` };
  const replacements = new Map<number, readonly PathNode[]>();
  const operation = action === 'fillet' ? filletNode : chamferNode;
  const nodes = path.nodes,
    count = nodes.length;
  for (const index of indices) {
    if (!canChamferNode(path, index))
      return {
        error: `Node ${index + 1} must be a corner between two straight segments. Deselect it and try again.`,
      };
    // A three-node window reuses the single-corner construction in constant space.
    const next = nodes[(index + 1) % count];
    const corner = {
      closed: false,
      nodes: [
        nodes[(index + count - 1) % count],
        nodes[index],
        { x: next.x, y: next.y },
      ],
    };
    const result = operation(corner, 1, size);
    if (!result)
      return {
        error: `The ${dimension} does not fit at node ${index + 1}. Try a smaller value.`,
      };
    replacements.set(index, result.nodes.slice(1, 3));
  }
  for (const [index, pair] of replacements) {
    const next = (index + 1) % count,
      neighbour = replacements.get(next);
    if (!neighbour) continue;
    const a = nodes[index],
      b = nodes[next];
    const trimmed =
      Math.hypot(pair[1].x - a.x, pair[1].y - a.y) +
      Math.hypot(neighbour[0].x - b.x, neighbour[0].y - b.y);
    // Keep at least the same one-nanometre clearance as single-corner edits.
    if (Math.hypot(b.x - a.x, b.y - a.y) - trimmed <= 1e-6)
      return {
        error: `The corners at nodes ${index + 1} and ${next + 1} need more room on their shared edge. Reduce the ${dimension}.`,
      };
  }
  return {
    path: {
      ...path,
      nodes: nodes.flatMap((node, i) => replacements.get(i) ?? [node]),
    },
  };
}

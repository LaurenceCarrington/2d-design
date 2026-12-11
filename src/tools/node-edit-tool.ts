// Edits exact path anchors and cubic controls using screen-sized canvas feedback.
import type { KeyboardControls } from '../app/keyboard-controls';
import type { SelectionState } from '../app/selection-state';
import type { ToolState } from '../app/tool-state';
import {
  objectsInPaintOrder,
  type DesignDocument,
  type RectangleObject,
} from '../document/document';
import {
  editablePath,
  insertNode,
  moveControl,
  moveNodes,
  nearestSegment,
  removeNodes,
  withEditablePath,
  type EditablePath,
} from '../geometry/node-edit';
import { findShapeAtPoint, shapeBounds } from '../geometry/shape-geometry';
import {
  reversePath,
  selectedSegments,
  setNodeKind,
  straightenSegments,
  splitPathAtNode,
  canChamferNode,
  type NodeKind,
} from '../geometry/node-actions';
import { editCorners } from '../geometry/edit-corners';
import type { GridSnapIndicator } from '../rendering/grid-snap-indicator';
import type { CanvasNavigation } from '../rendering/navigation';
import { screenToWorld, type WorldPoint } from '../rendering/viewport';

/** A node drag holds immutable source geometry for one undoable edit. */
type NodeDrag = {
  kind: 'node';
  pointerId: number;
  before: RectangleObject;
  path: EditablePath;
  index: number;
  indices: ReadonlySet<number>;
  side: 'node' | 'in' | 'out';
  start: WorldPoint;
  origin: WorldPoint;
  moved: boolean;
  clickAction?: 'toggle' | 'single';
};

/** A marquee keeps the previous node selection for additive selection and cancellation. */
type MarqueeDrag = {
  kind: 'marquee';
  pointerId: number;
  start: WorldPoint;
  end: WorldPoint;
  original: ReadonlySet<number>;
  additive: boolean;
  moved: boolean;
};

/** The active pointer gesture is either moving anchors or selecting them. */
type Drag = NodeDrag | MarqueeDrag;

/** Contextual node actions offered by the selection bar. */
export type NodeEditAction =
  NodeKind | 'straighten' | 'reverse' | 'select-all' | 'split' | 'delete';

/** Node-selection state used to enable the contextual actions. */
export interface NodeEditState {
  readonly available: boolean;
  readonly selectedCount: number;
  readonly kind: NodeKind | 'mixed' | undefined;
  readonly canStraighten: boolean;
  readonly canDelete: boolean;
  readonly canSplit: boolean;
  readonly canChamfer: boolean;
}

/** Exposes the tool's selection and commands without exposing mutable node state. */
export interface NodeEditControls {
  cancel(): void;
  getState(): NodeEditState;
  execute(action: NodeEditAction): boolean;
  /** Applies every selected corner as one history entry, returning a validation message on failure. */
  applyCorners(action: 'fillet' | 'chamfer', size: number): string | undefined;
  subscribe(listener: () => void): () => void;
}
/** Installs node editing and returns cancellation for navigation and history. */
export function enableNodeEditTool(
  svg: SVGSVGElement,
  document: DesignDocument,
  navigation: CanvasNavigation,
  keyboard: KeyboardControls,
  tools: ToolState,
  selection: SelectionState,
  snapping: GridSnapIndicator,
  signal: AbortSignal,
): NodeEditControls {
  const ns = 'http://www.w3.org/2000/svg';
  const overlay = window.document.createElementNS(ns, 'g');
  overlay.classList.add('node-edit-overlay');
  overlay.setAttribute('aria-hidden', 'true');
  overlay.setAttribute('pointer-events', 'none');
  svg.append(overlay);
  const marquee = window.document.createElementNS(ns, 'rect');
  marquee.classList.add('node-edit-marquee');
  marquee.setAttribute('aria-hidden', 'true');
  marquee.setAttribute('pointer-events', 'none');
  marquee.setAttribute('display', 'none');
  svg.append(marquee);
  let selectedIndices = new Set<number>();
  let drag: Drag | undefined;
  const listeners = new Set<() => void>();
  let lastState = '';
  /** Summarizes selection without exposing the editable path or mutable indices. */
  function getState(): NodeEditState {
    const object = current(),
      path = object && editablePath(object);
    if (!path)
      return {
        available: false,
        selectedCount: 0,
        kind: undefined,
        canStraighten: false,
        canDelete: false,
        canSplit: false,
        canChamfer: false,
      };
    const indices = [...selectedIndices].filter(
      (index) => index >= 0 && index < path.nodes.length,
    );
    const kinds = new Set(
      indices.map((index) => path.nodes[index].kind ?? 'corner'),
    );
    return {
      available: true,
      selectedCount: indices.length,
      kind: kinds.size === 1 ? [...kinds][0] : kinds.size ? 'mixed' : undefined,
      canDelete: Boolean(removeNodes(path, new Set(indices))),
      // Opening a boundary must not silently remove or invalidate fills.
      canSplit:
        indices.length === 1 &&
        !object?.fill &&
        !object?.fillRegions?.length &&
        !document.objects.some((item) =>
          [item.fill, ...(item.fillRegions ?? [])].some(
            (fill) =>
              fill?.inclusions?.includes(object!.id) ||
              fill?.exclusions?.includes(object!.id),
          ),
        ) &&
        Boolean(splitPathAtNode(path, indices[0])),
      canChamfer:
        indices.length > 1 ||
        (indices.length === 1 && canChamferNode(path, indices[0])),
      canStraighten: selectedSegments(path, new Set(indices)).some((index) =>
        Boolean(
          path.nodes[index].out ||
          path.nodes[(index + 1) % path.nodes.length].in,
        ),
      ),
    };
  }
  /** Notifies the bar only when its enabled or selected state changes. */
  function publish(): void {
    const key = JSON.stringify(getState());
    if (key === lastState) return;
    lastState = key;
    listeners.forEach((listener) => listener());
  }
  /** Finds the one editable object currently owned by this tool. */
  function current(): RectangleObject | undefined {
    if (tools.getActive() !== 'node-edit') return;
    const id = selection.getSelectedIds()[0];
    return document.objects.find(
      (object) => object.id === id && document.canEditLayer(object.layerId),
    );
  }
  /** Maps a client position to millimetres independently of zoom and pan. */
  function point(event: MouseEvent): WorldPoint {
    const bounds = svg.getBoundingClientRect();
    return screenToWorld(
      { x: event.clientX - bounds.left, y: event.clientY - bounds.top },
      navigation.getViewport(),
    );
  }
  /** Draws node squares and selected-node control arms in screen pixels. */
  function render(): void {
    const object = current(),
      path = object && editablePath(object),
      scale = navigation.getViewport().scale;
    overlay.replaceChildren();
    if (!path) {
      if (object) {
        const bounds = shapeBounds(object);
        const message = window.document.createElementNS(ns, 'text');
        message.classList.add('node-edit-unavailable');
        message.setAttribute('x', String(bounds.x));
        message.setAttribute('y', String(bounds.y - 10 / scale));
        message.setAttribute('font-size', String(12 / scale));
        message.textContent = 'Node editing is not available for this curve';
        overlay.append(message);
      }
      publish();
      return;
    }
    selectedIndices = new Set(
      [...selectedIndices].filter((index) => index < path.nodes.length),
    );
    const selectedIndex =
      selectedIndices.size === 1 ? [...selectedIndices][0] : undefined;
    const selected =
      selectedIndex === undefined ? undefined : path.nodes[selectedIndex];
    if (selected)
      for (const side of ['in', 'out'] as const) {
        const control = selected[side];
        if (!control) continue;
        const line = window.document.createElementNS(ns, 'line');
        line.classList.add('node-control-line');
        for (const [key, value] of Object.entries({
          x1: selected.x,
          y1: selected.y,
          x2: control.x,
          y2: control.y,
        }))
          line.setAttribute(key, String(value));
        const circle = window.document.createElementNS(ns, 'circle');
        circle.classList.add('node-control-handle');
        circle.dataset.nodeControl = side;
        circle.setAttribute('cx', String(control.x));
        circle.setAttribute('cy', String(control.y));
        circle.setAttribute('r', String(4 / scale));
        overlay.append(line, circle);
      }
    for (const [index, node] of path.nodes.entries()) {
      const square = window.document.createElementNS(ns, 'rect');
      square.classList.add('node-edit-handle');
      square.classList.toggle('is-active', selectedIndices.has(index));
      square.dataset.node = String(index);
      for (const [key, value] of Object.entries({
        x: node.x - 4 / scale,
        y: node.y - 4 / scale,
        width: 8 / scale,
        height: 8 / scale,
      }))
        square.setAttribute(key, String(value));
      overlay.append(square);
    }
    publish();
  }
  /** Restores the starting object or node selection and releases pointer capture. */
  function cancel(): void {
    const old = drag;
    drag = undefined;
    snapping.clear();
    marquee.setAttribute('display', 'none');
    if (old?.kind === 'node' && old.moved)
      document.updateObject(old.before.id, old.before, false);
    if (old?.kind === 'marquee') selectedIndices = new Set(old.original);
    if (old && svg.hasPointerCapture(old.pointerId))
      svg.releasePointerCapture(old.pointerId);
    render();
  }
  /** Finds the nearest node or the selected node's visible control within eight pixels. */
  function handle(
    path: EditablePath,
    p: WorldPoint,
  ):
    | { index: number; side: 'node' | 'in' | 'out'; origin: WorldPoint }
    | undefined {
    const scale = navigation.getViewport().scale,
      radius = 8 / scale;
    let best:
        | { index: number; side: 'node' | 'in' | 'out'; origin: WorldPoint }
        | undefined,
      distance = radius;
    for (const [index, node] of path.nodes.entries()) {
      const d = Math.hypot(node.x - p.x, node.y - p.y);
      if (d <= distance) {
        best = { index, side: 'node', origin: node };
        distance = d;
      }
    }
    if (selectedIndices.size === 1) {
      const selectedIndex = [...selectedIndices][0];
      const node = path.nodes[selectedIndex];
      if (node)
        for (const side of ['in', 'out'] as const) {
          const control = node[side];
          if (!control) continue;
          const d = Math.hypot(control.x - p.x, control.y - p.y);
          if (d < distance) {
            best = { index: selectedIndex, side, origin: control };
            distance = d;
          }
        }
    }
    return best;
  }
  svg.addEventListener(
    'pointerdown',
    (event) => {
      if (
        tools.getActive() !== 'node-edit' ||
        event.button !== 0 ||
        !event.isPrimary ||
        keyboard.isSpaceHeld() ||
        drag
      )
        return;
      const p = point(event),
        object = current(),
        path = object && editablePath(object),
        found = path && handle(path, p);
      event.preventDefault();
      svg.focus();
      if (object && path && found) {
        let clickAction: NodeDrag['clickAction'];
        if (found.side === 'node') {
          const alreadySelected = selectedIndices.has(found.index);
          if (event.shiftKey) {
            if (alreadySelected) clickAction = 'toggle';
            else selectedIndices.add(found.index);
          } else if (!alreadySelected) selectedIndices = new Set([found.index]);
          else if (selectedIndices.size > 1) clickAction = 'single';
        }
        drag = {
          kind: 'node',
          pointerId: event.pointerId,
          before: object,
          path,
          index: found.index,
          indices: new Set(selectedIndices),
          side: found.side,
          start: p,
          origin: found.origin,
          moved: false,
          clickAction,
        };
      } else {
        // Delay outline selection until release so an empty-space drag can select nodes.
        drag = {
          kind: 'marquee',
          pointerId: event.pointerId,
          start: p,
          end: p,
          original: new Set(selectedIndices),
          additive: event.shiftKey,
          moved: false,
        };
      }
      svg.setPointerCapture(event.pointerId);
      render();
    },
    { signal },
  );
  svg.addEventListener(
    'pointermove',
    (event) => {
      const active = drag;
      if (!active || active.pointerId !== event.pointerId) return;
      const p = point(event);
      if (
        !active.moved &&
        Math.hypot(p.x - active.start.x, p.y - active.start.y) *
          navigation.getViewport().scale <
          2
      )
        return;
      if (active.kind === 'marquee') {
        active.moved = true;
        active.end = p;
        const x = Math.min(active.start.x, p.x),
          y = Math.min(active.start.y, p.y);
        const width = Math.abs(p.x - active.start.x),
          height = Math.abs(p.y - active.start.y);
        for (const [key, value] of Object.entries({ x, y, width, height }))
          marquee.setAttribute(key, String(value));
        marquee.removeAttribute('display');
        const object = current(),
          path = object && editablePath(object);
        const inside =
          path?.nodes.flatMap((node, index) =>
            node.x >= x &&
            node.x <= x + width &&
            node.y >= y &&
            node.y <= y + height
              ? [index]
              : [],
          ) ?? [];
        selectedIndices = new Set(
          active.additive ? [...active.original, ...inside] : inside,
        );
        render();
        return;
      }
      const raw = {
        x: active.origin.x + p.x - active.start.x,
        y: active.origin.y + p.y - active.start.y,
      };
      const target = snapping.snap(raw, undefined, {
        excluded: new Set([active.before.id]),
      });
      const path =
        active.side === 'node'
          ? moveNodes(active.path, active.indices, {
              x: target.x - active.origin.x,
              y: target.y - active.origin.y,
            })
          : moveControl(active.path, active.index, active.side, target);
      document.updateObject(
        active.before.id,
        withEditablePath(active.before, path),
        false,
      );
      active.moved = true;
    },
    { signal },
  );
  svg.addEventListener(
    'pointerup',
    (event) => {
      const active = drag;
      if (!active || active.pointerId !== event.pointerId) return;
      drag = undefined;
      marquee.setAttribute('display', 'none');
      snapping.clear();
      if (svg.hasPointerCapture(event.pointerId))
        svg.releasePointerCapture(event.pointerId);
      if (active.kind === 'node') {
        if (active.moved)
          document.commitObject(active.before.id, active.before);
        else if (active.clickAction === 'toggle')
          selectedIndices.delete(active.index);
        else if (active.clickAction === 'single')
          selectedIndices = new Set([active.index]);
      } else if (!active.moved && !active.additive) {
        const hit = findShapeAtPoint(
          objectsInPaintOrder(document).filter((item) =>
            document.canEditLayer(item.layerId),
          ),
          active.start,
          4 / navigation.getViewport().scale,
        );
        selection.setSelectedId(hit?.id ?? null);
        selectedIndices.clear();
      }
      render();
    },
    { signal },
  );
  /** Cancels only a gesture associated with the affected pointer. */
  function cancelPointer(event: PointerEvent): void {
    if (drag?.pointerId === event.pointerId) cancel();
  }
  svg.addEventListener('pointercancel', cancelPointer, { signal });
  svg.addEventListener('lostpointercapture', cancelPointer, { signal });
  svg.addEventListener(
    'dblclick',
    (event) => {
      if (tools.getActive() !== 'node-edit' || keyboard.isSpaceHeld()) return;
      const object = current(),
        path = object && editablePath(object);
      if (!object || !path) return;
      const p = point(event);
      if (handle(path, p)) return;
      const hit = nearestSegment(path, p, 4 / navigation.getViewport().scale);
      if (!hit) return;
      const next = insertNode(path, hit.index, hit.t);
      document.updateObject(object.id, withEditablePath(object, next));
      selectedIndices = new Set([hit.index + 1]);
      render();
      event.preventDefault();
    },
    { signal },
  );
  /** Deletes the selected nodes together without invalidating the path. */
  function deleteNode(): boolean {
    if (tools.getActive() !== 'node-edit' || selectedIndices.size === 0)
      return false;
    const object = current(),
      path = object && editablePath(object);
    if (!object || !path) return true;
    const next = removeNodes(path, selectedIndices);
    if (next) {
      document.updateObject(object.id, withEditablePath(object, next));
      selectedIndices.clear();
      render();
    }
    return true;
  }
  /** Validates the entire selection before changing document or node selection state. */
  function applyCorners(
    action: 'chamfer' | 'fillet',
    size: number,
  ): string | undefined {
    if (drag) cancel();
    const object = current(),
      path = object && editablePath(object);
    if (!object || !path) return 'Select a path with editable corners.';
    const result = editCorners(path, selectedIndices, action, size);
    if ('error' in result) return result.error;
    selectedIndices.clear();
    document.updateObject(object.id, withEditablePath(object, result.path));
    render();
  }
  /** Runs one contextual action as a single undoable document edit. */
  function execute(action: NodeEditAction): boolean {
    if (drag) cancel();
    const object = current(),
      path = object && editablePath(object);
    if (!object || !path) return false;
    if (action === 'delete') {
      if (!getState().canDelete) return false;
      return deleteNode();
    }
    if (action === 'split') {
      if (!getState().canSplit) return false;
      const parts = splitPathAtNode(path, [...selectedIndices][0]);
      if (!parts) return false;
      selectedIndices.clear();
      return document.splitObject(
        object.id,
        parts.map((part) => withEditablePath(object, part)),
      );
    }
    if (action === 'select-all') {
      selectedIndices = new Set(path.nodes.map((_, index) => index));
      render();
      return true;
    }
    let next: EditablePath;
    if (action === 'reverse') {
      next = reversePath(path);
      selectedIndices = new Set(
        [...selectedIndices].map((index) => path.nodes.length - 1 - index),
      );
    } else if (action === 'straighten') {
      if (!getState().canStraighten) return false;
      next = straightenSegments(path, selectedIndices);
    } else {
      if (!selectedIndices.size) return false;
      next = setNodeKind(path, selectedIndices, action);
    }
    if (JSON.stringify(path) === JSON.stringify(next)) {
      render();
      return false;
    }
    document.updateObject(object.id, withEditablePath(object, next));
    render();
    return true;
  }
  const subscriptions = [
    document.subscribe(render),
    navigation.subscribe(render),
    selection.subscribe(() => {
      selectedIndices.clear();
      render();
    }),
    tools.subscribe((mode) => {
      if (mode !== 'node-edit') {
        cancel();
        selectedIndices.clear();
      }
      render();
    }),
    keyboard.onSpaceChange((held) => {
      if (held) cancel();
    }),
    keyboard.onFocusLost(cancel),
    keyboard.registerCommand('Delete', deleteNode),
    keyboard.registerCommand('Backspace', deleteNode),
    keyboard.registerCommand('Escape', () => {
      if (tools.getActive() !== 'node-edit') return false;
      if (drag) {
        cancel();
        return true;
      }
      if (selectedIndices.size) {
        selectedIndices.clear();
        render();
        return true;
      }
      return false;
    }),
  ];
  signal.addEventListener(
    'abort',
    () => {
      cancel();
      subscriptions.forEach((unsubscribe) => unsubscribe());
      listeners.clear();
    },
    { once: true },
  );
  return {
    cancel,
    getState,
    execute,
    applyCorners,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

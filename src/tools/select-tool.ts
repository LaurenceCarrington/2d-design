// Handles outline selection and direct transformations of existing objects.
import type { KeyboardControls } from '../app/keyboard-controls';
import type { SelectionState } from '../app/selection-state';
import type { ToolState } from '../app/tool-state';
import {
  objectsInPaintOrder,
  type DesignDocument,
  type RectangleObject,
} from '../document/document';
import type { RectangleBounds } from '../document/rectangle';
import { dragBounds } from '../geometry/drag-bounds';
import { containsFillPoint } from '../geometry/fill-hit';
import {
  lineFromPoints,
  lineSelectionHandles,
} from '../geometry/line-geometry';
import {
  arcEditGeometry,
  arcHandles,
  circularArc,
  dragArcHandle,
  type ArcEditGeometry,
  type ArcHandle,
  type CircularArc,
} from '../geometry/arc-edit';
import {
  findShapeAtPoint,
  selectionBounds,
  shapeBounds,
} from '../geometry/shape-geometry';
import {
  rotateGroup,
  scaleGroup,
  rectangleCentre,
  rectangleHandles,
  selectionHandleVisible,
} from '../geometry/rectangle-transform';
import type { CanvasNavigation } from '../rendering/navigation';
import type { GridSnapIndicator } from '../rendering/grid-snap-indicator';
import { screenToWorld, type WorldPoint } from '../rendering/viewport';

/** Pointer gesture and its original geometry, kept outside document history until release. */
type Gesture = {
  pointerId: number;
  start: WorldPoint;
  startClient: WorldPoint;
  kind:
    | 'click'
    | 'toggle'
    | 'move'
    | 'line-end'
    | 'resize'
    | 'rotate'
    | 'move-group'
    | 'resize-group'
    | 'rotate-group'
    | 'arc-handle';
  frame?: RectangleBounds;
  group?: { id: string; bounds: RectangleBounds }[];
  id?: string;
  before?: RectangleBounds;
  handle?: number;
  moved?: boolean;
  previousSelection?: readonly string[];
  marqueeBounds?: { id: string; bounds: RectangleBounds }[];
  fastMove?: boolean;
  startGroupRotation?: number;
  arcBefore?: RectangleObject & ArcEditGeometry;
  arc?: CircularArc;
  moveDelta?: WorldPoint;
  snapAnchor?: WorldPoint;
};

/** Optional rendering-only translation for very large whole-artwork moves. */
export interface GroupMovePreview {
  begin(ids: readonly string[]): boolean;
  update(dx: number, dy: number): void;
  end(): void;
}

/** Installs selection and transformation gestures. */
export function enableSelectTool(
  svg: SVGSVGElement,
  document: DesignDocument,
  navigation: CanvasNavigation,
  keyboard: KeyboardControls,
  tools: ToolState,
  selection: SelectionState,
  snapping: GridSnapIndicator,
  signal: AbortSignal,
  groupPreview?: GroupMovePreview,
): () => void {
  const preview = window.document.createElementNS(
    'http://www.w3.org/2000/svg',
    'rect',
  );
  preview.classList.add('rectangle-preview');
  preview.setAttribute('display', 'none');
  svg.append(preview);
  let gesture: Gesture | undefined;
  let previousMode = tools.getActive();
  let lastResizePointer:
    { pointerId: number; clientX: number; clientY: number } | undefined;
  let lastMarqueePointer:
    { pointerId: number; clientX: number; clientY: number } | undefined;
  /** Converts a pointer position from client pixels to document millimetres. */
  function point(event: MouseEvent): WorldPoint {
    const bounds = svg.getBoundingClientRect();
    return screenToWorld(
      { x: event.clientX - bounds.left, y: event.clientY - bounds.top },
      navigation.getViewport(),
    );
  }
  /** Converts displacement from the captured start without forcing browser layout on every move. */
  function gesturePoint(event: MouseEvent, current: Gesture): WorldPoint {
    const scale = navigation.getViewport().scale;
    return {
      x: current.start.x + (event.clientX - current.startClient.x) / scale,
      y: current.start.y + (event.clientY - current.startClient.y) / scale,
    };
  }
  /** Updates the temporary selection marquee from document coordinates. */
  function renderPreview(start: WorldPoint, end: WorldPoint): void {
    const rect = dragBounds(start, end, false);
    for (const key of ['x', 'y', 'width', 'height'] as const)
      preview.setAttribute(key, String(rect[key]));
    preview.removeAttribute('display');
  }
  /** Computes the exact same fully enclosed IDs for preview and commit. */
  function marqueeSelection(
    current: Gesture,
    end: WorldPoint,
    add: boolean,
  ): string[] {
    const area = dragBounds(current.start, end, false);
    current.marqueeBounds ??= document.objects
      .filter((object) => document.canEditLayer(object.layerId))
      .map((object) => ({ id: object.id, bounds: shapeBounds(object) }));
    const enclosed = current.marqueeBounds
      .filter(
        ({ bounds }) =>
          bounds.x >= area.x &&
          bounds.y >= area.y &&
          bounds.x + bounds.width <= area.x + area.width &&
          bounds.y + bounds.height <= area.y + area.height,
      )
      .map(({ id }) => id);
    return add
      ? [...new Set([...(current.previousSelection ?? []), ...enclosed])]
      : enclosed;
  }
  /** Clears capture and rolls back an unfinished transform. */
  function cancel(): void {
    snapping.clear();
    const current = gesture;
    gesture = undefined;
    lastResizePointer = undefined;
    lastMarqueePointer = undefined;
    selection.setPreviewIds(null);
    preview.setAttribute('display', 'none');
    if (current?.id && current.arcBefore)
      document.updateArc(current.id, current.arcBefore, false);
    else if (current?.id && current.before)
      document.updateRectangle(current.id, current.before, false);
    if (current?.fastMove) groupPreview?.end();
    if (current?.group && !current.fastMove) {
      document.updateRectangles(current.group);
      if (current.startGroupRotation !== undefined)
        selection.setGroupRotation(current.startGroupRotation);
    }
    if (current && svg.hasPointerCapture(current.pointerId))
      svg.releasePointerCapture(current.pointerId);
  }
  // The centre is hit in screen pixels even though the arc is stored in millimetres.
  svg.addEventListener(
    'dblclick',
    (event) => {
      const mode = tools.getActive();
      if (event.button !== 0 || keyboard.isSpaceHeld() || mode !== 'select')
        return;
      const id = selection.getSelectedId();
      const object = document.objects.find(
        (item) => item.id === id && document.canEditLayer(item.layerId),
      );
      const arc = object && circularArc(object);
      if (!object || !arc || selection.getArcTransformId() === object.id)
        return;
      const click = point(event);
      if (
        Math.hypot(click.x - arc.cx, click.y - arc.cy) >
        9 / navigation.getViewport().scale
      )
        return;
      event.preventDefault();
      cancel();
      selection.setArcTransformId(object.id);
    },
    { signal },
  );
  svg.addEventListener(
    'pointerdown',
    (event) => {
      const mode = tools.getActive();
      if (
        mode !== 'select' ||
        gesture ||
        event.button !== 0 ||
        !event.isPrimary ||
        keyboard.isSpaceHeld()
      )
        return;
      event.preventDefault();
      svg.focus();
      const start = point(event);
      let current: Gesture = {
        pointerId: event.pointerId,
        start,
        startClient: { x: event.clientX, y: event.clientY },
        kind: 'click',
        previousSelection: selection.getSelectedIds(),
      };
      if (mode === 'select') {
        const ids = selection.getSelectedIds();
        const selectedIds = new Set(ids);
        const selected = document.objects.filter((object) =>
          selectedIds.has(object.id),
        );
        const scale = navigation.getViewport().scale;
        const frame = selected.length ? selectionBounds(selected) : undefined;
        const singleLine = selected.length === 1 && selected[0].type === 'line';
        const arc =
          selected.length === 1 &&
          selection.getArcTransformId() !== selected[0].id
            ? circularArc(selected[0])
            : undefined;
        const arcHandle = arc
          ? arcHandles(arc).findIndex(
              (p) => Math.hypot(p.x - start.x, p.y - start.y) <= 9 / scale,
            )
          : -1;
        const handles =
          frame && !arc && !singleLine ? rectangleHandles(frame, scale) : [];
        let handle = -1;
        handles.forEach((p, index) => {
          if (!frame || !selectionHandleVisible(frame, index, scale)) return;
          const distance = Math.hypot(p.x - start.x, p.y - start.y);
          if (distance <= 7 / scale && handle < 0) {
            handle = index;
          }
        });
        // Choose the nearest line handle when small segments make targets overlap.
        const lineHandle = singleLine
          ? lineSelectionHandles(selected[0], scale).reduce(
              (best, p, index) => {
                const distance = Math.hypot(p.x - start.x, p.y - start.y);
                return distance <= 7 / scale && distance < best.distance
                  ? { index, distance }
                  : best;
              },
              { index: -1, distance: Infinity },
            ).index
          : -1;
        const group = () =>
          selected.map((object) => ({ id: object.id, bounds: { ...object } }));
        if (arc && arcHandle >= 0) {
          const object = selected[0];
          current = {
            ...current,
            kind: 'arc-handle',
            id: object.id,
            arcBefore: {
              ...object,
              arcStart: object.arcStart!,
              arcSweep: object.arcSweep!,
            },
            arc,
            handle: arcHandle,
          };
        } else if (singleLine && lineHandle >= 0) {
          current = {
            ...current,
            kind:
              lineHandle < 2
                ? 'line-end'
                : lineHandle === 2
                  ? 'move'
                  : 'rotate',
            id: selected[0].id,
            before: { ...selected[0] },
            frame,
            handle: lineHandle,
            snapAnchor: frame ? { x: frame.x, y: frame.y } : undefined,
          };
        } else if (selected.length > 1 && frame && handle >= 0) {
          current = {
            ...current,
            kind: handle === 8 ? 'rotate-group' : 'resize-group',
            frame,
            group: group(),
            handle,
            startGroupRotation: selection.getGroupRotation(),
          };
        } else if (selected.length === 1 && handle >= 0) {
          current = {
            ...current,
            kind: handle === 8 ? 'rotate' : 'resize',
            id: selected[0].id,
            before: { ...selected[0] },
            frame,
            handle,
          };
        } else {
          const candidates = objectsInPaintOrder(document).filter((object) =>
            document.canEditLayer(object.layerId),
          );
          const hit = [...candidates]
            .reverse()
            .find((object) =>
              object.type === 'fill-region'
                ? containsFillPoint(object, start)
                : Boolean(findShapeAtPoint([object], start, 4 / scale)),
            );
          if (hit && event.shiftKey) {
            current = { ...current, kind: 'toggle', id: hit.id };
          } else if (selected.length > 1 && hit && selectedIds.has(hit.id)) {
            current = {
              ...current,
              kind: 'move-group',
              group: group(),
              frame,
              snapAnchor: frame && { x: frame.x, y: frame.y },
            };
          } else if (hit) {
            selection.setSelectedId(hit.id);
            current = {
              ...current,
              kind: 'move',
              id: hit.id,
              before: { ...hit },
              snapAnchor: shapeBounds(hit),
            };
          }
        }
      }
      gesture = current;
      svg.setPointerCapture(event.pointerId);
    },
    { signal },
  );
  /** Snaps translated bounds while preserving the original pointer offset. */
  function movement(current: Gesture, pointer: WorldPoint): WorldPoint {
    const dx = pointer.x - current.start.x,
      dy = pointer.y - current.start.y;
    if (!current.snapAnchor || !snapping.enabled()) return { x: dx, y: dy };
    const raw = { x: current.snapAnchor.x + dx, y: current.snapAnchor.y + dy };
    const target = snapping.snap(raw, undefined, {
      excluded: new Set(
        current.group?.map((item) => item.id) ??
          (current.id ? [current.id] : []),
      ),
    });
    if (target === raw) return { x: dx, y: dy };
    return {
      x: target.x - current.snapAnchor.x,
      y: target.y - current.snapAnchor.y,
    };
  }
  /** Snaps the actual handle, preserving the original grab offset. */
  function handlePointer(
    current: Gesture,
    pointer: WorldPoint,
    origin: WorldPoint,
    accepts?: (candidatePointer: WorldPoint, candidate: WorldPoint) => boolean,
  ): WorldPoint {
    if (!snapping.enabled()) return pointer;
    const target = {
      x: origin.x + pointer.x - current.start.x,
      y: origin.y + pointer.y - current.start.y,
    };
    const snapped = snapping.snap(
      target,
      (candidate) => {
        const candidatePointer = {
          x: current.start.x + candidate.x - origin.x,
          y: current.start.y + candidate.y - origin.y,
        };
        return !accepts || accepts(candidatePointer, candidate);
      },
      {
        excluded: new Set(
          current.group?.map((item) => item.id) ??
            (current.id ? [current.id] : []),
        ),
      },
    );
    if (snapped === target) return pointer;
    return {
      x: current.start.x + snapped.x - origin.x,
      y: current.start.y + snapped.y - origin.y,
    };
  }
  /** Checks that a constraint leaves the proposed point on the actual handle. */
  function sameScreenPoint(a: WorldPoint, b: WorldPoint): boolean {
    return (
      Math.hypot(a.x - b.x, a.y - b.y) * navigation.getViewport().scale < 1e-6
    );
  }
  /** Updates live preview from the original geometry to avoid accumulating error. */
  function update(event: PointerEvent): void {
    const current = gesture;
    if (!current || current.pointerId !== event.pointerId) return;
    let p = gesturePoint(event, current);
    if (
      [
        'resize',
        'resize-group',
        'rotate',
        'rotate-group',
        'arc-handle',
      ].includes(current.kind)
    )
      lastResizePointer = {
        pointerId: event.pointerId,
        clientX: event.clientX,
        clientY: event.clientY,
      };
    if (
      (current.kind === 'move' || current.kind === 'move-group') &&
      !current.moved
    ) {
      // A three-CSS-pixel threshold prevents a slightly imprecise click from moving artwork.
      if (
        Math.hypot(
          event.clientX - current.startClient.x,
          event.clientY - current.startClient.y,
        ) < 3
      )
        return;
      current.moved = true;
    }
    if (
      current.kind === 'arc-handle' &&
      current.handle === 0 &&
      !current.moved
    ) {
      // Small pointer movement during a centre-handle double-click must not move the arc.
      if (
        Math.hypot(
          event.clientX - current.startClient.x,
          event.clientY - current.startClient.y,
        ) < 3
      )
        return;
      current.moved = true;
    }
    if (current.kind === 'click') {
      lastMarqueePointer = {
        pointerId: event.pointerId,
        clientX: event.clientX,
        clientY: event.clientY,
      };
      if (
        Math.hypot(
          event.clientX - current.startClient.x,
          event.clientY - current.startClient.y,
        ) >= 3
      ) {
        renderPreview(current.start, p);
        selection.setPreviewIds(marqueeSelection(current, p, event.shiftKey));
      } else {
        preview.setAttribute('display', 'none');
        selection.setPreviewIds(null);
      }
    } else if (current.kind === 'move-group' && current.group?.length) {
      const { x: dx, y: dy } = movement(current, p);
      current.moveDelta = { x: dx, y: dy };
      current.fastMove ??=
        groupPreview?.begin(current.group.map(({ id }) => id)) ?? false;
      if (current.fastMove) groupPreview?.update(dx, dy);
      else
        document.updateRectangles(
          current.group.map(({ id, bounds }) => ({
            id,
            bounds: { ...bounds, x: bounds.x + dx, y: bounds.y + dy },
          })),
        );
    } else if (
      (current.kind === 'resize-group' || current.kind === 'rotate-group') &&
      current.group &&
      current.frame
    ) {
      const originals = current.group.map((item) => item.bounds);
      let transformed: RectangleBounds[];
      if (current.kind === 'resize-group') {
        const frame = current.frame;
        const handle = current.handle!;
        p = handlePointer(
          current,
          p,
          rectangleHandles(frame, 1)[handle],
          (candidatePointer, candidate) => {
            const nextFrame = scaleGroup(
              [frame],
              frame,
              handle,
              current.start,
              candidatePointer,
              event.shiftKey,
            )[0];
            return sameScreenPoint(
              rectangleHandles(nextFrame, 1)[handle],
              candidate,
            );
          },
        );
        transformed = scaleGroup(
          originals,
          current.frame,
          current.handle!,
          current.start,
          p,
          event.shiftKey,
        );
      } else {
        snapping.clear();
        const centre = rectangleCentre(current.frame);
        const angle = (q: WorldPoint) =>
          (Math.atan2(q.y - centre.y, q.x - centre.x) * 180) / Math.PI;
        let delta = angle(p) - angle(current.start);
        if (event.shiftKey)
          delta =
            Math.round(((current.startGroupRotation ?? 0) + delta) / 15) * 15 -
            (current.startGroupRotation ?? 0);
        transformed = rotateGroup(originals, centre, delta);
        selection.setGroupRotation((current.startGroupRotation ?? 0) + delta);
      }
      document.updateRectangles(
        current.group.map(({ id }, index) => ({
          id,
          bounds: transformed[index],
        })),
      );
    } else if (
      current.kind === 'arc-handle' &&
      current.id &&
      current.arcBefore &&
      current.arc
    ) {
      if (p.x === current.start.x && p.y === current.start.y) {
        document.updateArc(current.id, current.arcBefore, false);
        return;
      }
      const handle = current.handle as ArcHandle;
      p = handlePointer(
        current,
        p,
        arcHandles(current.arc)[handle],
        (candidatePointer, candidate) =>
          sameScreenPoint(
            arcHandles(
              dragArcHandle(
                current.arc!,
                handle,
                current.start,
                candidatePointer,
                event.shiftKey,
              ),
            )[handle],
            candidate,
          ),
      );
      const next = dragArcHandle(
        current.arc,
        current.handle as ArcHandle,
        current.start,
        p,
        event.shiftKey,
      );
      document.updateArc(
        current.id,
        arcEditGeometry(current.arcBefore, next),
        false,
      );
    } else if (current.before && current.id) {
      const before = current.before;
      let next: RectangleBounds;
      if (current.kind === 'move') {
        const delta = movement(current, p);
        let x = before.x + delta.x,
          y = before.y + delta.y;
        next = { ...before, x, y };
      } else if (current.kind === 'line-end') {
        if (p.x === current.start.x && p.y === current.start.y) {
          document.updateRectangle(current.id, before, false);
          return;
        }
        const [start, end] = lineSelectionHandles(
          before,
          navigation.getViewport().scale,
        );
        const moved = current.handle === 0 ? start : end;
        p = handlePointer(current, p, moved);
        const target = {
          x: moved.x + p.x - current.start.x,
          y: moved.y + p.y - current.start.y,
        };
        const fixed = current.handle === 0 ? end : start;
        // Keep the last valid preview if the endpoints coincide.
        if (Math.hypot(target.x - fixed.x, target.y - fixed.y) < 0.000001)
          return;
        next = {
          ...before,
          ...lineFromPoints(
            current.handle === 0 ? target : fixed,
            current.handle === 0 ? fixed : target,
            false,
          ),
        };
      } else if (current.kind === 'resize' && current.frame) {
        const frame = current.frame;
        const handle = current.handle!;
        p = handlePointer(
          current,
          p,
          rectangleHandles(frame, 1)[handle],
          (candidatePointer, candidate) => {
            const nextFrame = scaleGroup(
              [frame],
              frame,
              handle,
              current.start,
              candidatePointer,
              event.shiftKey,
            )[0];
            return sameScreenPoint(
              rectangleHandles(nextFrame, 1)[handle],
              candidate,
            );
          },
        );
        next = scaleGroup(
          [before],
          current.frame,
          current.handle!,
          current.start,
          p,
          event.shiftKey,
        )[0];
      } else {
        snapping.clear();
        const centre = rectangleCentre(current.frame!);
        const angle = (q: WorldPoint) =>
          (Math.atan2(q.y - centre.y, q.x - centre.x) * 180) / Math.PI;
        let delta = angle(p) - angle(current.start);
        if (event.shiftKey)
          delta =
            Math.round((before.rotation + delta) / 15) * 15 - before.rotation;
        next = rotateGroup([before], centre, delta)[0];
      }
      document.updateRectangle(current.id, next, false);
    }
  }
  svg.addEventListener('pointermove', update, { signal });
  /** Refreshes a resize when Shift changes without pointer movement. */
  function updateShift(held: boolean): void {
    if (lastMarqueePointer && gesture?.kind === 'click')
      update({ ...lastMarqueePointer, shiftKey: held } as PointerEvent);
    if (
      lastResizePointer &&
      (gesture?.kind === 'resize' ||
        gesture?.kind === 'resize-group' ||
        gesture?.kind === 'rotate' ||
        gesture?.kind === 'rotate-group' ||
        gesture?.kind === 'arc-handle')
    )
      update({
        ...lastResizePointer,
        shiftKey: held,
      } as PointerEvent);
  }
  svg.addEventListener(
    'pointerup',
    (event) => {
      const current = gesture;
      if (!current || current.pointerId !== event.pointerId) return;
      update(event);
      snapping.clear();
      gesture = undefined;
      lastResizePointer = undefined;
      lastMarqueePointer = undefined;
      preview.setAttribute('display', 'none');
      selection.setPreviewIds(null);
      if (svg.hasPointerCapture(event.pointerId))
        svg.releasePointerCapture(event.pointerId);
      if (current.group) {
        if (current.fastMove) {
          const { x: dx, y: dy } = current.moveDelta ?? { x: 0, y: 0 };
          groupPreview?.end();
          document.updateRectangles(
            current.group.map(({ id, bounds }) => ({
              id,
              bounds: { ...bounds, x: bounds.x + dx, y: bounds.y + dy },
            })),
          );
        }
        document.commitRectangles(current.group);
      } else if (current.id && current.arcBefore)
        document.commitArc(current.id, current.arcBefore);
      else if (current.id && current.before)
        document.commitRectangle(current.id, current.before);
      else if (current.kind === 'toggle' && current.id) {
        const ids = selection.getSelectedIds();
        selection.setSelectedIds(
          ids.includes(current.id)
            ? ids.filter((id) => id !== current.id)
            : [...ids, current.id],
        );
      } else if (current.kind === 'click') {
        const distance = Math.hypot(
          event.clientX - current.startClient.x,
          event.clientY - current.startClient.y,
        );
        if (distance < 3) selection.setSelectedId(null);
        else {
          selection.setSelectedIds(
            marqueeSelection(
              current,
              gesturePoint(event, current),
              event.shiftKey,
            ),
          );
        }
      }
    },
    { signal },
  );
  /** Cancels the active gesture if this pointer is interrupted. */
  function cancelPointer(event: PointerEvent): void {
    if (gesture?.pointerId === event.pointerId) cancel();
  }
  svg.addEventListener('pointercancel', cancelPointer, { signal });
  svg.addEventListener('lostpointercapture', cancelPointer, { signal });
  /** Deletes the selected object after rolling back any unfinished gesture. */
  function deleteSelection(event: KeyboardEvent): boolean {
    if (
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.shiftKey ||
      tools.getActive() !== 'select'
    )
      return false;
    const ids = selection.getSelectedIds();
    if (!ids.some((id) => document.objects.some((object) => object.id === id)))
      return false;
    cancel();
    document.removeObjects(ids);
    selection.setSelectedIds([]);
    return true;
  }
  const unsubscribers = [
    keyboard.registerCommand('Delete', deleteSelection),
    keyboard.registerCommand('Backspace', deleteSelection),
    keyboard.onShiftChange(updateShift),
    keyboard.onSpaceChange((held) => {
      if (held) cancel();
    }),
    keyboard.onFocusLost(cancel),
    tools.subscribe((mode) => {
      cancel();
      // A freshly drawn object must be explicitly selected after switching tools.
      if (mode === 'select' && previousMode !== 'select')
        selection.setSelectedId(null);
      if (mode !== 'select') selection.setArcTransformId(null);
      previousMode = mode;
    }),
    keyboard.registerCommand('Escape', () => {
      if (gesture) {
        cancel();
        return true;
      }
      if (tools.getActive() === 'select' && selection.getArcTransformId()) {
        selection.setArcTransformId(null);
        return true;
      }
      if (tools.getActive() === 'select' && selection.getSelectedIds().length) {
        selection.setSelectedId(null);
        return true;
      }
      return false;
    }),
  ];
  signal.addEventListener(
    'abort',
    () => {
      cancel();
      unsubscribers.forEach((unsubscribe) => unsubscribe());
    },
    { once: true },
  );
  return cancel;
}

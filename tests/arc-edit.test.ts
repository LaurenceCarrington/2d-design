// Checks circular arc controls, precision, cancellation, and atomic history.
import { describe, expect, it } from 'vitest';
import { createDocument } from '../src/document/document';
import { parseProject, serializeProject } from '../src/io/project-json';
import {
  arcEditGeometry,
  arcHandles,
  circularArc,
  dragArcHandle,
  snapArcAngle,
} from '../src/geometry/arc-edit';

/** Creates one selected circular arc with full-precision document coordinates. */
function setup() {
  const document = createDocument();
  const id = document.addArc(
    { x: 10.125, y: 20.25, width: 100, height: 100, rotation: 30 },
    20,
    120,
  );
  const shape = document.objects[0],
    arc = circularArc(shape)!;
  return { document, id, shape, arc };
}

describe('Vectora circular arc editing', () => {
  it('moves the centre without changing radius or angles and preserves grab offset', () => {
    const { arc } = setup();
    const handle = arcHandles(arc)[0],
      grab = { x: handle.x + 2, y: handle.y - 1 };
    const next = dragArcHandle(
      arc,
      0,
      grab,
      { x: grab.x + 13.2, y: grab.y - 4.4 },
      false,
    );
    expect(next.cx).toBeCloseTo(arc.cx + 13.2, 12);
    expect(next.cy).toBeCloseTo(arc.cy - 4.4, 12);
    expect(next.radius).toBe(arc.radius);
    expect(next.start).toBe(arc.start);
    expect(next.sweep).toBe(arc.sweep);
  });
  it('edits start, sweep, and radius from the original arc', () => {
    const { arc } = setup();
    const [centre, start, end, radius] = arcHandles(arc);
    const rotated = dragArcHandle(
      arc,
      1,
      start,
      { x: centre.x, y: centre.y - arc.radius },
      true,
    );
    expect(rotated.start).toBe(-90);
    expect(rotated.sweep).toBe(arc.sweep);
    const swept = dragArcHandle(
      arc,
      2,
      end,
      { x: centre.x, y: centre.y - arc.radius },
      true,
    );
    expect(swept.sweep).toBe(225);
    const resized = dragArcHandle(
      arc,
      3,
      radius,
      {
        x: centre.x + (radius.x - centre.x) * 1.5,
        y: centre.y + (radius.y - centre.y) * 1.5,
      },
      false,
    );
    expect(resized.radius).toBeCloseTo(75, 10);
    expect(snapArcAngle(88, false)).toBe(90);
    expect(snapArcAngle(80, false)).toBe(80);
  });
  it('commits one edit, supports undo/redo, and restores a cancelled preview', () => {
    const { document, id, shape, arc } = setup();
    const original = {
      ...shape,
      arcStart: shape.arcStart!,
      arcSweep: shape.arcSweep!,
    };
    const next = arcEditGeometry(shape, {
      ...arc,
      radius: 62.125,
      start: 90,
      sweep: -90,
    });
    document.updateArc(id, next, false);
    document.commitArc(id, original);
    expect(document.objects[0]).toMatchObject(next);
    document.undo();
    expect(document.objects[0]).toMatchObject(original);
    document.redo();
    expect(document.objects[0]).toMatchObject(next);
    const reopened = parseProject(serializeProject(document, 'Arc'));
    const { shear: _shear, ...stored } = next;
    expect(reopened.objects[0]).toMatchObject(stored);
    expect(reopened.objects[0].shear).toBeUndefined();
    document.updateArc(id, original, false);
    document.updateArc(id, next, false);
    expect(document.objects[0]).toMatchObject(next);
  });
  it('keeps transformed elliptical arcs out of circular-only controls', () => {
    const { shape } = setup();
    expect(circularArc({ ...shape, width: 120 })).toBeUndefined();
    expect(circularArc({ ...shape, shear: 0.1 })).toBeUndefined();
  });
});

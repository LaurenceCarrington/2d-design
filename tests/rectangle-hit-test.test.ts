// Checks outline-only selection in document and screen coordinates.
import { describe, expect, it } from 'vitest';
import {
  findRectangleAtPoint,
  hitsRectangleOutline,
} from '../src/geometry/rectangle-hit-test';
import type { RectangleObject } from '../src/document/document';
import {
  screenToWorld,
  worldToScreen,
  type Viewport,
} from '../src/rendering/viewport';

const rectangle: RectangleObject = {
  id: 'one',
  type: 'rectangle',
  layerId: 'layer-1',
  name: 'Rectangle 1',
  x: 10,
  y: 20,
  width: 40,
  height: 30,
  rotation: 0,
};

describe('rectangle outline selection', () => {
  it('uses equal tolerance inside and outside, without selecting the interior', () => {
    for (const y of [16, 24, 46, 54])
      expect(hitsRectangleOutline(rectangle, { x: 30, y }, 4)).toBe(true);
    for (const y of [15.99, 24.01, 45.99, 54.01, 35])
      expect(hitsRectangleOutline(rectangle, { x: 30, y }, 4)).toBe(false);
    expect(hitsRectangleOutline(rectangle, { x: 6, y: 30 }, 4)).toBe(true);
    expect(hitsRectangleOutline(rectangle, { x: 14.01, y: 30 }, 4)).toBe(false);
  });

  it('measures distance to finite edges at corners', () => {
    expect(hitsRectangleOutline(rectangle, { x: 7, y: 17 }, 4)).toBe(false);
    expect(hitsRectangleOutline(rectangle, { x: 8, y: 18 }, 4)).toBe(true);
  });

  it('chooses the last painted rectangle when outlines overlap', () => {
    const top = { ...rectangle, id: 'two' };
    expect(
      findRectangleAtPoint([rectangle, top], { x: 30, y: 20 }, 4)?.id,
    ).toBe('two');
  });

  it.each<Viewport>([
    { originX: 0, originY: 0, scale: 0.5 },
    { originX: -70, originY: 19, scale: 5 },
  ])(
    'preserves a four-pixel tolerance at viewport scale $scale',
    (viewport) => {
      const edge = worldToScreen({ x: 30, y: 20 }, viewport);
      for (const offset of [-4, 4]) {
        const point = screenToWorld(
          { x: edge.x, y: edge.y + offset },
          viewport,
        );
        expect(hitsRectangleOutline(rectangle, point, 4 / viewport.scale)).toBe(
          true,
        );
      }
      for (const offset of [-4.1, 4.1]) {
        const point = screenToWorld(
          { x: edge.x, y: edge.y + offset },
          viewport,
        );
        expect(hitsRectangleOutline(rectangle, point, 4 / viewport.scale)).toBe(
          false,
        );
      }
    },
  );
});

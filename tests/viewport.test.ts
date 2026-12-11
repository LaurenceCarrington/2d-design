// Checks millimetre/screen conversions and pointer-centred viewport zoom.
import { describe, expect, it } from 'vitest';
import {
  BASE_VIEWPORT_SCALE,
  MAX_VIEWPORT_SCALE,
  MIN_VIEWPORT_SCALE,
  panViewport,
  screenToWorld,
  worldToScreen,
  zoomViewportAt,
} from '../src/rendering/viewport';

const viewport = { originX: -120, originY: 35, scale: 2.5 };

describe('viewport coordinates', () => {
  it('displays a millimetre as ten CSS pixels at 100% zoom', () => {
    const initial = { originX: 0, originY: 0, scale: BASE_VIEWPORT_SCALE };
    expect(worldToScreen({ x: 50, y: 1 }, initial)).toEqual({ x: 500, y: 10 });
    expect(screenToWorld({ x: 500, y: 10 }, initial)).toEqual({ x: 50, y: 1 });
  });
  it('round-trips document coordinates through canvas pixels', () => {
    const world = { x: -47.25, y: 81.5 };
    const screen = worldToScreen(world, viewport);
    const result = screenToWorld(screen, viewport);
    expect(result.x).toBeCloseTo(world.x, 10);
    expect(result.y).toBeCloseTo(world.y, 10);
  });

  it('moves displayed content by the requested pixel delta', () => {
    const world = { x: 0, y: 0 };
    const before = worldToScreen(world, viewport);
    const after = worldToScreen(
      world,
      panViewport(viewport, { x: 25, y: -15 }),
    );
    expect(after.x - before.x).toBeCloseTo(25, 10);
    expect(after.y - before.y).toBeCloseTo(-15, 10);
    expect(viewport).toEqual({ originX: -120, originY: 35, scale: 2.5 });
  });
});

describe('pointer-centred zoom', () => {
  it.each([0.75, 6, 0.0001, 1000])(
    'keeps the same world point under the pointer at requested scale %s',
    (requestedScale) => {
      const anchor = { x: 317.5, y: 204.25 };
      const world = screenToWorld(anchor, viewport);
      const zoomed = zoomViewportAt(viewport, anchor, requestedScale);
      const result = worldToScreen(world, zoomed);
      expect(result.x).toBeCloseTo(anchor.x, 9);
      expect(result.y).toBeCloseTo(anchor.y, 9);
      expect(zoomed.scale).toBeGreaterThanOrEqual(MIN_VIEWPORT_SCALE);
      expect(zoomed.scale).toBeLessThanOrEqual(MAX_VIEWPORT_SCALE);
    },
  );
});

// Checks that separate and resized pieces retain millimetre-based texture placement.
import { describe, expect, it } from 'vitest';
import { ExtrudeGeometry, Shape } from 'three';
import { anchorSurfaceUvs } from '../src/rendering/preview-3d/surface-uv';

describe('3D preview surface texture coordinates', () => {
  it('uses document coordinates regardless of the preview bounds', () => {
    for (const bounds of [
      { x: 10, y: 20, width: 40, height: 30 },
      { x: -50, y: -20, width: 160, height: 110 },
    ]) {
      const shape = new Shape();
      const x = 25 - bounds.x - bounds.width / 2;
      const y = bounds.height / 2 - (32 - bounds.y);
      shape.moveTo(x, y);
      shape.lineTo(x + 12, y);
      shape.lineTo(x + 12, y - 9);
      shape.lineTo(x, y - 9);
      shape.closePath();
      const geometry = new ExtrudeGeometry(shape, {
        depth: 3,
        bevelEnabled: false,
      });
      const positions = Array.from(geometry.getAttribute('position').array);
      anchorSurfaceUvs(geometry, bounds);
      const uv = geometry.getAttribute('uv');
      const normal = geometry.getAttribute('normal');
      const position = geometry.getAttribute('position');
      for (let i = 0; i < uv.count; i++) {
        if (Math.abs(normal.getZ(i)) < 0.5) continue;
        expect(uv.getX(i)).toBeCloseTo(
          position.getX(i) + bounds.x + bounds.width / 2,
        );
        expect(uv.getY(i)).toBeCloseTo(
          bounds.y + bounds.height / 2 - position.getY(i),
        );
      }
      expect(Array.from(position.array)).toEqual(positions);
      geometry.dispose();
    }
  });
});

// Checks that laser detail uses the existing slice faces without changing geometry.
import { describe, expect, it } from 'vitest';
import { ExtrudeGeometry, Shape } from 'three';
import {
  assignPreviewSurfaceGroups,
  PREVIEW_SURFACE,
} from '../src/rendering/preview-3d/surface-groups';

describe('3D preview surface groups', () => {
  it.each([
    [0, PREVIEW_SURFACE.engrave],
    [1, PREVIEW_SURFACE.score],
    [2, PREVIEW_SURFACE.surface],
  ])('assigns slice %i detail to exposed faces', (slice, topMaterial) => {
    const outline = new Shape();
    outline.moveTo(0, 0);
    outline.lineTo(10, 0);
    outline.lineTo(10, 10);
    outline.lineTo(0, 10);
    outline.closePath();
    const geometry = new ExtrudeGeometry(outline, {
      depth: 0.2,
      bevelEnabled: false,
    });
    const positions = Array.from(geometry.getAttribute('position').array);
    assignPreviewSurfaceGroups(geometry, slice);
    expect(Array.from(geometry.getAttribute('position').array)).toEqual(
      positions,
    );
    const normals = geometry.getAttribute('normal');
    let top = 0,
      wall = 0,
      bottom = 0;
    for (const group of geometry.groups) {
      for (let i = group.start; i < group.start + group.count; i += 3) {
        const z = normals.getZ(i);
        if (z > 0.5) {
          expect(group.materialIndex).toBe(topMaterial);
          top++;
        } else if (z < -0.5) {
          expect(group.materialIndex).toBe(PREVIEW_SURFACE.surface);
          bottom++;
        } else {
          expect(group.materialIndex).toBe(PREVIEW_SURFACE.cut);
          wall++;
        }
      }
    }
    expect(top).toBeGreaterThan(0);
    expect(wall).toBeGreaterThan(0);
    expect(bottom > 0).toBe(slice === 0);
    geometry.dispose();
  });
});

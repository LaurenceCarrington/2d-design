// Verifies physical depth intervals used by the temporary 3D preview.
import { describe, expect, it } from 'vitest';
import { previewDepthSlices } from '../src/geometry/preview-depths';

describe('preview depth slices', () => {
  it('keeps engraving and score at their requested depths for different sheet thicknesses', () => {
    for (const thickness of [0.3, 3, 20]) {
      const slices = previewDepthSlices(thickness, 0.2, 0.1);
      expect(slices[0].bottom + slices[0].depth).toBeCloseTo(thickness - 0.2);
      expect(slices[1].bottom + slices[1].depth).toBeCloseTo(thickness - 0.1);
      expect(slices[2].bottom + slices[2].depth).toBeCloseTo(thickness);
      expect(slices.every((slice) => slice.depth > 0)).toBe(true);
    }
    const deeper = previewDepthSlices(8, 5, 0.1);
    expect(deeper[0].depth).toBeCloseTo(3);
    expect(deeper[1].depth).toBeCloseTo(4.9);
  });

  it('rejects invalid or inverted depths', () => {
    for (const values of [
      [3, 0.1, 0.1],
      [3, 3, 0.1],
      [3, -1, 0.1],
      [NaN, 0.2, 0.1],
    ])
      expect(() => previewDepthSlices(values[0], values[1], values[2])).toThrow(
        RangeError,
      );
  });
});

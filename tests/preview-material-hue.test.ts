// Checks hue conversions used by the 3D material colour slider.
import { describe, expect, it } from 'vitest';
import {
  previewHueTint,
  previewTintHue,
} from '../src/rendering/preview-3d/materials';

describe('preview material hue', () => {
  it('maps primary hues to the expected tint and back', () => {
    for (const [hue, tint] of [
      [0, '#ff0000'],
      [120, '#00ff00'],
      [240, '#0000ff'],
    ] as const) {
      expect(previewHueTint(hue)).toBe(tint);
      expect(previewTintHue(tint)).toBe(hue);
    }
  });

  it('handles neutral colours and wraps the hue at a full turn', () => {
    expect(previewTintHue('#ffffff')).toBe(0);
    expect(previewTintHue('#000000')).toBe(0);
    expect(previewHueTint(360)).toBe('#ff0000');
  });
});

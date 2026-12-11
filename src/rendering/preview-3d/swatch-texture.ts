// Creates lightweight, deterministic material sphere textures without loading sheet assets.
import * as THREE from 'three';
import type { PreviewMaterial } from './materials';

/** Builds an illustrative swatch texture; the selected sheet uses its photographic map. */
export function createSwatchTexture(
  preset: PreviewMaterial,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Material swatches are unavailable.');
  const wood = preset.finish === 'grain' || preset.texture === 'mdf';
  context.fillStyle = wood ? preset.color : '#eeeeee';
  context.fillRect(0, 0, 128, 128);
  // Stable noise and lines distinguish veneer, fibreboard and brushed finishes.
  let seed =
    [...preset.name].reduce(
      (value, char) => value * 31 + char.charCodeAt(0),
      17,
    ) >>> 0;
  /** Produces the same grain for the same material on every render. */
  function random(): number {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  if (wood || preset.finish === 'brushed') {
    for (let y = 0; y < 128; y++) {
      const alpha = random() * (wood ? 0.14 : 0.07);
      context.fillStyle = `rgba(35, 23, 15, ${alpha})`;
      context.fillRect(0, y, 128, 1);
      if (wood && preset.texture !== 'mdf' && random() > 0.72) {
        context.fillStyle = `rgba(255, 244, 218, ${random() * 0.1})`;
        context.fillRect(0, y + 1, 128, 1);
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

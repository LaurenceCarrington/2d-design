// Assigns visual materials to the existing extruded preview geometry.
import type { BufferGeometry } from 'three';

/** Material slots for intact surfaces, cut walls, engraving floors and score floors. */
export const PREVIEW_SURFACE = {
  surface: 0,
  cut: 1,
  engrave: 2,
  score: 3,
} as const;

/** Classifies faces by slice without changing their positions or dimensions. */
export function assignPreviewSurfaceGroups(
  geometry: BufferGeometry,
  sliceIndex: number,
): void {
  const normals = geometry.getAttribute('normal');
  if (!normals || geometry.index || normals.count % 3 !== 0)
    throw new Error('The preview mesh cannot be classified reliably.');
  geometry.clearGroups();
  let start = 0;
  let materialIndex = -1;
  /** Emits a contiguous run, excluding hidden underside faces of upper slices. */
  function flush(end: number): void {
    if (materialIndex >= 0 && end > start)
      geometry.addGroup(start, end - start, materialIndex);
  }
  for (let i = 0; i < normals.count; i += 3) {
    const z = normals.getZ(i);
    const index =
      z < -0.5
        ? sliceIndex === 0
          ? PREVIEW_SURFACE.surface
          : -1
        : z > 0.5
          ? [
              PREVIEW_SURFACE.engrave,
              PREVIEW_SURFACE.score,
              PREVIEW_SURFACE.surface,
            ][sliceIndex]
          : PREVIEW_SURFACE.cut;
    if (index === undefined) throw new Error('Unsupported preview slice.');
    if (index !== materialIndex) {
      flush(i);
      start = i;
      materialIndex = index;
    }
  }
  flush(normals.count);
}

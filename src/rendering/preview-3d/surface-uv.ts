// Anchors preview surface texture coordinates to the document's millimetre plane.
import type { BufferGeometry } from 'three';

/** Restores document coordinates to top and bottom UVs after centring preview geometry. */
export function anchorSurfaceUvs(
  geometry: BufferGeometry,
  bounds: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  },
): void {
  const positions = geometry.getAttribute('position');
  const normals = geometry.getAttribute('normal');
  const uv = geometry.getAttribute('uv');
  if (!positions || !normals || !uv || positions.count !== uv.count)
    throw new Error(
      'The preview texture coordinates cannot be mapped reliably.',
    );
  for (let i = 0; i < positions.count; i++) {
    if (Math.abs(normals.getZ(i)) < 0.5) continue;
    // XY is centred and inverted for Three.js; UV units remain document mm.
    uv.setXY(
      i,
      positions.getX(i) + bounds.width / 2 + bounds.x,
      bounds.y + bounds.height / 2 - positions.getY(i),
    );
  }
  uv.needsUpdate = true;
}

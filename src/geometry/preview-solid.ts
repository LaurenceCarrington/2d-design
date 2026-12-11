// Defines a replaceable, DOM-independent interface for 3D preview geometry.
import type { WorldPoint } from '../rendering/viewport';
import type { PreviewContour } from './preview-contours';

/** A solid polygon with its immediate holes, in sheet-local millimetres. */
export interface PreviewRegion {
  readonly outline: readonly WorldPoint[];
  readonly holes: readonly (readonly WorldPoint[])[];
}

/** A constant cross-section of the sheet, measured from its bottom in millimetres. */
export interface PreviewSlice {
  readonly bottom: number;
  readonly depth: number;
  readonly regions: readonly PreviewRegion[];
}

/** Derived sheet bounds and depth cross-sections, never stored in the document. */
export interface PreviewSolid {
  readonly bounds: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  };
  readonly slices: readonly PreviewSlice[];
}

/** A replaceable geometry backend for creating temporary preview cross-sections. */
export interface PreviewGeometryBackend {
  build(contours: readonly PreviewContour[]): PreviewSolid;
}

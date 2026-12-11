// Collects physical preview assumptions in millimetres, independent of artwork.

/** Default preview dimensions and accuracy limits; these do not alter exported geometry. */
export const PREVIEW_3D = {
  sheetThickness: 3,
  engraveDepth: 0.2,
  scoreDepth: 0.1,
  grooveWidth: 0.2,
  sheetMargin: 10,
  curveTolerance: 0.02,
  coordinatePrecision: 0.001,
  maxCurveSegments: 4096,
  maxVertices: 50000,
  // Keeping centred coordinates below 8192 mm limits float32 rounding in the mesh.
  maxSheetExtent: 16_384,
  maxCoordinateMagnitude: 1_000_000_000_000,
} as const;

/** Slider limits in millimetres leave at least 0.1 mm between the recesses. */
export const PREVIEW_DEPTH_LIMITS = {
  thicknessMin: 0.3,
  thicknessMax: 20,
  engravingMin: 0.2,
  step: 0.1,
} as const;

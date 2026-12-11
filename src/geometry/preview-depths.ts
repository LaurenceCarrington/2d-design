// Computes temporary 3D preview slice heights in document millimetres.

/** One vertical interval, measured from the bottom of the material. */
export interface PreviewDepthSlice {
  readonly bottom: number;
  readonly depth: number;
}

/** Keeps score and engraving recesses ordered within a positive sheet thickness. */
export function previewDepthSlices(
  sheetThickness: number,
  engraveDepth: number,
  scoreDepth: number,
): readonly PreviewDepthSlice[] {
  if (
    ![sheetThickness, engraveDepth, scoreDepth].every(Number.isFinite) ||
    scoreDepth <= 0 ||
    engraveDepth <= scoreDepth ||
    engraveDepth >= sheetThickness
  )
    throw new RangeError(
      'Preview depths must satisfy 0 < score < engraving < thickness.',
    );
  return [
    { bottom: 0, depth: sheetThickness - engraveDepth },
    { bottom: sheetThickness - engraveDepth, depth: engraveDepth - scoreDepth },
    { bottom: sheetThickness - scoreDepth, depth: scoreDepth },
  ];
}

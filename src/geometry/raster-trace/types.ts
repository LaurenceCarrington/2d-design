// Implements Vectora image tracing in source-pixel coordinates.
/** A source-image point in pixels. */
export interface Point2D {
  readonly x: number;
  readonly y: number;
}
/** Axis-aligned source-image bounds in pixels. */
export interface BoundingBox {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

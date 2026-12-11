// Defines exact rectangle geometry in document millimetres.

/** Local affine frame in millimetres; a line has zero height and positive width. */
export interface RectangleBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly rotation: number;
  /** Reflection across the local vertical axis, applied before shear and rotation. */
  readonly mirrored?: boolean;
  /** Local horizontal shear ratio; omitted for an ordinary rectangle. */
  readonly shear?: number;
}

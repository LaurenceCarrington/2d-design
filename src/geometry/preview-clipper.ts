// Implements the preview geometry interface with Clipper2 WebAssembly.
import type {
  MainModule,
  Path64,
  Paths64,
  PolyPath64,
} from 'clipper2-wasm/dist/clipper2z';
import type { WorldPoint } from '../rendering/viewport';
import { PREVIEW_3D } from '../rendering/preview-3d/config';
import { previewDepthSlices } from './preview-depths';
import { connectPreviewContours } from './preview-connect';
import type { PreviewContour } from './preview-contours';
import type {
  PreviewGeometryBackend,
  PreviewRegion,
  PreviewSolid,
} from './preview-solid';

/** Adapts Clipper2 to the replaceable preview geometry interface. */
export function createClipperPreviewGeometry(
  clipper: MainModule,
): PreviewGeometryBackend {
  return {
    /** Builds temporary cross-sections from the given document contours. */
    build: (contours) => buildPreviewSolid(clipper, contours),
  };
}

/** Uses Clipper2 integer millimetre coordinates to derive a preview with nested holes. */
function buildPreviewSolid(
  clipper: MainModule,
  contours: readonly PreviewContour[],
): PreviewSolid {
  if (!contours.length)
    throw new Error('There is no visible geometry to preview.');
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (const contour of contours)
    for (const p of contour.points) {
      if (
        Math.abs(p.x) > PREVIEW_3D.maxCoordinateMagnitude ||
        Math.abs(p.y) > PREVIEW_3D.maxCoordinateMagnitude
      )
        throw new Error(
          'The document coordinates are too large to preview reliably.',
        );
      if (contour.filledEngravingCutout || contour.filledEngravingIntersection)
        continue;
      left = Math.min(left, p.x);
      top = Math.min(top, p.y);
      right = Math.max(right, p.x);
      bottom = Math.max(bottom, p.y);
    }
  const margin = PREVIEW_3D.sheetMargin;
  const bounds = {
    x: left - margin,
    y: top - margin,
    width: right - left + 2 * margin,
    height: bottom - top + 2 * margin,
  };
  if (
    !Object.values(bounds).every(Number.isFinite) ||
    bounds.width <= 0 ||
    bounds.height <= 0 ||
    bounds.width > PREVIEW_3D.maxSheetExtent ||
    bounds.height > PREVIEW_3D.maxSheetExtent
  )
    throw new Error('The document is too large to preview reliably.');
  const scale = 1 / PREVIEW_3D.coordinatePrecision;
  const owned: { delete(): void }[] = [];
  /** Tracks each native allocation for deterministic cleanup. */
  function own<T extends { delete(): void }>(value: T): T {
    owned.push(value);
    return value;
  }
  /** Converts a contour to integer sheet-relative coordinates without mutating the source. */
  function path(
    points: readonly WorldPoint[],
    closed: boolean,
    name: string,
  ): Path64 {
    const coordinates: bigint[] = [];
    let previousX: bigint | undefined, previousY: bigint | undefined;
    for (const point of points) {
      const x = BigInt(Math.round((point.x - bounds.x) * scale)),
        y = BigInt(Math.round((point.y - bounds.y) * scale));
      if (x === previousX && y === previousY) continue;
      coordinates.push(x, y, 0n);
      previousX = x;
      previousY = y;
    }
    if (
      closed &&
      coordinates.length >= 6 &&
      coordinates[0] === coordinates.at(-3) &&
      coordinates[1] === coordinates.at(-2)
    )
      coordinates.splice(-3);
    if (coordinates.length < (closed ? 9 : 6))
      throw new Error(
        `“${name}” is too small to preview at 0.001 mm precision.`,
      );
    const result = own(new clipper.Path64());
    result.assign(new BigInt64Array(coordinates));
    return result;
  }
  /** Copies points from a native polygon into sheet-local millimetres. */
  function readPath(source: Path64): WorldPoint[] {
    const data = source.view(),
      points: WorldPoint[] = [];
    for (let i = 0; i < data.length; i += 3)
      points.push({
        x: Number(data[i]) / scale,
        y: Number(data[i + 1]) / scale,
      });
    return points;
  }
  /** Canonicalizes a closed cut independently of start vertex and winding. */
  function cutKey(source: Path64, name: string): string {
    const data = source.view();
    const points: { x: bigint; y: bigint }[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < data.length; i += 3) {
      const point = { x: data[i], y: data[i + 1] };
      const key = `${point.x},${point.y}`;
      if (seen.has(key))
        throw new Error(
          `“${name}” contains a self-touching cut that cannot be previewed reliably.`,
        );
      seen.add(key);
      points.push(point);
    }
    let first = 0;
    for (let i = 1; i < points.length; i++)
      if (
        points[i].x < points[first].x ||
        (points[i].x === points[first].x && points[i].y < points[first].y)
      )
        first = i;
    /** Reads the closed contour in either direction from its smallest vertex. */
    function sequence(step: number): string {
      return points
        .map((_, i) => {
          const point =
            points[(first + step * i + points.length) % points.length];
          return `${point.x},${point.y}`;
        })
        .join(';');
    }
    const forward = sequence(1),
      reverse = sequence(-1);
    return forward < reverse ? forward : reverse;
  }
  /** Converts Clipper's nesting tree into separate islands with immediate holes. */
  function regions(paths: Paths64): PreviewRegion[] {
    if (!paths.size()) return [];
    const engine = own(new clipper.Clipper64());
    const tree = own(new clipper.PolyPath64());
    engine.AddSubject(paths);
    if (
      !engine.ExecutePoly(
        clipper.ClipType.Union,
        clipper.FillRule.NonZero,
        tree,
      )
    )
      throw new Error('Could not build a reliable 3D preview of the contours.');
    const result: PreviewRegion[] = [];
    /** Walks alternating solid and hole nodes without flattening nested islands. */
    function visit(parent: PolyPath64): void {
      for (let index = 0; index < parent.count(); index++) {
        // Clipper owns tree nodes, while polygon() returns a separately owned copy.
        const child = parent.child(index);
        if (!child.isHole()) {
          const polygon = child.polygon();
          let outline: WorldPoint[];
          try {
            outline = readPath(polygon);
          } finally {
            polygon.delete();
          }
          const holes: WorldPoint[][] = [];
          for (let h = 0; h < child.count(); h++) {
            const hole = child.child(h);
            if (hole.isHole()) {
              const polygon = hole.polygon();
              try {
                holes.push(readPath(polygon));
              } finally {
                polygon.delete();
              }
            }
          }
          if (outline.length < 3 || holes.some((hole) => hole.length < 3))
            throw new Error(
              'A preview contour is too small to represent reliably.',
            );
          result.push({ outline, holes });
        }
        visit(child);
      }
    }
    visit(tree);
    return result;
  }
  try {
    const closedCuts = own(new clipper.Paths64());
    const openCuts = own(new clipper.Paths64());
    const openEngraves = own(new clipper.Paths64());
    const closedEngraves = own(new clipper.Paths64());
    const filledEngravings = new Map<
      string,
      {
        region: Paths64;
        cutouts: Map<string, Paths64>;
        intersections: Map<string, Paths64>;
      }
    >();
    /** Creates a region and its independently resolved boundary contours. */
    function engravingGroup(id: string) {
      let group = filledEngravings.get(id);
      if (!group) {
        group = {
          region: own(new clipper.Paths64()),
          cutouts: new Map(),
          intersections: new Map(),
        };
        filledEngravings.set(id, group);
      }
      return group;
    }
    const openScores = own(new clipper.Paths64());
    const closedScores = own(new clipper.Paths64());
    const cutContours = new Set<string>();
    for (const contour of connectPreviewContours(contours, bounds, scale)) {
      const target =
        contour.operation === 'cut'
          ? contour.closed
            ? closedCuts
            : openCuts
          : contour.operation === 'engrave'
            ? contour.closed
              ? closedEngraves
              : openEngraves
            : contour.operation === 'score'
              ? contour.closed
                ? closedScores
                : openScores
              : undefined;
      if (!target)
        throw new Error(`“${contour.name}” has an unsupported layer type.`);
      const polygon = path(contour.points, contour.closed, contour.name);
      if (contour.closed && clipper.AreaPath64(polygon) === 0)
        throw new Error(
          `“${contour.name}” has a degenerate contour that cannot be previewed reliably.`,
        );
      if (contour.closed && contour.operation === 'cut') {
        const key = cutKey(polygon, contour.name);
        if (cutContours.has(key))
          throw new Error(
            `“${contour.name}” duplicates another cut contour and cannot be previewed reliably.`,
          );
        cutContours.add(key);
      }
      if (contour.filledEngravingIntersection) {
        const { regionId, boundaryId } = contour.filledEngravingIntersection;
        const group = engravingGroup(regionId);
        let boundary = group.intersections.get(boundaryId);
        if (!boundary) {
          boundary = own(new clipper.Paths64());
          group.intersections.set(boundaryId, boundary);
        }
        boundary.push_back(polygon);
      } else if (contour.filledEngravingCutout) {
        const { regionId, boundaryId } = contour.filledEngravingCutout;
        const group = engravingGroup(regionId);
        let cutout = group.cutouts.get(boundaryId);
        if (!cutout) {
          cutout = own(new clipper.Paths64());
          group.cutouts.set(boundaryId, cutout);
        }
        cutout.push_back(polygon);
      } else if (
        contour.operation === 'engrave' &&
        contour.closed &&
        contour.filledEngravingGroup !== undefined
      ) {
        engravingGroup(contour.filledEngravingGroup).region.push_back(polygon);
      } else target.push_back(polygon);
    }
    /** Offsets open and closed strokes into round-ended 0.2 mm wide areas. */
    function stroke(open: Paths64, closed: Paths64): Paths64 {
      const combined = own(new clipper.Paths64());
      for (const [input, end] of [
        [open, clipper.EndType.Round],
        [closed, clipper.EndType.Joined],
      ] as const) {
        if (!input.size()) continue;
        const expanded = own(
          clipper.InflatePaths64(
            input,
            (PREVIEW_3D.grooveWidth * scale) / 2,
            clipper.JoinType.Round,
            end,
            2,
            (PREVIEW_3D.curveTolerance * scale) / 2,
          ),
        );
        if (!expanded.size())
          throw new Error('A cut or groove is too small to preview reliably.');
        for (let i = 0; i < expanded.size(); i++) {
          const polygon = expanded.get(i);
          try {
            combined.push_back(polygon);
          } finally {
            polygon.delete();
          }
        }
      }
      return combined.size()
        ? own(clipper.UnionSelf64(combined, clipper.FillRule.NonZero))
        : combined;
    }
    if (!closedCuts.size())
      throw new Error(
        'Add at least one visible closed Cut Path to preview a finished piece.',
      );
    // Alternating closed contours define material, holes, and deeper material islands.
    const closedRegion = own(
      clipper.UnionSelf64(closedCuts, clipper.FillRule.EvenOdd),
    );
    if (!closedRegion.size())
      throw new Error('The closed cut contours cannot be resolved reliably.');
    const cutStrokes = stroke(openCuts, own(new clipper.Paths64()));
    const engraveStrokes = stroke(openEngraves, closedEngraves);
    const engravingAreas = own(new clipper.Paths64());
    /** Adds each native polygon to the combined area without retaining borrowed objects. */
    function appendAreas(source: Paths64): void {
      for (let i = 0; i < source.size(); i++) {
        const polygon = source.get(i);
        try {
          engravingAreas.push_back(polygon);
        } finally {
          polygon.delete();
        }
      }
    }
    appendAreas(engraveStrokes);
    // Resolve each object's contours independently: overlaps between separate fills must not cancel.
    for (const group of filledEngravings.values()) {
      let filled = own(
        clipper.UnionSelf64(group.region, clipper.FillRule.EvenOdd),
      );
      if (!filled.size())
        throw new Error('A filled engraving cannot be resolved reliably.');
      for (const intersection of group.intersections.values()) {
        const boundary = own(
          clipper.UnionSelf64(intersection, clipper.FillRule.EvenOdd),
        );
        if (!boundary.size())
          throw new Error('A fill boundary cannot be resolved reliably.');
        filled = own(
          clipper.Intersect64(filled, boundary, clipper.FillRule.NonZero),
        );
        if (!filled.size()) break;
      }
      for (const cutout of group.cutouts.values()) {
        const boundary = own(
          clipper.UnionSelf64(cutout, clipper.FillRule.EvenOdd),
        );
        if (!boundary.size())
          throw new Error('A fill boundary cannot be resolved reliably.');
        filled = own(
          clipper.Difference64(filled, boundary, clipper.FillRule.NonZero),
        );
        if (!filled.size()) break;
      }
      appendAreas(filled);
    }
    const engraves = engravingAreas.size()
      ? own(clipper.UnionSelf64(engravingAreas, clipper.FillRule.NonZero))
      : engravingAreas;
    const scores = stroke(openScores, closedScores);
    const base = cutStrokes.size()
      ? own(
          clipper.Difference64(
            closedRegion,
            cutStrokes,
            clipper.FillRule.NonZero,
          ),
        )
      : closedRegion;
    const middle = engraves.size()
      ? own(clipper.Difference64(base, engraves, clipper.FillRule.NonZero))
      : base;
    const surface = scores.size()
      ? own(clipper.Difference64(middle, scores, clipper.FillRule.NonZero))
      : middle;
    if (!base.size())
      throw new Error(
        'The open cut paths remove all material from the finished pieces.',
      );
    const { sheetThickness, engraveDepth, scoreDepth } = PREVIEW_3D;
    const depths = previewDepthSlices(sheetThickness, engraveDepth, scoreDepth);
    return {
      bounds,
      slices: [
        {
          ...depths[0],
          regions: regions(base),
        },
        {
          ...depths[1],
          regions: regions(middle),
        },
        {
          ...depths[2],
          regions: regions(surface),
        },
      ],
    };
  } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error('Could not build a reliable 3D preview of this geometry.');
  } finally {
    for (let i = owned.length - 1; i >= 0; i--) owned[i].delete();
  }
}

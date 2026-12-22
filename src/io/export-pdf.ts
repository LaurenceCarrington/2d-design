// Writes a single-page vector PDF from visible, millimetre-based artwork.
import type { RectangleObject } from '../document/document';
import {
  heartCurves,
  pathSegments,
  worldPathArc,
  shapeVertices,
  shapeWorldPoint,
  textContourShapes,
} from '../geometry/shape-geometry';
import type { WorldPoint } from '../rendering/viewport';
import type { ExportSnapshot } from './export-svg';
import { isClosedFillShape } from '../geometry/shape-geometry';
import { gradientFrame } from '../geometry/gradient-frame';
import type { FillGradient } from '../document/fill-gradient';
import { isBasicFillPattern } from '../document/fill-pattern';
import { patternFillSegments } from '../geometry/pattern-fill';
import { strokeDash } from '../document/stroke-style';

/** Maximum deviation of a PDF cubic from a circular or elliptical curve, in millimetres. */
export const PDF_CURVE_TOLERANCE_MM = 0.01;
const POINTS_PER_MM = 72 / 25.4;
const MAX_PAGE_POINTS = 14400;
const MAX_CURVE_SEGMENTS = 100_000;

/** Formats a finite PDF real without exponent notation or meaningful precision loss. */
function pdfNumber(value: number): string {
  if (!Number.isFinite(value) || Math.abs(value) >= 1e16)
    throw new Error(
      'The artwork coordinates are too large to export accurately as PDF.',
    );
  const text = value
    .toFixed(12)
    .replace(/(\.\d*?)0+$/, '$1')
    .replace(/\.$/, '');
  return text === '-0' ? '0' : text;
}

/** Converts a transformed world point in millimetres into PDF points, with Y upwards. */
function pdfPoint(
  shape: RectangleObject,
  point: WorldPoint,
  snapshot: ExportSnapshot,
): string {
  const world = shapeWorldPoint(shape, point);
  const { x, y, height } = snapshot.bounds;
  return `${pdfNumber((world.x - x) * POINTS_PER_MM)} ${pdfNumber((y + height - world.y) * POINTS_PER_MM)}`;
}

/** Converts a normalized gradient frame into PDF's physical point coordinates. */
function pdfGradientMatrix(
  shape: RectangleObject,
  gradient: FillGradient,
  snapshot: ExportSnapshot,
): string {
  const { origin, xAxis, yAxis } = gradientFrame(shape, gradient);
  const p = shapeWorldPoint(shape, origin);
  const a = shapeWorldPoint(shape, {
    x: origin.x + xAxis.x,
    y: origin.y + xAxis.y,
  });
  const b = shapeWorldPoint(shape, {
    x: origin.x + yAxis.x,
    y: origin.y + yAxis.y,
  });
  const { x, y, height } = snapshot.bounds;
  return (
    [
      (a.x - p.x) * POINTS_PER_MM,
      (p.y - a.y) * POINTS_PER_MM,
      (b.x - p.x) * POINTS_PER_MM,
      (p.y - b.y) * POINTS_PER_MM,
      (p.x - x) * POINTS_PER_MM,
      (y + height - p.y) * POINTS_PER_MM,
    ]
      .map(pdfNumber)
      .join(' ') + ' cm'
  );
}

/** Converts a validated hex colour to PDF's normalized RGB components. */
function pdfRgb(color: string): string {
  return [1, 3, 5]
    .map((index) =>
      pdfNumber(parseInt(color.slice(index, index + 2), 16) / 255),
    )
    .join(' ');
}

/** Builds a true axial or radial vector shading, interpolating exactly between two colours. */
function gradientShading(color: string, gradient: FillGradient): string {
  const linear = gradient.kind === 'linear';
  return `<< /ShadingType ${linear ? 2 : 3} /ColorSpace /DeviceRGB /Coords [${linear ? '0 0 1 0' : '0 0 0 0 0 1'}] /Function << /FunctionType 2 /Domain [0 1] /C0 [${pdfRgb(color)}] /C1 [${pdfRgb(gradient.endColor)}] /N 1 >> /Extend [true true] >>`;
}

/** Writes a path of exact line segments, closing only genuinely closed shapes. */
function linePath(
  shape: RectangleObject,
  points: readonly WorldPoint[],
  closed: boolean,
  snapshot: ExportSnapshot,
): string[] {
  if (points.length < 2)
    throw new Error('The artwork contains an invalid path.');
  const lines = points.map(
    (point, index) =>
      `${pdfPoint(shape, point, snapshot)} ${index ? 'l' : 'm'}`,
  );
  if (closed) lines.push('h');
  lines.push('S');
  return lines;
}

/** Writes circular or elliptical arcs as bounded-error cubic Hermite segments. */
function conicPath(shape: RectangleObject, snapshot: ExportSnapshot): string[] {
  const rx = shape.width / 2;
  const ry = shape.height / 2;
  const cx = shape.x + rx;
  const cy = shape.y + ry;
  const start =
    shape.type === 'arc' ? ((shape.arcStart ?? 0) * Math.PI) / 180 : 0;
  const sweep =
    shape.type === 'arc'
      ? ((shape.arcSweep ?? 0) * Math.PI) / 180
      : 2 * Math.PI;
  // Rotation preserves lengths; the Frobenius norm bounds shear and axis scaling.
  const extent = Math.hypot(rx, ry, ry * (shape.shear ?? 0));
  if (!Number.isFinite(extent) || extent <= 0 || !Number.isFinite(sweep))
    throw new Error('The artwork contains an invalid curve.');
  // Cubic Hermite interpolation has error <= extent * angle^4 / 384 in world millimetres.
  const maxAngle = Math.min(
    Math.PI / 2,
    Math.pow((384 * PDF_CURVE_TOLERANCE_MM) / extent, 0.25),
  );
  const count = Math.max(1, Math.ceil(Math.abs(sweep) / maxAngle));
  if (!Number.isFinite(count) || count > MAX_CURVE_SEGMENTS)
    throw new Error('This curve is too large to export accurately as PDF.');
  const step = sweep / count;
  /** Evaluates the untransformed conic at an angle in radians. */
  const point = (angle: number): WorldPoint => ({
    x: cx + rx * Math.cos(angle),
    y: cy + ry * Math.sin(angle),
  });
  /** Evaluates its tangent per radian in local millimetres. */
  const tangent = (angle: number): WorldPoint => ({
    x: -rx * Math.sin(angle),
    y: ry * Math.cos(angle),
  });
  const commands = [`${pdfPoint(shape, point(start), snapshot)} m`];
  for (let i = 0; i < count; i++) {
    const a = start + i * step,
      b = start + (i + 1) * step;
    const p = point(a),
      q = point(b),
      da = tangent(a),
      db = tangent(b);
    const c1 = { x: p.x + (da.x * step) / 3, y: p.y + (da.y * step) / 3 };
    const c2 = { x: q.x - (db.x * step) / 3, y: q.y - (db.y * step) / 3 };
    commands.push(
      `${pdfPoint(shape, c1, snapshot)} ${pdfPoint(shape, c2, snapshot)} ${pdfPoint(shape, q, snapshot)} c`,
    );
  }
  if (shape.type !== 'arc' || shape.closed) commands.push('h');
  commands.push('S');
  return commands;
}

/** Converts one editable primitive into a stroked PDF path without altering the document. */
function shapePath(shape: RectangleObject, snapshot: ExportSnapshot): string[] {
  if (shape.type === 'text' || shape.type === 'fill-region')
    return textContourShapes(shape).flatMap((part) =>
      shapePath(part, snapshot),
    );
  if (
    shape.type === 'circle' ||
    shape.type === 'ellipse' ||
    shape.type === 'arc'
  )
    return conicPath(shape, snapshot);
  if (shape.type === 'path') {
    const segments = pathSegments(shape);
    return [
      `${pdfPoint(shape, segments[0].curve[0], snapshot)} m`,
      ...segments.flatMap(({ curve, curved, weight }) => {
        if (weight)
          return conicPath(worldPathArc(shape, curve, weight), snapshot).slice(
            1,
            -1,
          );
        const [, a, b, c] = curve;
        return curved
          ? `${pdfPoint(shape, a, snapshot)} ${pdfPoint(shape, b, snapshot)} ${pdfPoint(shape, c, snapshot)} c`
          : `${pdfPoint(shape, c, snapshot)} l`;
      }),
      ...(shape.closed ? ['h'] : []),
      'S',
    ];
  }
  if (shape.type === 'heart') {
    const curves = heartCurves(shape);
    return [
      `${pdfPoint(shape, curves[0][0], snapshot)} m`,
      ...curves.map(
        ([, a, b, c]) =>
          `${pdfPoint(shape, a, snapshot)} ${pdfPoint(shape, b, snapshot)} ${pdfPoint(shape, c, snapshot)} c`,
      ),
      'h',
      'S',
    ];
  }
  if (shape.type === 'line')
    return linePath(
      shape,
      [
        { x: shape.x, y: shape.y },
        { x: shape.x + shape.width, y: shape.y },
      ],
      false,
      snapshot,
    );
  const points =
    shape.type === 'rectangle'
      ? [
          { x: shape.x, y: shape.y },
          { x: shape.x + shape.width, y: shape.y },
          { x: shape.x + shape.width, y: shape.y + shape.height },
          { x: shape.x, y: shape.y + shape.height },
        ]
      : shapeVertices(shape);
  return linePath(
    shape,
    points,
    shape.type !== 'polyline' && shape.type !== 'freehand',
    snapshot,
  );
}

/** Produces a valid, uncompressed PDF 1.4 document with one physical-size page. */
export function exportPdf(snapshot: ExportSnapshot): string {
  if (snapshot.objects.some((object) => object.type === 'image'))
    throw new Error(
      'Raster images are not supported in this format. Hide their layer or export SVG or PNG instead.',
    );
  const width = snapshot.bounds.width * POINTS_PER_MM;
  const height = snapshot.bounds.height * POINTS_PER_MM;
  if (
    ![width, height].every(
      (value) =>
        Number.isFinite(value) && value > 0 && value <= MAX_PAGE_POINTS,
    )
  )
    throw new Error(
      'The artwork is too large to export as a physical-size PDF.',
    );
  const opacities = [
    ...new Set(
      snapshot.objects.flatMap((shape) =>
        [shape.fill, ...(shape.fillRegions ?? [])].flatMap((fill) =>
          fill?.pattern?.background
            ? [fill.opacity, fill.pattern.background.opacity]
            : fill
              ? [fill.opacity]
              : [],
        ),
      ),
    ),
  ];
  const visibleObjects = new Map(
    snapshot.objects.map((shape) => [shape.id, shape]),
  );
  const shadings: string[] = [];
  const content = [
    '0 G',
    `${pdfNumber(0.1 * POINTS_PER_MM)} w`,
    ...snapshot.objects.flatMap((source) =>
      [
        source,
        ...(source.fillRegions ?? []).map((fill) => ({ ...source, fill })),
      ].flatMap((shape, regionIndex) => {
        const path = shapePath(shape, snapshot);
        const dash = shape.stroke ? strokeDash(shape.stroke) : [];
        const styling = shape.stroke
          ? [
              `${pdfNumber(shape.stroke.width * POINTS_PER_MM)} w`,
              `[${dash.map((value) => pdfNumber(value * POINTS_PER_MM)).join(' ')}] 0 d`,
              shape.stroke.pattern === 'dotted' ? '1 J' : '0 J',
            ]
          : [];
        if (!shape.fill) return ['q', ...styling, ...path, 'Q'];
        const rgb = pdfRgb(shape.fill.color);
        const includes = (shape.fill.inclusions ?? []).flatMap((id) => {
          const boundary = visibleObjects.get(id);
          return boundary && isClosedFillShape(boundary)
            ? [
                ...shapePath(boundary, snapshot).filter(
                  (command) => command !== 'S',
                ),
                'W* n',
              ]
            : ['0 0 0 0 re', 'W n'];
        });
        const clips = (shape.fill.exclusions ?? []).flatMap((id) => {
          const hole = visibleObjects.get(id);
          return hole && isClosedFillShape(hole)
            ? [
                `0 0 ${pdfNumber(width)} ${pdfNumber(height)} re`,
                ...shapePath(hole, snapshot).filter(
                  (command) => command !== 'S',
                ),
                'W* n',
              ]
            : [];
        });
        if (shape.fill.gradient) {
          const name = `Gradient${shadings.length}`;
          shadings.push(
            `/${name} ${gradientShading(shape.fill.color, shape.fill.gradient)}`,
          );
          return [
            'q',
            ...includes,
            ...clips,
            ...path.filter((command) => command !== 'S'),
            'W* n',
            `/Fill${opacities.indexOf(shape.fill.opacity)} gs`,
            pdfGradientMatrix(shape, shape.fill.gradient, snapshot),
            `/${name} sh`,
            'Q',
            ...(regionIndex === 0 &&
            shape.type !== 'fill-region' &&
            shape.type !== 'text'
              ? ['q', ...styling, ...path, 'Q']
              : []),
          ];
        }
        if (shape.fill.pattern) {
          const background = shape.fill.pattern.background;
          const lines = patternFillSegments(shape, shape.fill, visibleObjects);
          return [
            'q',
            ...includes,
            ...clips,
            ...path.filter((command) => command !== 'S'),
            'W* n',
            ...(background
              ? [
                  `/Fill${opacities.indexOf(background.opacity)} gs`,
                  `${pdfRgb(background.color)} rg`,
                  `0 0 ${pdfNumber(width)} ${pdfNumber(height)} re f`,
                ]
              : []),
            `/PatternFill${opacities.indexOf(shape.fill.opacity)} gs`,
            `${rgb} RG`,
            `${pdfNumber(shape.fill.pattern.width * POINTS_PER_MM)} w`,
            ...(isBasicFillPattern(shape.fill.pattern.kind) ? [] : ['1 J']),
            ...lines.flatMap(([a, b]) => [
              `${pdfPoint(shape, a, snapshot)} m`,
              `${pdfPoint(shape, b, snapshot)} l`,
            ]),
            'S',
            'Q',
            ...(regionIndex === 0 &&
            shape.type !== 'fill-region' &&
            shape.type !== 'text'
              ? ['q', ...styling, ...path, 'Q']
              : []),
          ];
        }
        // Combine text contours before even-odd filling so glyph counters remain holes.
        return [
          'q',
          ...styling,
          'q',
          ...includes,
          ...clips,
          `/Fill${opacities.indexOf(shape.fill.opacity)} gs`,
          `${rgb} rg`,
          ...path.filter((command) => command !== 'S'),
          regionIndex === 0 &&
          shape.type !== 'fill-region' &&
          shape.type !== 'text'
            ? 'B*'
            : 'f*',
          'Q',
          ...(regionIndex === 0 &&
          (shape.fill.exclusions?.length || shape.fill.inclusions?.length) &&
          shape.type !== 'text'
            ? path
            : []),
          'Q',
        ];
      }),
    ),
    '',
  ].join('\n');
  // All generated PDF content is ASCII, so string lengths equal byte offsets.
  const graphicsStates = opacities
    .map(
      (_, index) =>
        `/Fill${index} ${5 + index} 0 R /PatternFill${index} ${5 + opacities.length + index} 0 R`,
    )
    .join(' ');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pdfNumber(width)} ${pdfNumber(height)}] /Resources << /ExtGState << ${graphicsStates} >>${shadings.length ? ` /Shading << ${shadings.join(' ')} >>` : ''} >> /Contents 4 0 R >>`,
    `<< /Length ${content.length} >>\nstream\n${content}endstream`,
    ...opacities.map(
      (opacity) => `<< /Type /ExtGState /ca ${pdfNumber(opacity)} >>`,
    ),
    ...opacities.map(
      (opacity) => `<< /Type /ExtGState /CA ${pdfNumber(opacity)} >>`,
    ),
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1))
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  return `${pdf}trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
}

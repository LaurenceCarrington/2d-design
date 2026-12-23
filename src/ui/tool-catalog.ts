// Lists implemented editor tools once for both menus and search.
import hoverMeasureIcon from '@phosphor-icons/core/regular/scan.svg?raw';
import distanceMeasureIcon from '@phosphor-icons/core/regular/arrows-out-simple.svg?raw';
import horizontalMeasureIcon from '@phosphor-icons/core/regular/arrows-out-line-horizontal.svg?raw';
import verticalMeasureIcon from '@phosphor-icons/core/regular/arrows-out-line-vertical.svg?raw';
import angleMeasureIcon from '@phosphor-icons/core/regular/angle.svg?raw';
import radiusMeasureIcon from '@phosphor-icons/core/regular/compass-tool.svg?raw';
import diameterMeasureIcon from '@phosphor-icons/core/regular/circle-half.svg?raw';
import areaMeasureIcon from '@phosphor-icons/core/regular/rectangle-dashed.svg?raw';
import contourIcon from '@phosphor-icons/core/regular/target.svg?raw';
import nodeIcon from '@phosphor-icons/core/regular/polygon.svg?raw';
import selectIcon from '@phosphor-icons/core/regular/cursor.svg?raw';
import rectangleIcon from '@phosphor-icons/core/regular/rectangle.svg?raw';
import ellipseIcon from './icons/custom/ellipse.svg?raw';
import circleIcon from '@phosphor-icons/core/regular/circle.svg?raw';
import polygonIcon from '@phosphor-icons/core/regular/hexagon.svg?raw';
import starIcon from '@phosphor-icons/core/regular/star.svg?raw';
import lineIcon from '@phosphor-icons/core/regular/line-segment.svg?raw';
import polylineIcon from '@phosphor-icons/core/regular/line-segments.svg?raw';
import splineIcon from '@phosphor-icons/core/regular/path.svg?raw';
import freehandIcon from '@phosphor-icons/core/regular/scribble.svg?raw';
import centreArcIcon from '@phosphor-icons/core/regular/circle-notch.svg?raw';
import threePointArcIcon from '@phosphor-icons/core/regular/bezier-curve.svg?raw';
import endpointsArcIcon from './icons/custom/start-end-arc.svg?raw';
import lineDeleteIcon from './icons/custom/line-delete.svg?raw';
import scissorsIcon from '@phosphor-icons/core/regular/scissors.svg?raw';
import gradientIcon from '@phosphor-icons/core/regular/gradient.svg?raw';
import patternIcon from '@phosphor-icons/core/regular/checkerboard.svg?raw';
import fillIcon from '@phosphor-icons/core/regular/paint-bucket.svg?raw';
import deleteFillIcon from '@phosphor-icons/core/regular/drop-slash.svg?raw';
import textIcon from '@phosphor-icons/core/regular/text-t.svg?raw';
import imageIcon from '@phosphor-icons/core/regular/image.svg?raw';
import insertImageIcon from '@phosphor-icons/core/regular/image-square.svg?raw';
import type { ToolMode } from '../app/tool-state';

import type { Family } from '../geometry/generators/catalog';
import boxGeneratorIcon from './icons/custom/box-joint.svg?raw';
import hingeGeneratorIcon from '@phosphor-icons/core/regular/wave-sine.svg?raw';
import compartmentGeneratorIcon from '@phosphor-icons/core/regular/squares-four.svg?raw';
import slidingGeneratorIcon from '@phosphor-icons/core/regular/package.svg?raw';
import gearGeneratorIcon from '@phosphor-icons/core/regular/gear.svg?raw';
import jigsawGeneratorIcon from '@phosphor-icons/core/regular/puzzle-piece.svg?raw';
import voronoiGeneratorIcon from '@phosphor-icons/core/regular/polygon.svg?raw';
import clockGeneratorIcon from '@phosphor-icons/core/regular/clock.svg?raw';
import kerfGeneratorIcon from '@phosphor-icons/core/regular/arrows-in-line-horizontal.svg?raw';
import thicknessGeneratorIcon from '@phosphor-icons/core/regular/ruler.svg?raw';
import qrGeneratorIcon from '@phosphor-icons/core/regular/qr-code.svg?raw';
/** Menu and Search commands share the same generator family and initial profile. */
export const GENERATOR_TOOLS = {
  'generator-box': {
    id: 'generator-box',
    label: 'Box Joint',
    group: 'generators',
    family: 'box',
    category: 'Boxes & Construction',
    profile: 'finger-box',
    icon: boxGeneratorIcon,
    keywords: 'enclosure finger joint panels open top',
    hint: 'Creates interlocking joints for assembling boxes.',
  },
  'generator-hinge': {
    id: 'generator-hinge',
    label: 'Living Hinge',
    group: 'generators',
    family: 'hinge',
    category: 'Boxes & Construction',
    icon: hingeGeneratorIcon,
    keywords: 'flexible bend slots',
    hint: 'Cut staggered, paired or chevron hinge slots.',
  },
  'generator-compartment': {
    id: 'generator-compartment',
    label: 'Compartment Box',
    group: 'generators',
    family: 'compartment',
    category: 'Boxes & Construction',
    icon: compartmentGeneratorIcon,
    keywords: 'divider organiser tray',
    hint: 'Create a divided finger-jointed tray.',
  },
  'generator-sliding': {
    id: 'generator-sliding',
    label: 'Finger-jointed Sliding Lid Box',
    group: 'generators',
    family: 'sliding',
    category: 'Boxes & Construction',
    icon: slidingGeneratorIcon,
    keywords: 'slide rails cover',
    hint: 'Build a finger-jointed box with a sliding cover.',
  },
  'generator-gear': {
    id: 'generator-gear',
    label: 'Gear',
    group: 'generators',
    family: 'gear',
    category: 'Mechanical',
    icon: gearGeneratorIcon,
    keywords: 'pinion cog teeth involute',
    hint: 'Generate a spur gear with a central bore.',
  },
  'generator-jigsaw': {
    id: 'generator-jigsaw',
    label: 'Jigsaw Puzzle',
    group: 'generators',
    family: 'jigsaw',
    category: 'Patterns & Decorative',
    icon: jigsawGeneratorIcon,
    keywords: 'tabs pieces',
    hint: 'Draw interlocking puzzle pieces.',
  },
  'generator-voronoi': {
    id: 'generator-voronoi',
    label: 'Voronoi',
    group: 'generators',
    family: 'voronoi',
    category: 'Patterns & Decorative',
    icon: voronoiGeneratorIcon,
    keywords: 'cells lattice',
    hint: 'Generate a cellular cut-out panel.',
  },
  'generator-clock': {
    id: 'generator-clock',
    label: 'Clock Face',
    group: 'generators',
    family: 'clock',
    category: 'Everyday Products',
    icon: clockGeneratorIcon,
    keywords: 'dial numbers time',
    hint: 'Create a dial, markers and centre hole.',
  },
  'generator-kerf': {
    id: 'generator-kerf',
    label: 'Kerf Test',
    group: 'generators',
    family: 'kerf',
    category: 'Technical & Workshop',
    icon: kerfGeneratorIcon,
    keywords: 'cut width compensation',
    hint: 'Measure the width removed by a cut.',
  },
  'generator-thickness': {
    id: 'generator-thickness',
    label: 'Material Thickness Test',
    group: 'generators',
    family: 'thickness',
    category: 'Technical & Workshop',
    icon: thicknessGeneratorIcon,
    keywords: 'gauge slots fit',
    hint: 'Create a graduated slot gauge.',
  },
  'generator-qr': {
    id: 'generator-qr',
    label: 'QR Code',
    group: 'generators',
    family: 'qr',
    category: 'Technical & Workshop',
    icon: qrGeneratorIcon,
    keywords: 'link url barcode engraving',
    hint: 'Encode text or a link as vector artwork.',
  },
} as const satisfies Record<
  string,
  {
    id: string;
    label: string;
    group: 'generators';
    family: Family;
    category: string;
    profile?: string;
    icon: string;
    keywords: string;
    hint: string;
  }
>;
/** Generator commands open a modal without becoming a drawing mode. */
export function isGenerator(id: string): id is keyof typeof GENERATOR_TOOLS {
  return Object.hasOwn(GENERATOR_TOOLS, id);
}

/** A searchable, implemented tool and its location in the editor controls. */
export interface ToolDefinition {
  readonly id: ToolId;
  readonly label: string;
  readonly icon: string;
  readonly group:
    | 'select'
    | 'shapes'
    | 'lines'
    | 'arcs'
    | 'dimensions'
    | 'delete'
    | 'text'
    | 'image'
    | 'fill'
    | 'generators';
  readonly keywords: string;
  readonly hint: string;
}

type ToolId =
  | keyof typeof GENERATOR_TOOLS
  | Exclude<ToolMode, null>
  | 'raster-to-vector'
  | 'insert-image';

// The mapped type requires every implemented tool mode to be searchable.
export const TOOL_CATALOG: {
  readonly [Id in ToolId]: ToolDefinition & { readonly id: Id };
} = {
  ...GENERATOR_TOOLS,
  'measure-hover': {
    id: 'measure-hover',
    label: 'Hover Measure',
    icon: hoverMeasureIcon,
    group: 'dimensions',
    keywords: 'inspect size length width perimeter circumference radius diameter area corners',
    hint: 'Hover over an edge or inside a shape.',
  },
  'measure-distance': {
    id: 'measure-distance',
    label: 'Distance',
    icon: distanceMeasureIcon,
    group: 'dimensions',
    keywords: 'measure measurement ruler length between points',
    hint: 'Click two points or drag.',
  },
  'measure-horizontal': {
    id: 'measure-horizontal',
    label: 'Horizontal',
    icon: horizontalMeasureIcon,
    group: 'dimensions',
    keywords: 'measure measurement ruler width x',
    hint: 'Pick two points to check width.',
  },
  'measure-vertical': {
    id: 'measure-vertical',
    label: 'Vertical',
    icon: verticalMeasureIcon,
    group: 'dimensions',
    keywords: 'measure measurement ruler height y',
    hint: 'Pick two points to check height.',
  },
  'measure-angle': {
    id: 'measure-angle',
    label: 'Angle',
    icon: angleMeasureIcon,
    group: 'dimensions',
    keywords: 'measure measurement ruler degrees corner',
    hint: 'Click a point, the corner, then a point.',
  },
  'measure-radius': {
    id: 'measure-radius',
    label: 'Radius',
    icon: radiusMeasureIcon,
    group: 'dimensions',
    keywords: 'measure measurement ruler round centre center',
    hint: 'Click the centre, then the rim.',
  },
  'measure-diameter': {
    id: 'measure-diameter',
    label: 'Diameter',
    icon: diameterMeasureIcon,
    group: 'dimensions',
    keywords: 'measure measurement ruler round bore hole',
    hint: 'Pick opposite points on the rim.',
  },
  'measure-area': {
    id: 'measure-area',
    label: 'Rectangular area',
    icon: areaMeasureIcon,
    group: 'dimensions',
    keywords: 'measure measurement ruler surface square',
    hint: 'Pick opposite corners.',
  },

  'fill-pattern': {
    id: 'fill-pattern',
    label: 'Fill Pattern',
    icon: patternIcon,
    group: 'fill',
    keywords:
      'hatch crosshatch pattern engrave dashed brick zigzag basket honeycomb diamonds crosses',
    hint: 'Click inside a closed shape to fill it with a repeating line pattern',
  },
  'fill-colour': {
    id: 'fill-colour',
    label: 'Fill colour',
    icon: fillIcon,
    group: 'fill',
    keywords: 'paint bucket color colour solid',
    hint: 'Click inside a closed shape to fill it',
  },
  'insert-image': {
    id: 'insert-image',
    label: 'Insert image',
    icon: insertImageIcon,
    group: 'image',
    keywords: 'upload picture photo raster bitmap',
    hint: 'Insert an image from your device',
  },
  'raster-to-vector': {
    id: 'raster-to-vector',
    label: 'Raster to Vector',
    icon: imageIcon,
    group: 'image',
    keywords: 'image trace bitmap png jpg outline centre center line',
    hint: 'Trace an image into editable paths',
  },
  text: {
    id: 'text',
    label: 'Text',
    icon: textIcon,
    group: 'text',
    keywords: 'type letters words font',
    hint: 'Click to type · Enter to finish · Shift Enter for a new line',
  },
  select: {
    id: 'select',
    label: 'Select',
    icon: selectIcon,
    group: 'select',
    keywords: 'selection pointer',
    hint: 'Click an outline',
  },
  'node-edit': {
    id: 'node-edit',
    label: 'Node Editing',
    icon: nodeIcon,
    group: 'select',
    keywords: 'edit nodes points bezier path',
    hint: 'Click an outline · Shift-click or drag to select nodes',
  },
  rectangle: {
    id: 'rectangle',
    label: 'Rectangle',
    icon: rectangleIcon,
    group: 'shapes',
    keywords: 'square box',
    hint: 'Drag to draw · Shift for square',
  },
  ellipse: {
    id: 'ellipse',
    label: 'Ellipse',
    icon: ellipseIcon,
    group: 'shapes',
    keywords: 'oval',
    hint: 'Drag to draw · Shift for circle',
  },
  circle: {
    id: 'circle',
    label: 'Circle',
    icon: circleIcon,
    group: 'shapes',
    keywords: 'round',
    hint: 'Drag from centre',
  },
  polygon: {
    id: 'polygon',
    label: 'Polygon',
    icon: polygonIcon,
    group: 'shapes',
    keywords: 'sides hexagon',
    hint: 'Drag from centre · ↑/↓ sides',
  },
  star: {
    id: 'star',
    label: 'Star',
    icon: starIcon,
    group: 'shapes',
    keywords: 'points',
    hint: 'Drag from centre · ↑/↓ points',
  },
  'click-contour': {
    id: 'click-contour',
    label: 'Contour',
    icon: contourIcon,
    group: 'shapes',
    keywords: 'click contour offset border inset outset smoothing',
    hint: 'Click an object · Esc to finish',
  },
  line: {
    id: 'line',
    label: 'Line',
    icon: lineIcon,
    group: 'lines',
    keywords: 'straight segment',
    hint: 'Drag to draw',
  },
  polyline: {
    id: 'polyline',
    label: 'Polyline',
    icon: polylineIcon,
    group: 'lines',
    keywords: 'connected line path',
    hint: 'Click points · Enter to finish',
  },
  spline: {
    id: 'spline',
    label: 'Spline',
    icon: splineIcon,
    group: 'lines',
    keywords: 'smooth interpolating curve bezier fit points',
    hint: 'Click points · Enter or double-click to finish',
  },
  freehand: {
    id: 'freehand',
    label: 'Free hand',
    icon: freehandIcon,
    group: 'lines',
    keywords: 'freehand drawing sketch',
    hint: 'Drag to draw',
  },
  dissect: {
    id: 'dissect',
    label: 'Dissect Delete',
    icon: scissorsIcon,
    group: 'delete',
    keywords: 'split cut crossing intersect intersection',
    hint: 'Click a section between intersections or nodes',
  },
  'arc-centre': {
    id: 'arc-centre',
    label: 'Centre arc',
    icon: centreArcIcon,
    group: 'arcs',
    keywords: 'circle semicircle radius',
    hint: 'Drag from centre',
  },
  'arc-three-point': {
    id: 'arc-three-point',
    label: 'Three-point arc',
    icon: threePointArcIcon,
    group: 'arcs',
    keywords: 'curve through three points',
    hint: 'Click three points',
  },
  'arc-endpoints': {
    id: 'arc-endpoints',
    label: 'Start–end arc',
    icon: endpointsArcIcon,
    group: 'arcs',
    keywords: 'curve endpoints curvature',
    hint: 'Click ends, then curve',
  },
  'line-delete': {
    id: 'line-delete',
    label: 'Line Delete',
    icon: lineDeleteIcon,
    group: 'delete',
    keywords: 'rubber erase remove segment edge',
    hint: 'Click an outline segment',
  },
  'delete-fill': {
    id: 'delete-fill',
    label: 'Delete Fill',
    icon: deleteFillIcon,
    group: 'delete',
    keywords: 'remove erase fill color colour',
    hint: 'Click a filled shape to remove its fill',
  },
  'fill-gradient': {
    id: 'fill-gradient',
    label: 'Fill Gradient',
    icon: gradientIcon,
    group: 'fill',
    keywords: 'gradient linear radial blend colour fade',
    hint: 'Click inside a closed shape to fill it with a colour gradient',
  },
};

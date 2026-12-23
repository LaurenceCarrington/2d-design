// Tool illustrations in a 120 × 56 frame, plus samples from the editor's SVG renderers.
import { FILL_PATTERN_OPTIONS } from '../document/fill-pattern';
import { createFillPatternSvg } from '../rendering/fill-pattern-svg';
import { createFillGradientSvg } from '../rendering/fill-gradient-svg';
import type { ToolDefinition } from './tool-catalog';

/** Mark the points the user clicks or drags on a tool diagram. */
function marks(...points: [number, number][]): string {
  return points
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.5" class="solid"/>`)
    .join('');
}

/** Show a start point, the resulting outline and an optional construction guide. */
function drawing(
  path: string,
  guide = '',
  ...points: [number, number][]
): string {
  return `<path d="${path}"/>${guide ? `<path class="guide" d="${guide}"/>` : ''}${marks(...points)}`;
}

const region = 'M20 8h80v40H20z';
const arc = 'M16 42A46 46 0 0 1 104 42';
const sampleBox = 'M24 17l34-12 38 12-34 14zM24 17v22l38 13 34-13V17M62 31v21';
const toolExamples: Record<ToolDefinition['id'], string> = {
  'measure-hover': drawing(
    'M18 14H88V46H18ZM49 21L55 41L59 34L66 40L70 36L63 30L71 27Z',
    'M18 9V4M18 6H88M88 4V9M95 14H101M98 14V46M95 46H101',
  ),
  'measure-distance': drawing('M18 42L102 14', '', [18, 42], [102, 14]),
  'measure-horizontal': drawing(
    'M18 40H102',
    'M102 40V14',
    [18, 40],
    [102, 14],
  ),
  'measure-vertical': drawing('M36 8V48', 'M36 48H90', [36, 8], [90, 48]),
  'measure-angle': drawing(
    'M56 8L24 44H100M38 28A21 21 0 0 1 45 44',
    '',
    [56, 8],
    [24, 44],
    [100, 44],
  ),
  'measure-radius': drawing(
    'M60 28H82',
    'M38 28a22 22 0 1 0 44 0a22 22 0 1 0-44 0',
    [60, 28],
    [82, 28],
  ),
  'measure-diameter': drawing(
    'M38 28H82',
    'M38 28a22 22 0 1 0 44 0a22 22 0 1 0-44 0',
    [38, 28],
    [82, 28],
  ),
  'measure-area': drawing(
    'M20 8h80v40H20z',
    'M20 8L100 48',
    [20, 8],
    [100, 48],
  ),
  select: drawing('M20 14h56v28H20zM67 25l6 26 6-9 13-2z', 'M10 6h76v44H10z'),
  rectangle: drawing(region, 'M20 8l80 40', [20, 8], [100, 48]),
  ellipse:
    '<ellipse cx="60" cy="28" rx="40" ry="20"/><path class="guide" d="' +
    region +
    '"/>' +
    marks([20, 8], [100, 48]),
  circle: drawing(
    'M38 28a22 22 0 1 0 44 0a22 22 0 1 0-44 0',
    'M60 28h22',
    [60, 28],
    [82, 28],
  ),
  polygon: drawing(
    'M35 28L47 6h26l12 22-12 22H47z',
    'M60 28h25',
    [60, 28],
    [85, 28],
  ),
  star: drawing(
    'M60 4l7 16 18 1-14 12 5 18-16-10-16 10 5-18-14-12 18-1z',
    'M60 28V4',
    [60, 28],
    [60, 4],
  ),
  line: drawing('M18 42L102 14', '', [18, 42], [102, 14]),
  polyline: drawing(
    'M10 42L38 14l32 28 40-28',
    '',
    [10, 42],
    [38, 14],
    [70, 42],
    [110, 14],
  ),
  spline: drawing(
    'M10 42Q24 0 38 14T70 42Q90 56 110 14',
    '',
    [10, 42],
    [38, 14],
    [70, 42],
    [110, 14],
  ),
  freehand: drawing(
    'M6 38Q30-8 40 14T30 37Q10 38 53 22T79 35T114 12',
    '',
    [6, 38],
    [114, 12],
  ),
  'arc-centre': drawing(
    'M20 48a40 40 0 0 1 80 0',
    'M60 48h40',
    [60, 48],
    [100, 48],
  ),
  'arc-three-point':
    drawing(arc, 'M16 42L60 9l44 33', [16, 42], [60, 9], [104, 42]) +
    '<text x="60" y="30">2</text>',
  'arc-endpoints':
    drawing(arc, 'M16 42h88M60 42V9', [16, 42], [104, 42], [60, 9]) +
    '<text x="72" y="30">3</text>',
  'click-contour': drawing(
    'M10 6H76V50H10ZM18 14H68V42H18ZM65 23l6 26 6-9 13-2Z',
  ),
  'node-edit': drawing(
    'M12 45Q60-28 108 45',
    'M12 45L36 9M108 45L84 9',
    [12, 45],
    [36, 9],
    [84, 9],
    [108, 45],
  ),
  text: '<text x="56" y="38" style="font-size:30px">Aa</text><path class="accent" d="M80 9v36"/>',
  'insert-image': drawing(
    region +
      'M20 42l20-18 15 12 21-15 24 20M55 18a5 5 0 1 0 10 0a5 5 0 1 0-10 0',
  ),
  'raster-to-vector':
    '<path fill="currentColor" d="M7 44V31h8V18h9V9h9v9h9v13h8v13z"/>' +
    drawing('M68 44L90 9l22 35z', '', [68, 44], [90, 9], [112, 44]),
  'fill-colour': '<path class="solid" d="' + region + '"/>',
  'fill-pattern': drawing(
    region + 'M20 28L40 8M20 48L60 8M40 48L80 8M60 48L100 8M80 48L100 28',
  ),
  'fill-gradient': drawing('M12 28h96m-8-8 8 8-8 8'),
  'line-delete': drawing('M20 8v40h80V8', 'M20 8h80'),
  dissect: drawing(
    'M40 6v44M80 6v44M6 28h34m40 0h34',
    'M40 28h40',
    [40, 28],
    [80, 28],
  ),
  'delete-fill':
    '<path class="solid" d="M6 12h38v32H6z"/>' +
    drawing('M50 28h20m-6-6 6 6-6 6M76 12h38v32H76z'),
  'generator-hinge': drawing(
    region +
      'M26 15h42m6 0h20M26 22h20m6 0h42M26 29h42m6 0h20M26 36h20m6 0h42M26 43h42m6 0h20',
  ),
  'generator-gear': drawing(
    'M53 5h14v7l6 3 6-4 7 12-7 4v5l7 4-7 11-6-4-6 3v6H53v-6l-6-3-6 4-7-11 7-4v-5l-7-4 7-12 6 4 6-3zM53 28a7 7 0 1 0 14 0a7 7 0 1 0-14 0',
  ),
  'generator-kerf': drawing(
    region + 'M28 14h64v28H28zM44 14v28M60 14v28M76 14v28',
  ),
  'generator-compartment': drawing(
    sampleBox + 'M40 11l38 13M43 24l34-13M62 18v11',
  ),
  'generator-sliding': drawing(
    sampleBox + 'M34 20l34-12M42 23l34-12M55 27l34-12',
  ),
  'generator-clock': drawing(
    'M38 28a22 22 0 1 0 44 0a22 22 0 1 0-44 0M60 10v5M60 41v5M42 28h5M73 28h5M58 28h4',
  ),
  'generator-jigsaw': drawing(
    region +
      'M60 8v6c0 6 10-4 10 4s-10-2-10 5v25M20 28h14c8 0-4 9 5 9s-3-9 6-9h55',
  ),
  'generator-voronoi': drawing(
    region +
      'M25 14h28l-7 16-21 8zM57 14h35L72 32l-22-2zM28 43l20-9 22 2 4 7zM95 17v26H79l-4-9z',
  ),
  'generator-thickness': drawing(
    'M14 44V12h10v18h5V12h10v18h7V12h10v18h9V12h10v18h11V12h10v32z',
  ),
  'generator-qr': drawing(
    'M38 6h16v16H38zM66 6h16v16H66zM38 34h16v16H38zM44 12h4v4h-4zM72 12h4v4h-4zM44 40h4v4h-4zM60 6v22H38M60 50V34h14v16h8V28H70',
  ),
  'generator-box': drawing(sampleBox, 'M24 39l34-12 38 12M58 27V5'),
};

/** Build a decorative example beside its equivalent written explanation. */
export function stepExample(
  subject: string | ToolDefinition,
  path?: string,
): SVGSVGElement | undefined {
  const source =
    typeof subject === 'string'
      ? path && drawing(path)
      : toolExamples[subject.id];
  if (!source) return;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 120 56');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('help-example');
  // Static local paths only. Search text is never parsed as SVG.
  svg.innerHTML = source;
  return svg;
}

const angles = [0, 45, 90, 135, 180, 225, 270, 315];

/** Include sample labels in the same search index as the tool instructions. */
export function sampleNames(id: ToolDefinition['id']): string[] {
  if (id === 'fill-pattern')
    return FILL_PATTERN_OPTIONS.map((option) => option.label);
  if (id === 'fill-gradient')
    return [...angles.map((angle) => `Linear ${angle}°`), 'Radial'];
  return [];
}

/** Render the same two-stop fill at any angle without changing the current tool. */
function gradientPaint(id: string, angle?: number): SVGGradientElement {
  return createFillGradientSvg(
    id,
    {
      color: '#164db0',
      gradient: {
        kind: angle === undefined ? 'radial' : 'linear',
        angle: angle ?? 0,
        endColor: '#ffe193',
      },
    },
    { x: 0, y: 0, width: 40, height: 20 },
  );
}

/** Provide an isolated example for directions between the fixed swatches. */
function angleExample(): HTMLLabelElement {
  const label = document.createElement('label');
  label.className = 'help-angle';
  const slider = document.createElement('input');
  slider.type = 'range';
  slider.min = '0';
  slider.max = '359';
  slider.value = '0';
  slider.setAttribute('aria-label', 'Try a gradient angle');
  const degrees = document.createElement('span');
  const preview = document.createElement('span');
  preview.setAttribute('aria-hidden', 'true');
  /** CSS angles start pointing up, while the editor starts to the right. */
  function update(): void {
    const angle = slider.valueAsNumber;
    degrees.textContent = 'Try an angle · ' + angle + '°';
    slider.setAttribute('aria-valuetext', angle + ' degrees');
    preview.style.backgroundImage =
      'linear-gradient(' + (angle + 90) + 'deg, #164db0, #ffe193)';
  }
  slider.addEventListener('input', update);
  update();
  label.append(degrees, slider, preview);
  return label;
}

/** Render each sample in its own SVG with a unique paint ID across project tabs. */
export function addSamples(
  container: HTMLElement,
  id: ToolDefinition['id'],
): void {
  const labels = sampleNames(id);
  if (!labels.length) return;
  const gallery = document.createElement('div');
  gallery.className = 'help-samples';
  labels.forEach((label, index) => {
    const item = document.createElement('div');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 40 20');
    svg.setAttribute('aria-hidden', 'true');
    const paintId = 'help-' + crypto.randomUUID();
    const angle = angles[index];
    const paint =
      id === 'fill-pattern'
        ? createFillPatternSvg(
            paintId,
            {
              kind: FILL_PATTERN_OPTIONS[index].kind,
              spacing: 3,
              angle: index < 2 ? 35 : 0,
              width: 0.38,
            },
            'currentColor',
            0,
            0,
          )
        : gradientPaint(paintId, angle);
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('width', '40');
    rect.setAttribute('height', '20');
    rect.setAttribute('fill', `url(#${paintId})`);
    svg.append(paint, rect);
    item.append(svg, label);
    gallery.append(item);
  });
  container.append(gallery);
  if (id === 'fill-gradient') container.append(angleExample());
}

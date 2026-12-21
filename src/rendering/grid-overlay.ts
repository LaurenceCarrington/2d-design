// Renders the chosen grid behind artwork in document millimetres.
import type { GuideSettings } from '../app/guide-settings';
import type { GridSettings } from '../app/grid-settings';
import type { Viewport } from './viewport';
import { gridTile } from '../geometry/grid-geometry';

const NS = 'http://www.w3.org/2000/svg';
let nextId = 0;

/** Creates one namespaced SVG element with its attributes. */
function element<K extends keyof SVGElementTagNameMap>(
  name: K,
  attributes: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attributes))
    node.setAttribute(key, String(value));
  return node;
}

/** Creates a reusable grid overlay with constant document-space pattern coordinates. */
export function createGridOverlay(): {
  element: SVGGElement;
  update(
    settings: GridSettings,
    guides: GuideSettings,
    viewport: Viewport,
    width: number,
    height: number,
  ): void;
} {
  const group = element('g', {
    class: 'canvas-grid',
    'aria-hidden': 'true',
    'pointer-events': 'none',
  });
  const id = `square-grid-${++nextId}`;
  /** Refreshes the visible extent and pixel-sized strokes without changing grid spacing. */
  function update(
    settings: GridSettings,
    guides: GuideSettings,
    viewport: Viewport,
    width: number,
    height: number,
  ): void {
    group.replaceChildren();
    if (settings.appearance === 'none' || width <= 0 || height <= 0) return;
    const defs = element('defs', {});
    // Limit both grid fills in document space without moving the pattern origin.
    const extent = guides.visible
      ? { x: 0, y: 0, width: guides.width, height: guides.height }
      : {
          x: viewport.originX,
          y: viewport.originY,
          width: width / viewport.scale,
          height: height / viewport.scale,
        };
    /** Builds one minor or major tile anchored to document origin (0, 0). */
    function addTile(level: 'minor' | 'major', spacing: number): void {
      const key = `${id}-${level}`;
      const tile = gridTile(settings.appearance, spacing);
      const pattern = element('pattern', {
        id: key,
        'data-grid-level': level,
        patternUnits: 'userSpaceOnUse',
        x: 0,
        y: 0,
        width: tile.width,
        height: tile.height,
      });
      if (settings.appearance === 'dots') {
        const radius = (level === 'major' ? 1.3 : 0.8) / viewport.scale;
        for (const [cx, cy] of [
          [0, 0],
          [spacing, 0],
          [0, spacing],
          [spacing, spacing],
        ])
          pattern.append(
            element('circle', {
              cx,
              cy,
              r: radius,
              fill:
                level === 'major'
                  ? 'var(--grid-dot-major)'
                  : 'var(--grid-dot-minor)',
            }),
          );
      } else if (settings.appearance === 'crosses') {
        const radius = (level === 'major' ? 3 : 2) / viewport.scale;
        const path = [
          [0, 0],
          [spacing, 0],
          [0, spacing],
          [spacing, spacing],
        ]
          .map(
            ([x, y]) =>
              `M ${x - radius} ${y} H ${x + radius} M ${x} ${y - radius} V ${y + radius}`,
          )
          .join(' ');
        pattern.append(
          element('path', {
            d: path,
            fill: 'none',
            stroke:
              level === 'major'
                ? 'var(--grid-line-major)'
                : 'var(--grid-line-minor)',
            'stroke-width': (level === 'major' ? 1 : 0.7) / viewport.scale,
          }),
        );
      } else if (settings.appearance === 'hexagonal' && level === 'major') {
        // Major markers are actual minor-grid vertices even when the interval is not a multiple of three.
        const radius = 1.3 / viewport.scale;
        for (const [cx, cy] of [
          [0, 0],
          [tile.width, 0],
          [0, tile.height],
          [tile.width, tile.height],
          ...(settings.majorInterval === 1
            ? [
                [settings.spacing, 0],
                [settings.spacing, tile.height],
                [1.5 * settings.spacing, tile.height / 2],
                [2.5 * settings.spacing, tile.height / 2],
              ]
            : []),
        ])
          pattern.append(
            element('circle', {
              cx,
              cy,
              r: radius,
              fill: 'var(--grid-dot-major)',
            }),
          );
      } else {
        const path = tile.path;
        pattern.append(
          element('path', {
            d: path,
            fill: 'none',
            stroke:
              level === 'major'
                ? 'var(--grid-line-major)'
                : 'var(--grid-line-minor)',
            'stroke-width': (level === 'major' ? 1 : 0.7) / viewport.scale,
          }),
        );
      }
      defs.append(pattern);
      group.append(element('rect', { ...extent, fill: `url(#${key})` }));
    }
    group.append(defs);
    addTile('minor', settings.spacing);
    addTile('major', settings.spacing * settings.majorInterval);
  }
  return { element: group, update };
}

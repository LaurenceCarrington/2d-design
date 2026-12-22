// Temporary measurement graphics. Compute values in mm and size the overlay in CSS pixels.
import type { MeasurementMode } from '../app/tool-state';
import { worldToScreen, type Viewport, type WorldPoint } from './viewport';

const ns = 'http://www.w3.org/2000/svg';
const number = new Intl.NumberFormat('en-GB', {
  maximumFractionDigits: 3,
  useGrouping: false,
});

/** Redraw the current reading without inserting any document objects. */
export function createMeasurementOverlay(svg: SVGSVGElement) {
  const group = document.createElementNS(ns, 'g');
  group.classList.add('measurement-overlay');
  group.setAttribute('pointer-events', 'none');
  const guide = document.createElementNS(ns, 'path');
  guide.setAttribute('stroke-dasharray', '4 4');
  const line = document.createElementNS(ns, 'path');
  const dots = document.createElementNS(ns, 'g');
  const badge = document.createElementNS(ns, 'g');
  const background = document.createElementNS(ns, 'rect');
  background.setAttribute('rx', '7');
  const label = document.createElementNS(ns, 'text');
  label.setAttribute('text-anchor', 'middle');
  label.setAttribute('dominant-baseline', 'central');
  badge.append(background, label);
  group.append(guide, line, dots, badge);
  svg.append(group);

  function clear() {
    group.setAttribute('display', 'none');
    label.textContent = '';
  }
  clear();

  function render(mode: MeasurementMode, points: WorldPoint[], view: Viewport) {
    if (!points.length) return clear();
    group.removeAttribute('display');
    group.setAttribute(
      'transform',
      `translate(${view.originX} ${view.originY}) scale(${1 / view.scale})`,
    );
    const screen = points.map((point) => worldToScreen(point, view));
    dots.replaceChildren();
    for (const point of screen) {
      const dot = document.createElementNS(ns, 'circle');
      dot.setAttribute('cx', String(point.x));
      dot.setAttribute('cy', String(point.y));
      dot.setAttribute('r', '3.5');
      dots.append(dot);
    }
    const [a, b, c] = screen;
    guide.removeAttribute('d');
    line.removeAttribute('d');
    badge.setAttribute('display', 'none');
    label.textContent = '';
    if (!b) return;
    const dx = points[1].x - points[0].x,
      dy = points[1].y - points[0].y;
    const length = Math.hypot(dx, dy);
    let value = number.format(length) + ' mm';
    let x = (a.x + b.x) / 2,
      y = (a.y + b.y) / 2 - 24;
    const start = `M${a.x} ${a.y}`;
    const segment = start + `L${b.x} ${b.y}`;
    let path = segment;
    if (mode === 'measure-horizontal') {
      path = start + `H${b.x}`;
      guide.setAttribute('d', `M${b.x} ${a.y}V${b.y}`);
      value = number.format(Math.abs(dx)) + ' mm';
      y = a.y - 24;
    } else if (mode === 'measure-vertical') {
      path = start + `V${b.y}`;
      guide.setAttribute('d', `M${a.x} ${b.y}H${b.x}`);
      value = number.format(Math.abs(dy)) + ' mm';
      x = a.x;
      y = (a.y + b.y) / 2;
    } else if (mode === 'measure-area') {
      path = start + `H${b.x}V${b.y}H${a.x}Z`;
      value = number.format(Math.abs(dx * dy)) + ' mm²';
      y = (a.y + b.y) / 2;
    } else if (mode === 'measure-radius' || mode === 'measure-diameter') {
      const radius = mode === 'measure-radius';
      const centre = radius ? a : { x, y: (a.y + b.y) / 2 };
      const r = (length * view.scale) / (radius ? 1 : 2);
      guide.setAttribute(
        'd',
        `M${centre.x - r} ${centre.y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`,
      );
      value = (radius ? 'R ' : 'Ø ') + value;
    } else if (mode === 'measure-angle') {
      line.setAttribute('d', segment);
      if (!c || !length || (b.x === c.x && b.y === c.y)) return;
      const first = Math.atan2(a.y - b.y, a.x - b.x);
      const last = Math.atan2(c.y - b.y, c.x - b.x);
      // Wrap around the ±180° seam and mark the smaller included angle.
      const angle = Math.atan2(Math.sin(last - first), Math.cos(last - first));
      const r = Math.min(
        32,
        (length * view.scale) / 2,
        Math.hypot(c.x - b.x, c.y - b.y) / 2,
      );
      path =
        segment +
        `L${c.x} ${c.y}M${b.x + r * Math.cos(first)} ${b.y + r * Math.sin(first)}A${r} ${r} 0 0 ${angle > 0 ? 1 : 0} ${b.x + r * Math.cos(last)} ${b.y + r * Math.sin(last)}`;
      x = b.x + (r + 38) * Math.cos(first + angle / 2);
      y = b.y + (r + 38) * Math.sin(first + angle / 2);
      value = number.format((Math.abs(angle) * 180) / Math.PI) + '°';
    }
    line.setAttribute('d', path);
    line.style.fill =
      mode === 'measure-area' ? 'var(--selection-color)' : 'none';
    badge.removeAttribute('display');
    label.textContent = value;
    const halfWidth = Math.ceil(label.getComputedTextLength() / 2) + 10;
    const halfHeight = Math.ceil(label.getBBox().height / 2) + 6;
    background.setAttribute('x', String(-halfWidth));
    background.setAttribute('y', String(-halfHeight));
    background.setAttribute('width', String(2 * halfWidth));
    background.setAttribute('height', String(2 * halfHeight));
    if (
      mode === 'measure-vertical' ||
      (mode !== 'measure-angle' &&
        mode !== 'measure-area' &&
        Math.abs(b.x - a.x) < halfWidth &&
        mode !== 'measure-horizontal')
    )
      x += halfWidth + 10;
    x = Math.max(halfWidth + 4, Math.min(svg.clientWidth - halfWidth - 4, x));
    y = Math.max(
      halfHeight + 4,
      Math.min(svg.clientHeight - halfHeight - 4, y),
    );
    badge.setAttribute('transform', `translate(${x} ${y})`);
  }
  return { clear, render };
}

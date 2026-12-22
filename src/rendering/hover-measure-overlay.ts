import {
  objectsInPaintOrder,
  type DesignDocument,
  type RectangleObject,
} from '../document/document';
import { hoverHit, type HoverHit } from '../geometry/hover-measure';
import { DEFAULT_STROKE } from '../document/stroke-style';
import { createShapeSvg } from './shape-svg';
import { screenToWorld, worldToScreen, type Viewport } from './viewport';

const ns = 'http://www.w3.org/2000/svg';
const number = new Intl.NumberFormat('en-GB', {
  maximumFractionDigits: 3,
  useGrouping: false,
});
const mm = (value: number) => number.format(value) + ' mm';
const angle = (value: number) => number.format(value) + '°';

function readings({ measurement: m, edge }: HoverHit) {
  const rows: [string, string][] = [];
  const { shape } = m;
  if (edge) {
    const points = edge.points;
    const a = points[0],
      b = points[points.length - 1];
    if (m.sweep === undefined)
      rows.push([
        m.radius === undefined ? 'Length' : 'Circumference',
        mm(edge.length),
      ]);
    if (points.length === 2) {
      const dx = b.x - a.x,
        dy = b.y - a.y;
      rows.push(
        ['Horizontal', mm(Math.abs(dx))],
        ['Vertical', mm(Math.abs(dy))],
        ['Angle', angle(((Math.atan2(dy, dx) * 180) / Math.PI + 180) % 180)],
      );
    }
    if (shape.type !== 'fill-region')
      rows.push(['Line width', mm((shape.stroke ?? DEFAULT_STROKE).width)]);
    if (m.edges.length > 1)
      rows.push([
        m.area === undefined ? 'Total length' : 'Perimeter',
        mm(m.length),
      ]);
  }
  if (
    !edge ||
    shape.type === 'circle' ||
    shape.type === 'ellipse' ||
    shape.type === 'arc'
  ) {
    rows.push(['Width', mm(m.width)], ['Height', mm(m.height)]);
    if (m.radius !== undefined)
      rows.push(['Radius', mm(m.radius)], ['Diameter', mm(2 * m.radius)]);
    if (m.sweep !== undefined)
      rows.push(
        ['Sweep', angle(m.sweep)],
        ['Arc length', mm(m.edges[0].length)],
        [
          'Chord',
          mm(
            Math.hypot(
              m.edges[0].points[0].x - m.edges[0].points.at(-1)!.x,
              m.edges[0].points[0].y - m.edges[0].points.at(-1)!.y,
            ),
          ),
        ],
      );
    if (m.area !== undefined) {
      rows.push(['Area', number.format(m.area) + ' mm²']);
      if (!edge)
        rows.push([
          m.radius !== undefined && !m.sweep ? 'Circumference' : 'Perimeter',
          mm(m.length),
        ]);
    }
    if (shape.rotation) rows.push(['Rotation', angle(shape.rotation)]);
  }
  if (!edge && m.corners.length) {
    const counts = new Map<string, number>();
    for (const c of m.corners) {
      const key = angle(c.degrees);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    rows.push(['Corners', String(m.corners.length)]);
    if (counts.size <= 5)
      for (const [label, count] of counts)
        rows.push([
          'Interior angle',
          count > 1 ? count + ' × ' + label : label,
        ]);
  }
  return rows;
}

/** Read-only feedback is separate from selectable and exported artwork. */
export function createHoverMeasureOverlay(
  svg: SVGSVGElement,
  design: DesignDocument,
  signal: AbortSignal,
) {
  const group = document.createElementNS(ns, 'g');
  group.classList.add('hover-measure-highlight');
  group.setAttribute('pointer-events', 'none');
  svg.append(group);
  const card = document.createElement('div');
  card.className = 'hover-measure-card';
  card.setAttribute('role', 'status');
  card.hidden = true;
  document.body.append(card);
  let current: HoverHit | undefined;
  let pointer: Pick<PointerEvent, 'clientX' | 'clientY'> | undefined;
  let objects: RectangleObject[] | undefined;
  function clear() {
    pointer = undefined;
    if (!current) return;
    current = undefined;
    group.replaceChildren();
    card.hidden = true;
  }
  const unsubscribe = design.subscribe(() => {
    objects = undefined;
    clear();
  });
  signal.addEventListener(
    'abort',
    () => {
      unsubscribe();
      card.remove();
      group.remove();
    },
    { once: true },
  );
  function draw(hit: HoverHit, view: Viewport) {
    const { measurement: m, edge } = hit;
    const highlight = edge
      ? document.createElementNS(ns, 'polyline')
      : createShapeSvg(m.shape);
    if (edge)
      highlight.setAttribute(
        'points',
        edge.points.map((p) => p.x + ',' + p.y).join(' '),
      );
    highlight.setAttribute('vector-effect', 'non-scaling-stroke');
    highlight.setAttribute('fill-rule', 'evenodd');
    highlight.setAttribute('fill', edge ? 'none' : '#2684ff');
    highlight.setAttribute('fill-opacity', '0.14');
    highlight.setAttribute('stroke', '#1677ff');
    highlight.setAttribute(
      'stroke-width',
      String(
        Math.max(edge ? 3 : 2, (m.shape.stroke?.width ?? 0) * view.scale + 1),
      ),
    );
    highlight.setAttribute('stroke-linejoin', 'round');
    highlight.setAttribute('stroke-linecap', 'round');
    group.replaceChildren(highlight);
    if (!edge) {
      const labels = document.createElementNS(ns, 'g');
      labels.setAttribute(
        'transform',
        `translate(${view.originX} ${view.originY}) scale(${1 / view.scale})`,
      );
      const placed: { x: number; y: number }[] = [];
      for (const corner of m.corners) {
        const point = worldToScreen(corner.point, view);
        if (
          point.x < 0 ||
          point.y < 0 ||
          point.x > window.innerWidth ||
          point.y > window.innerHeight
        )
          continue;
        if (
          placed.some(
            (p) => Math.abs(p.x - point.x) < 64 && Math.abs(p.y - point.y) < 22,
          )
        )
          continue;
        placed.push(point);
        const text = document.createElementNS(ns, 'text');
        text.setAttribute('x', String(point.x));
        text.setAttribute(
          'y',
          String(
            point.y < 24 ||
              (corner.point.y > m.shape.y + m.shape.height / 2 &&
                point.y < window.innerHeight - 25)
              ? point.y + 20
              : point.y - 9,
          ),
        );
        text.textContent = angle(corner.degrees);
        labels.append(text);
      }
      group.append(labels);
    }
    const title = document.createElement('strong');
    title.textContent = edge && m.edges.length > 1 ? 'Edge' : m.shape.name;
    const list = document.createElement('dl');
    for (const [label, value] of readings(hit)) {
      const dt = document.createElement('dt'),
        dd = document.createElement('dd');
      dt.textContent = label;
      dd.textContent = value;
      list.append(dt, dd);
    }
    card.replaceChildren(title, list);
    card.hidden = false;
  }

  function show(
    event: Pick<PointerEvent, 'clientX' | 'clientY'>,
    view: Viewport,
  ) {
    pointer = event;
    const bounds = svg.getBoundingClientRect();
    const point = screenToWorld(
      { x: event.clientX - bounds.left, y: event.clientY - bounds.top },
      view,
    );
    if (!objects) {
      const visible = new Set(
        design.layers.filter((l) => l.visible !== false).map((l) => l.id),
      );
      objects = objectsInPaintOrder(design).filter((o) =>
        visible.has(o.layerId),
      );
    }
    const hit = hoverHit(objects, point, view.scale);
    if (!hit) return clear();
    if (current?.measurement !== hit.measurement || current.edge !== hit.edge) {
      current = hit;
      draw(hit, view);
    }
    const { clientX: x, clientY: y } = event;
    const w = card.offsetWidth,
      h = card.offsetHeight;
    let left = x + w + 28 < window.innerWidth ? x + 18 : x - w - 18;
    let top = y + h + 28 < window.innerHeight ? y + 16 : y - h - 16;
    // Prefer a stable position clear of the highlighted outline and its angle labels.
    const box = group.getBoundingClientRect();
    if (box.right + w + 36 < window.innerWidth || box.left > w + 36) {
      left =
        box.right + w + 36 < window.innerWidth
          ? box.right + 18
          : box.left - w - 18;
      top = box.top + (box.height - h) / 2;
    } else if (box.bottom + h + 36 < window.innerHeight || box.top > h + 36) {
      left = box.left + (box.width - w) / 2;
      top =
        box.bottom + h + 36 < window.innerHeight
          ? box.bottom + 18
          : box.top - h - 18;
    }
    card.style.left =
      Math.max(8, Math.min(window.innerWidth - w - 8, left)) + 'px';
    card.style.top =
      Math.max(8, Math.min(window.innerHeight - h - 8, top)) + 'px';
  }
  function refresh(view: Viewport) {
    if (!pointer) return;
    const position = pointer;
    clear();
    show(position, view);
  }
  return { show, clear, refresh };
}

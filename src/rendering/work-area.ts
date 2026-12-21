// Visual work area in SVG document coordinates. No artwork or hit targets are created.
import type { GuideSettingsState } from '../app/guide-settings';
import type { CanvasNavigation } from './navigation';

/** Keep the outline above artwork and below drawing handles, regardless of zoom. */
export function attachWorkArea(
  svg: SVGSVGElement,
  navigation: CanvasNavigation,
  guides: GuideSettingsState,
  signal: AbortSignal,
) {
  const ns = 'http://www.w3.org/2000/svg';
  const group = document.createElementNS(ns, 'g');
  group.classList.add('work-area-guide');
  group.setAttribute('aria-hidden', 'true');
  group.setAttribute('pointer-events', 'none');
  const shade = document.createElementNS(ns, 'path');
  shade.setAttribute('fill-rule', 'evenodd');
  shade.setAttribute('fill', 'var(--ui-text)');
  shade.setAttribute('fill-opacity', '0.07');
  const outline = document.createElementNS(ns, 'rect');
  outline.setAttribute('fill', 'none');
  outline.setAttribute('stroke', 'var(--selection-color)');
  outline.setAttribute('stroke-width', '1.5');
  outline.setAttribute('stroke-dasharray', '7 4');
  outline.setAttribute('vector-effect', 'non-scaling-stroke');
  const label = document.createElementNS(ns, 'text');
  label.setAttribute('fill', 'var(--ui-text)');
  label.style.font = 'var(--font-value)';
  label.setAttribute('text-anchor', 'middle');
  group.append(shade, outline, label);

  /** Cover the viewport even if the entire work area is off screen. */
  function updateView() {
    const { visible, width, height } = guides.get();
    if (!visible) return;
    const view = svg.viewBox.baseVal;
    const left = Math.min(0, view.x),
      top = Math.min(0, view.y);
    const right = Math.max(width, view.x + view.width),
      bottom = Math.max(height, view.y + view.height);
    shade.setAttribute(
      'd',
      `M${left} ${top}H${right}V${bottom}H${left}Z M0 0H${width}V${height}H0Z`,
    );
    const { scale } = navigation.getViewport();
    label.setAttribute(
      'transform',
      `translate(${width / 2} ${-10 / scale}) scale(${1 / scale})`,
    );
  }

  function refresh() {
    const { visible, width, height } = guides.get();
    group.style.display = visible ? '' : 'none';
    outline.setAttribute('width', String(width));
    outline.setAttribute('height', String(height));
    label.textContent = `${width} × ${height} mm`;
    navigation.setWorkArea(visible ? { width, height } : undefined);
  }
  svg.append(group);
  signal.addEventListener('abort', navigation.subscribe(updateView), {
    once: true,
  });
  guides.subscribe(refresh, signal);
  refresh();
}

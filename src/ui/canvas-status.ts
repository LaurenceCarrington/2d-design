// Presents the active tool and viewport zoom as lightweight canvas overlays.
import type { ToolState } from '../app/tool-state';
import type { CanvasNavigation } from '../rendering/navigation';
import { BASE_VIEWPORT_SCALE, MAX_VIEWPORT_SCALE } from '../rendering/viewport';
import { createIcon } from './icons/icon';
import { TOOL_CATALOG } from './tool-catalog';

/** Creates status overlays tied to one document's tool and viewport state. */
export function createCanvasStatus(
  tools: ToolState,
  navigation: CanvasNavigation,
  signal: AbortSignal,
): DocumentFragment {
  const contents = document.createDocumentFragment();
  const toolStatus = document.createElement('div');
  toolStatus.className = 'canvas-tool-status';
  toolStatus.setAttribute('role', 'status');
  const icon = document.createElement('span');
  icon.className = 'canvas-tool-icon';
  const name = document.createElement('span');
  name.className = 'canvas-tool-name';
  const hint = document.createElement('span');
  hint.className = 'canvas-tool-hint';
  toolStatus.append(icon, name, hint);

  /** Reflects the active tool without inventing a tool when none is selected. */
  function updateTool(): void {
    const active = tools.getActive();
    const tool = active ? TOOL_CATALOG[active] : undefined;
    icon.replaceChildren(
      ...(tool ? [createIcon(tool.icon, { size: 16 })] : []),
    );
    name.textContent = tool?.label ?? 'No tool selected';
    hint.textContent = tool?.hint ?? '';
  }
  updateTool();
  const unsubscribeTool = tools.subscribe(updateTool);
  signal.addEventListener('abort', unsubscribeTool, { once: true });

  const zoom = document.createElement('div');
  zoom.className = 'canvas-zoom';
  zoom.setAttribute('role', 'group');
  zoom.setAttribute('aria-label', 'Canvas zoom');
  /** Creates a keyboard-accessible zoom action displayed as a text symbol. */
  function button(
    label: string,
    symbol: string,
    factor: number,
  ): HTMLButtonElement {
    const result = document.createElement('button');
    result.type = 'button';
    result.className = 'canvas-zoom-button';
    result.title = label;
    result.setAttribute('aria-label', label);
    result.textContent = symbol;
    result.addEventListener('click', () => navigation.zoomBy(factor), {
      signal,
    });
    return result;
  }
  const zoomOut = button('Zoom out', '−', 1 / 1.25);
  const zoomIn = button('Zoom in', '+', 1.25);
  const percentage = document.createElement('button');
  percentage.type = 'button';
  percentage.className = 'canvas-zoom-button canvas-zoom-value';
  percentage.title = 'Double-click to reset zoom to 100%';
  percentage.addEventListener(
    'dblclick',
    () => navigation.zoomTo(BASE_VIEWPORT_SCALE),
    {
      signal,
    },
  );
  // Keyboard and assistive technology activation produce a click with no pointer count.
  percentage.addEventListener(
    'click',
    (event) => {
      if (event.detail === 0) navigation.zoomTo(BASE_VIEWPORT_SCALE);
    },
    { signal },
  );
  zoom.append(zoomOut, percentage, zoomIn);

  /** Keeps the displayed percentage and limits in sync with every viewport change. */
  function updateZoom(): void {
    const { scale } = navigation.getViewport();
    percentage.textContent = `${Number(((scale / BASE_VIEWPORT_SCALE) * 100).toFixed(scale < 0.1 ? 2 : 0))}%`;
    percentage.setAttribute(
      'aria-label',
      `Reset zoom to 100%, current zoom ${percentage.textContent}`,
    );
    zoomOut.disabled = scale <= navigation.getMinimumScale();
    zoomIn.disabled = scale >= MAX_VIEWPORT_SCALE;
  }
  updateZoom();
  const unsubscribeZoom = navigation.subscribe(updateZoom);
  signal.addEventListener('abort', unsubscribeZoom, { once: true });
  contents.append(toolStatus, zoom);
  return contents;
}

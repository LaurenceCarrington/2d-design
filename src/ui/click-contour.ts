import type { MainModule } from 'clipper2-wasm/dist/clipper2z';
import type { KeyboardControls } from '../app/keyboard-controls';
import type { ToolState } from '../app/tool-state';
import {
  objectsInPaintOrder,
  type DesignDocument,
  type RectangleObject,
} from '../document/document';
import { contourShapes, contourTargets } from '../geometry/contour';
import { containsFillPoint } from '../geometry/fill-hit';
import {
  findShapeAtPoint,
  shapeBounds,
  shapeMayBeNear,
} from '../geometry/shape-geometry';
import { createShapeSvg } from '../rendering/shape-svg';
import { screenToWorld, type WorldPoint } from '../rendering/viewport';
import type { Workspace } from '../rendering/workspace';
import { contourControls, contourFields } from './contour-controls';
import { createFillPanel } from './fill-panel';

/** Prefer an explicit edge over a containing object, then the smallest enclosing frame. */
function targetAt(
  objects: RectangleObject[],
  point: WorldPoint,
  scale: number,
) {
  let target: RectangleObject | undefined;
  let smallest = Infinity;
  for (let i = objects.length - 1; i >= 0; i--) {
    const item = objects[i];
    const tolerance = 4 / scale + (item.stroke?.width ?? 0) / 2;
    if (!shapeMayBeNear(item, point, tolerance)) continue;
    if (item.type !== 'image' && findShapeAtPoint([item], point, tolerance))
      return item;
    const inside =
      item.type === 'image'
        ? findShapeAtPoint([item], point, tolerance)
        : containsFillPoint(item, point);
    if (!inside) continue;
    const bounds = shapeBounds(item);
    const area = bounds.width * bounds.height;
    if (area < smallest) {
      smallest = area;
      target = item;
    }
  }
  return target;
}

/** One persistent non-modal panel per document. Each click commits the preview in one transaction. */
export function createClickContour(
  design: DesignDocument,
  workspace: Workspace,
  tools: ToolState,
  keyboard: KeyboardControls,
  signal: AbortSignal,
) {
  const active = () => tools.getActive() === 'click-contour';
  const panel = createFillPanel('Contour', signal, () => {
    if (active()) tools.setActive('select');
  });
  const title = document.createElement('span');
  title.textContent = 'Contour';
  panel.header.prepend(title);
  const form = document.createElement('form');
  form.className = 'click-contour-controls';
  form.innerHTML =
    contourFields() + '<p class="export-error" role="alert" hidden></p>';
  panel.content.append(form);
  const controls = contourControls(form);
  controls.updateSlider();
  const error = form.querySelector('p')!;
  const svg = workspace.element;
  const preview = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  preview.classList.add('click-contour-preview');
  preview.setAttribute('pointer-events', 'none');
  svg.append(preview);
  let engine: MainModule | undefined;
  let loading: Promise<MainModule> | undefined;
  let candidates: RectangleObject[] | undefined;
  let source: RectangleObject | undefined;
  let outlines: RectangleObject[] = [];
  let generation = 0;
  function clear() {
    source = undefined;
    outlines = [];
    preview.replaceChildren();
    error.hidden = true;
  }
  function fail(reason: unknown) {
    error.textContent =
      reason instanceof Error
        ? reason.message
        : 'Could not create the contour.';
    error.hidden = false;
  }
  function render() {
    preview.replaceChildren();
    outlines = [];
    error.hidden = true;
    if (!controls.distance.validity.valid) {
      fail(new Error('Enter an offset of at least 0.001 mm.'));
      return;
    }
    if (!source || !engine) return;
    try {
      const { delta, round, smoothing } = controls.read();
      outlines = contourShapes(source, delta, round, engine, smoothing);
      for (const item of outlines) {
        const line = createShapeSvg(item);
        line.setAttribute('vector-effect', 'non-scaling-stroke');
        preview.append(line);
      }
    } catch (reason) {
      fail(reason);
    }
  }
  function pick(event: PointerEvent) {
    const bounds = svg.getBoundingClientRect();
    const view = workspace.navigation.getViewport();
    const point = screenToWorld(
      { x: event.clientX - bounds.left, y: event.clientY - bounds.top },
      view,
    );
    candidates ??= contourTargets(
      objectsInPaintOrder(design).filter((item) =>
        design.canEditLayer(item.layerId),
      ),
    );
    const next = targetAt(candidates, point, view.scale);
    if (source !== next) {
      source = next;
      render();
    }
  }
  async function apply() {
    const target = source;
    if (!target || !controls.distance.validity.valid) return;
    const current = generation;
    let objects = outlines;
    try {
      // Honour the first click even when the geometry module is still downloading.
      if (!engine && loading) {
        const { delta, round, smoothing } = controls.read();
        const loaded = await loading;
        if (
          current !== generation ||
          !active() ||
          !candidates?.includes(target)
        )
          return;
        objects = contourShapes(target, delta, round, loaded, smoothing);
      }
      if (objects.length && design.canEditLayer(target.layerId))
        design.insertGeneratedArtwork({ objects, layers: [] });
    } catch (reason) {
      if (current === generation) fail(reason);
    }
  }
  form.addEventListener('submit', (e) => e.preventDefault(), { signal });
  form.addEventListener(
    'input',
    () => {
      controls.updateSlider();
      render();
    },
    { signal },
  );
  svg.addEventListener(
    'pointermove',
    (event) => {
      if (
        active() &&
        event.isPrimary &&
        !event.buttons &&
        !keyboard.isSpaceHeld()
      )
        pick(event);
    },
    { signal },
  );
  svg.addEventListener(
    'pointerdown',
    (event) => {
      if (
        !active() ||
        !event.isPrimary ||
        event.button !== 0 ||
        keyboard.isSpaceHeld()
      )
        return;
      event.preventDefault();
      svg.focus({ preventScroll: true });
      pick(event);
      void apply();
    },
    { signal },
  );
  svg.addEventListener('pointerleave', clear, { signal });
  svg.addEventListener('pointercancel', clear, { signal });
  const cleanups = [
    tools.subscribe(() => {
      if (!active()) {
        generation++;
        clear();
        panel.close();
      }
    }),
    design.subscribe(() => {
      candidates = undefined;
      clear();
    }),
    workspace.navigation.subscribe(clear),
    keyboard.onFocusLost(clear),
    keyboard.onSpaceChange((held) => {
      if (held) clear();
    }),
  ];
  signal.addEventListener(
    'abort',
    () => {
      generation++;
      cleanups.forEach((remove) => remove());
      preview.remove();
    },
    { once: true },
  );
  return {
    element: panel.element,
    close: panel.close,
    async open(anchor: HTMLElement) {
      panel.open(anchor);
      if (engine) return;
      const current = ++generation;
      try {
        loading = import('../geometry/load-clipper').then(({ loadClipper }) =>
          loadClipper(),
        );
        const loaded = await loading;
        if (current !== generation || !active()) return;
        engine = loaded;
        render();
      } catch (reason) {
        if (current === generation) fail(reason);
      }
    },
  };
}

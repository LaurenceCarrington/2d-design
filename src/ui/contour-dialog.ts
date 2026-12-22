import type { MainModule } from 'clipper2-wasm/dist/clipper2z';
import type { KeyboardControls } from '../app/keyboard-controls';
import type { RectangleObject } from '../document/document';
import { contourShapes } from '../geometry/contour';
import { selectionBounds } from '../geometry/shape-geometry';
import { createShapeSvg } from '../rendering/shape-svg';

export function createContourDialog(
  keyboard: KeyboardControls,
  apply: (
    sources: readonly RectangleObject[],
    objects: RectangleObject[],
  ) => void,
  signal: AbortSignal,
) {
  const element = document.createElement('dialog');
  element.className = 'file-dialog contour-dialog';
  element.setAttribute('aria-label', 'Contour');
  element.innerHTML = `<h2>Contour</h2>
 <form>
 <figure><svg aria-label="Contour preview" role="img"></svg><figcaption aria-live="polite"></figcaption></figure>
 <fieldset><legend>Direction</legend>
 <label><input type="radio" name="direction" value="outside" checked>Outside</label>
 <label><input type="radio" name="direction" value="inside">Inside</label></fieldset>
 <div class="export-field"><label for="contour-distance">Offset (mm)</label>
 <input id="contour-distance" type="number" min="0.001" step="any" required value="2"></div>
 <fieldset><legend>Corners</legend>
 <label><input type="radio" name="corners" value="sharp" checked>Sharp</label>
 <label><input type="radio" name="corners" value="round">Round</label></fieldset>
 <div class="preview-material-slider contour-smoothing">
 <span>Path smoothing</span><output>0%</output>
 <input type="range" aria-label="Path smoothing" min="0" max="100" step="1" value="0">
 </div>
 <p class="export-error" role="alert" hidden></p>
 <div class="export-actions"><button type="button">Cancel</button><button class="export-submit" type="submit" disabled>Create contour</button></div>
 </form>`;
  const form = element.querySelector('form')!;
  const distance = form.querySelector<HTMLInputElement>('#contour-distance')!;
  const smoothing = form.querySelector<HTMLInputElement>(
    'input[type="range"]',
  )!;
  const amount = form.querySelector('output')!;
  const svg = form.querySelector('svg')!,
    caption = form.querySelector('figcaption')!;
  const error = form.querySelector<HTMLElement>('[role="alert"]')!;
  const submit = form.querySelector<HTMLButtonElement>('.export-submit')!;
  let sources: readonly RectangleObject[];
  let shapes: RectangleObject[] = [];
  let unregister: (() => void) | undefined;
  let clipper: MainModule | undefined;
  let frame: number | undefined;
  const format = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 });
  function draw() {
    const all = [...sources, ...shapes];
    const { x, y, width, height } = selectionBounds(all);
    const pad = Math.max(width, height) * 0.08;
    svg.setAttribute(
      'viewBox',
      [x - pad, y - pad, width + 2 * pad, height + 2 * pad].join(' '),
    );
    svg.replaceChildren(
      ...all.map((item, index) => {
        const outline = createShapeSvg(item);
        if (index < sources.length) outline.classList.add('contour-original');
        outline.setAttribute('vector-effect', 'non-scaling-stroke');
        return outline;
      }),
    );
    if (!shapes.length) {
      caption.textContent = '';
    } else {
      const bounds = selectionBounds(shapes);
      caption.textContent =
        format.format(bounds.width) +
        ' × ' +
        format.format(bounds.height) +
        ' mm';
    }
  }
  function fail(reason: unknown) {
    error.textContent =
      reason instanceof Error
        ? reason.message
        : 'Could not create the contour.';
    error.hidden = false;
  }
  function updateSlider() {
    const percent = smoothing.value + '%';
    amount.value = percent;
    smoothing.style.setProperty('--slider-progress', percent);
    smoothing.setAttribute('aria-valuetext', percent);
  }
  function cancelFrame() {
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
  }
  function update() {
    cancelFrame();
    const engine = clipper;
    if (!engine) return;
    error.hidden = true;
    if (!distance.validity.valid) {
      submit.disabled = true;
      shapes = [];
      draw();
      return;
    }
    const settings = new FormData(form);
    const delta =
      distance.valueAsNumber *
      (settings.get('direction') === 'inside' ? -1 : 1);
    try {
      const round = settings.get('corners') === 'round';
      shapes = sources.flatMap((source) => {
        try {
          return contourShapes(
            source,
            delta,
            round,
            engine,
            smoothing.valueAsNumber,
          );
        } catch (reason) {
          if (sources.length === 1 || !(reason instanceof Error)) throw reason;
          throw new Error(source.name + ' — ' + reason.message);
        }
      });
      draw();
      submit.disabled = false;
    } catch (reason) {
      shapes = [];
      submit.disabled = true;
      draw();
      fail(reason);
    }
  }
  async function initialise() {
    updateSlider();
    if (clipper) return update();
    submit.disabled = true;
    error.hidden = true;
    shapes = [];
    draw();
    try {
      const { loadClipper } = await import('../geometry/load-clipper');
      clipper = await loadClipper();
      if (element.open) update();
    } catch (reason) {
      if (element.open) fail(reason);
    }
  }
  function close() {
    cancelFrame();
    unregister?.();
    unregister = undefined;
    if (element.open) element.close();
  }
  // Keep the previous complete preview on screen until the next frame is ready.
  form.addEventListener(
    'input',
    (event) => {
      if (event.target !== smoothing) return update();
      updateSlider();
      if (frame === undefined) frame = requestAnimationFrame(update);
    },
    { signal },
  );
  smoothing.addEventListener(
    'change',
    () => {
      if (frame !== undefined) update();
    },
    { signal },
  );
  form
    .querySelector('button[type="button"]')!
    .addEventListener('click', close, { signal });
  element.addEventListener(
    'cancel',
    (event) => {
      event.preventDefault();
      close();
    },
    { signal },
  );
  element.addEventListener(
    'click',
    (event) => {
      if (event.target !== element) return;
      const box = element.getBoundingClientRect();
      if (
        event.clientX < box.left ||
        event.clientX > box.right ||
        event.clientY < box.top ||
        event.clientY > box.bottom
      )
        close();
    },
    { signal },
  );
  form.addEventListener(
    'submit',
    (event) => {
      event.preventDefault();
      if (frame !== undefined) update();
      if (submit.disabled) return;
      try {
        apply(sources, shapes);
        close();
      } catch (reason) {
        fail(reason);
      }
    },
    { signal },
  );
  signal.addEventListener('abort', close, { once: true });
  return {
    element,
    open(selection: readonly RectangleObject[]) {
      if (element.open) return;
      sources = selection;
      submit.textContent =
        sources.length > 1 ? 'Create contours' : 'Create contour';
      form.reset();
      element.showModal();
      unregister = keyboard.pushEscapeOverlay({
        dismiss: close,
        ownsEditableEscape: (target) =>
          target instanceof Node && element.contains(target),
      });
      distance.focus();
      distance.select();
      void initialise();
    },
  };
}

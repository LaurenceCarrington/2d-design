// Provides a live image-tracing dialog and inserts editable paths into the document.
import uploadIcon from '@phosphor-icons/core/regular/upload-simple.svg?raw';
import eyeSlashIcon from '@phosphor-icons/core/regular/eye-slash.svg?raw';
import { createIcon } from './icons/icon';
import type { DesignDocument } from '../document/document';
import type { ToolState } from '../app/tool-state';
import type { SelectionState } from '../app/selection-state';
import type { KeyboardControls } from '../app/keyboard-controls';
import type { Workspace } from '../rendering/workspace';
import { screenToWorld } from '../rendering/viewport';
import { validateRasterImage, MAX_RASTER_PIXELS } from '../io/raster-image';
import {
  DEFAULT_TRACE_SETTINGS,
  tracedObjects,
  type TraceMode,
  type TraceResult,
  type TraceSettings,
} from '../geometry/raster-trace/trace';

/** Creates the document-owned tracing dialog and its activation action. */
export function createRasterToVectorDialog(
  design: DesignDocument,
  tools: ToolState,
  selection: SelectionState,
  workspace: Workspace,
  keyboard: KeyboardControls,
  signal: AbortSignal,
): { element: HTMLDialogElement; open(): void; close(): void } {
  const dialog = document.createElement('dialog');
  dialog.className = 'file-dialog trace-dialog';
  dialog.setAttribute('aria-label', 'Raster to Vector');
  dialog.innerHTML = `<div class="trace-upload-area" data-initial><button type="button" class="trace-upload" data-upload data-drop aria-label="Choose an image"><span data-upload-icon></span><span>Click or drag an image here</span></button></div>
    <input data-file type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/bmp" hidden>
    <div class="trace-body" data-trace-content hidden><section><div class="trace-heading"><h3>Source image</h3><div class="trace-toggle preview-material-tabs" role="group" aria-label="Image preview"><button type="button" class="preview-material-tab" data-view="original">Original</button><button type="button" class="preview-material-tab" data-view="binary">Binary</button></div></div>
    <button type="button" class="trace-source trace-preview" data-choose data-drop><span data-empty></span><canvas data-original hidden></canvas><canvas data-binary hidden></canvas></button>
    <div data-source-controls></div><label class="trace-check">Invert colours <input type="checkbox" class="grid-snap-toggle" data-invert></label></section>
    <section><div class="trace-heading"><h3>Vector preview <small data-count></small></h3><div class="trace-mode preview-material-tabs" role="tablist" aria-label="Trace mode"><button type="button" id="trace-mode-outline" class="preview-material-tab" role="tab" aria-controls="trace-mode-panel" data-mode="outline">Outline</button><button type="button" id="trace-mode-centerline" class="preview-material-tab" role="tab" aria-controls="trace-mode-panel" data-mode="centerline">Centre line</button></div></div>
    <div id="trace-mode-panel" role="tabpanel"><div class="trace-preview trace-output"><span data-output-empty role="img" aria-label="No traceable paths"></span><svg data-output hidden aria-label="Vector trace preview"></svg></div><div data-path-controls></div>
    <div class="trace-scale"><div class="export-field trace-scale-field"><label for="trace-scale">Insertion scale</label><div class="trace-scale-input"><input id="trace-scale" data-scale type="number" min="0.01" max="100" step="0.01" value="0.25" aria-describedby="trace-scale-unit"><span id="trace-scale-unit">mm/px</span></div></div><div class="trace-size"><span>Output size</span><output data-size aria-label="Output size" aria-live="off"></output></div></div></div></section></div>
    <footer class="trace-footer"><div><p data-layer-warning hidden>Choose a visible, unlocked layer before adding paths.</p><p data-status role="status"></p><p data-error role="alert" hidden></p></div><div class="export-actions trace-actions"><button type="button" data-cancel>Cancel</button><button type="button" class="export-submit" data-add disabled>Add to canvas</button></div></footer>`;
  const get = <T extends Element>(query: string): T =>
    dialog.querySelector<T>(query)!;
  get<HTMLElement>('[data-upload-icon]').append(
    createIcon(uploadIcon, { size: 32 }),
  );
  get<HTMLElement>('[data-empty]').append(createIcon(uploadIcon, { size: 32 }));
  get<HTMLElement>('[data-output-empty]').append(
    createIcon(eyeSlashIcon, { size: 32 }),
  );
  const file = get<HTMLInputElement>('[data-file]'),
    original = get<HTMLCanvasElement>('[data-original]'),
    binary = get<HTMLCanvasElement>('[data-binary]'),
    output = get<SVGSVGElement>('[data-output]'),
    scale = get<HTMLInputElement>('[data-scale]'),
    add = get<HTMLButtonElement>('[data-add]'),
    error = get<HTMLElement>('[data-error]'),
    status = get<HTMLElement>('[data-status]');
  let settings: TraceSettings = { ...DEFAULT_TRACE_SETTINGS },
    source: ImageData | undefined,
    result: TraceResult | undefined,
    worker: Worker | undefined,
    timer: ReturnType<typeof setTimeout> | undefined,
    revision = 0,
    request = 0,
    view = 'binary',
    mode: TraceMode = 'outline',
    unregister: (() => void) | undefined;
  const sliders: [
    keyof Omit<TraceSettings, 'invert'>,
    string,
    number,
    number,
    number,
    string,
  ][] = [
    ['threshold', 'Threshold', 0, 255, 1, 'source'],
    ['brightness', 'Brightness', -100, 100, 1, 'source'],
    ['contrast', 'Contrast', -100, 100, 1, 'source'],
    ['despeckleSize', 'Noise reduction', 0, 64, 1, 'source'],
    ['simplifyTolerance', 'Path simplification', 0, 5, 0.05, 'path'],
    ['curveFitting', 'Curve fitting', 0, 1, 0.05, 'path'],
    ['cornerSensitivity', 'Corner sensitivity', 0, 1, 0.05, 'path'],
  ];
  for (const [key, label, min, max, step, group] of sliders) {
    const field = document.createElement('label');
    field.className = 'preview-material-slider trace-slider';
    field.dataset.setting = key;
    const heading = document.createElement('span');
    heading.textContent = label;
    const value = document.createElement('output');
    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(settings[key]);
    value.textContent = input.value;
    input.setAttribute('aria-label', label);
    input.style.setProperty(
      '--slider-progress',
      `${((Number(input.value) - min) / (max - min)) * 100}%`,
    );
    field.append(heading, value, input);
    get(`[data-${group}-controls]`).append(field);
    input.addEventListener(
      'input',
      () => {
        settings[key] = input.valueAsNumber;
        value.textContent = input.value;
        input.style.setProperty(
          '--slider-progress',
          `${((input.valueAsNumber - min) / (max - min)) * 100}%`,
        );
        trace();
      },
      { signal },
    );
  }
  const modeTabs = Array.from(
    dialog.querySelectorAll<HTMLButtonElement>('[data-mode]'),
  );
  /** Changes the trace mode and updates the shared tab panel. */
  function selectMode(next: TraceMode): void {
    const changed = mode !== next;
    mode = next;
    const selected = modeTabs.find((tab) => tab.dataset.mode === mode)!;
    modeTabs.forEach((tab) => {
      const active = tab === selected;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
    });
    get<HTMLElement>('[role="tabpanel"]').setAttribute(
      'aria-labelledby',
      selected.id,
    );
    dialog
      .querySelectorAll<HTMLElement>(
        '[data-setting="curveFitting"], [data-setting="cornerSensitivity"]',
      )
      .forEach((field) => {
        field.hidden = mode === 'centerline';
      });
    if (changed) trace();
  }
  modeTabs.forEach((tab, index) => {
    tab.addEventListener(
      'click',
      () => selectMode(tab.dataset.mode as TraceMode),
      { signal },
    );
    tab.addEventListener(
      'keydown',
      (event) => {
        const target =
          event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? modeTabs.length - 1
              : event.key === 'ArrowRight'
                ? (index + 1) % modeTabs.length
                : event.key === 'ArrowLeft'
                  ? (index - 1 + modeTabs.length) % modeTabs.length
                  : -1;
        if (target < 0) return;
        event.preventDefault();
        selectMode(modeTabs[target].dataset.mode as TraceMode);
        modeTabs[target].focus();
      },
      { signal },
    );
  });
  selectMode('outline');
  /** Stops ongoing work and invalidates asynchronous image loads. */
  function stop(): void {
    revision++;
    request++;
    clearTimeout(timer);
    dialog
      .querySelectorAll('[data-drop]')
      .forEach((zone) => zone.classList.remove('is-dragging'));
    worker?.terminate();
    worker = undefined;
  }
  /** Keeps the insertion action and physical dimensions in sync. */
  function updateAdd(): void {
    const valid = scale.validity.valid && Number.isFinite(scale.valueAsNumber);
    add.disabled =
      !valid ||
      !result?.paths.length ||
      !design.canEditLayer(design.activeLayerId);
    scale.setAttribute('aria-invalid', String(!valid));
    get<HTMLElement>('[data-layer-warning]').hidden = design.canEditLayer(
      design.activeLayerId,
    );
    get<HTMLElement>('[data-size]').textContent =
      source && valid
        ? `${+(source.width * scale.valueAsNumber).toFixed(2)} × ${+(source.height * scale.valueAsNumber).toFixed(2)} mm`
        : '—';
  }
  /** Switches between the decoded original and preprocessed image. */
  function updateView(): void {
    const awaiting = !source;
    get<HTMLElement>('[data-initial]').hidden = !awaiting;
    get<HTMLElement>('[data-trace-content]').hidden = awaiting;
    add.hidden = awaiting;
    get<HTMLButtonElement>('[data-cancel]').hidden = awaiting;
    dialog.toggleAttribute('data-awaiting-image', awaiting);
    get<HTMLButtonElement>('[data-choose]').setAttribute(
      'aria-label',
      source ? 'Replace image' : 'Choose an image',
    );
    original.hidden = !source || view !== 'original';
    binary.hidden = !source || view !== 'binary' || !binary.width;
    get<HTMLElement>('[data-empty]').hidden = !!source;
    dialog
      .querySelectorAll<HTMLButtonElement>('[data-view]')
      .forEach((button) =>
        button.setAttribute(
          'aria-pressed',
          String(button.dataset.view === view),
        ),
      );
  }
  /** Schedules a trace and invalidates previous results immediately. */
  function trace(): void {
    clearTimeout(timer);
    const id = ++request;
    result = undefined;
    updateAdd();
    if (!source || !worker) return;
    error.hidden = true;
    status.textContent = 'Tracing…';
    timer = setTimeout(
      () =>
        worker?.postMessage({
          type: 'trace',
          id,
          settings,
          mode,
        }),
      90,
    );
  }
  /** Draws the returned native curve data in the live SVG preview. */
  function showResult(next: TraceResult): void {
    result = next;
    binary.width = next.width;
    binary.height = next.height;
    binary.getContext('2d')!.putImageData(next.preview, 0, 0);
    updateView();
    output.setAttribute('viewBox', `0 0 ${next.width} ${next.height}`);
    const paths = next.paths.map((path) => {
      const element = document.createElementNS(
        'http://www.w3.org/2000/svg',
        'path',
      );
      const nodes = path.nodes;
      let d = `M ${nodes[0].x} ${nodes[0].y}`;
      const count = path.closed ? nodes.length : nodes.length - 1;
      for (let i = 0; i < count; i++) {
        const a = nodes[i],
          b = nodes[(i + 1) % nodes.length];
        d +=
          a.out || b.in
            ? ` C ${(a.out ?? a).x} ${(a.out ?? a).y} ${(b.in ?? b).x} ${(b.in ?? b).y} ${b.x} ${b.y}`
            : ` L ${b.x} ${b.y}`;
      }
      if (path.closed) d += ' Z';
      element.setAttribute('d', d);
      return element;
    });
    output.replaceChildren(...paths);
    output.toggleAttribute('hidden', !paths.length);
    get<HTMLElement>('[data-output-empty]').hidden = !!paths.length;
    get<HTMLElement>('[data-count]').textContent =
      `${paths.length} ${paths.length === 1 ? 'path' : 'paths'}`;
    status.textContent = paths.length
      ? ''
      : 'No traceable paths. Adjust the settings or choose another image.';
    updateAdd();
  }
  /** Decodes a validated image and limits trace resolution to Vectora's 1600 pixels. */
  async function load(fileValue: File): Promise<void> {
    const initialFocus =
      dialog.querySelector('[data-upload]:focus, [data-choose]:focus') !== null;
    stop();
    const current = revision;
    source = undefined;
    result = undefined;
    binary.width = 0;
    updateView();
    updateAdd();
    error.hidden = true;
    status.textContent = 'Loading image…';
    let bitmap: ImageBitmap | undefined;
    try {
      await validateRasterImage(fileValue);
      if (current !== revision || !dialog.open) return;
      bitmap = await createImageBitmap(fileValue);
      if (current !== revision || !dialog.open) return;
      if (bitmap.width * bitmap.height > MAX_RASTER_PIXELS)
        throw new Error('Choose an image with at most 40 million pixels.');
      const factor = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
      original.width = Math.max(1, Math.round(bitmap.width * factor));
      original.height = Math.max(1, Math.round(bitmap.height * factor));
      const context = original.getContext('2d', { willReadFrequently: true })!;
      context.imageSmoothingQuality = 'high';
      context.drawImage(bitmap, 0, 0, original.width, original.height);
      source = context.getImageData(0, 0, original.width, original.height);
      updateView();
      if (initialFocus)
        get<HTMLButtonElement>('[data-choose]').focus({ preventScroll: true });
      worker = new Worker(
        new URL('../workers/raster-trace-worker.ts', import.meta.url),
        { type: 'module' },
      );
      worker.onmessage = (event) => {
        if (event.data.id !== request || !dialog.open) return;
        if (event.data.error) {
          error.hidden = false;
          error.textContent = event.data.error;
          status.textContent = '';
          updateAdd();
        } else showResult(event.data.result as TraceResult);
      };
      worker.onerror = () => {
        error.hidden = false;
        error.textContent = 'Tracing failed. Choose the image again to retry.';
        status.textContent = '';
        worker?.terminate();
        worker = undefined;
        updateAdd();
      };
      const copy = new ImageData(
        new Uint8ClampedArray(source.data),
        source.width,
        source.height,
      );
      worker.postMessage({ type: 'source', image: copy }, [copy.data.buffer]);
      trace();
    } catch (cause) {
      if (current === revision) {
        error.hidden = false;
        error.textContent =
          cause instanceof Error ? cause.message : 'Could not open that image.';
        status.textContent = '';
      }
    } finally {
      bitmap?.close();
    }
  }
  /** Closes the dialog, releases worker resources, and restores canvas focus. */
  function close(): void {
    if (!dialog.open) return;
    stop();
    unregister?.();
    unregister = undefined;
    if (dialog.open) dialog.close();
    if (!signal.aborted) workspace.element.focus({ preventScroll: true });
  }
  for (const button of dialog.querySelectorAll<HTMLButtonElement>(
    '[data-upload], [data-choose]',
  )) {
    button.addEventListener('click', () => file.click(), { signal });
  }
  // Accept local files on either upload surface without navigating the browser.
  for (const zone of dialog.querySelectorAll<HTMLElement>('[data-drop]')) {
    zone.addEventListener(
      'dragover',
      (event) => {
        if (!event.dataTransfer?.types.includes('Files')) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
        zone.classList.add('is-dragging');
      },
      { signal },
    );
    zone.addEventListener(
      'dragleave',
      (event) => {
        if (
          !(event.relatedTarget instanceof Node) ||
          !zone.contains(event.relatedTarget)
        )
          zone.classList.remove('is-dragging');
      },
      { signal },
    );
    zone.addEventListener(
      'drop',
      (event) => {
        event.preventDefault();
        event.stopPropagation();
        zone.classList.remove('is-dragging');
        const chosen = event.dataTransfer?.files[0];
        if (chosen) void load(chosen);
      },
      { signal },
    );
  }
  dialog.addEventListener('dragover', (event) => event.preventDefault(), {
    signal,
  });
  dialog.addEventListener('drop', (event) => event.preventDefault(), {
    signal,
  });
  file.addEventListener(
    'change',
    () => {
      const chosen = file.files?.[0];
      file.value = '';
      if (!chosen) return;
      if (!dialog.open) showTraceDialog();
      void load(chosen);
    },
    { signal },
  );
  dialog.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((button) =>
    button.addEventListener(
      'click',
      () => {
        view = button.dataset.view!;
        updateView();
      },
      { signal },
    ),
  );
  get<HTMLInputElement>('[data-invert]').addEventListener(
    'change',
    (event) => {
      settings.invert = (event.target as HTMLInputElement).checked;
      trace();
    },
    { signal },
  );
  scale.addEventListener('input', updateAdd, { signal });
  for (const button of dialog.querySelectorAll('[data-cancel]'))
    button.addEventListener('click', close, { signal });
  // A click on the backdrop dismisses the dialog without treating inside clicks as outside.
  dialog.addEventListener(
    'click',
    (event) => {
      if (event.target !== dialog) return;
      const bounds = dialog.getBoundingClientRect();
      if (
        event.clientX < bounds.left ||
        event.clientX > bounds.right ||
        event.clientY < bounds.top ||
        event.clientY > bounds.bottom
      )
        close();
    },
    { signal },
  );
  dialog.addEventListener(
    'cancel',
    (event) => {
      event.preventDefault();
      close();
    },
    { signal },
  );
  // Keep keyboard focus within the dialog; the shared overlay stack handles Escape.
  dialog.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Tab') return;
      const controls = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'input:not([disabled]), button:not([disabled])',
        ),
      ).filter(
        (element) =>
          element.tabIndex >= 0 && element.getClientRects().length > 0,
      );
      if (!controls.length) return;
      if (event.shiftKey && document.activeElement === controls[0]) {
        event.preventDefault();
        controls.at(-1)!.focus();
      } else if (
        !event.shiftKey &&
        document.activeElement === controls.at(-1)
      ) {
        event.preventDefault();
        controls[0].focus();
      }
    },
    { signal },
  );
  add.addEventListener(
    'click',
    () => {
      if (!result || add.disabled) return;
      const bounds = workspace.element.getBoundingClientRect();
      const centre = screenToWorld(
        { x: bounds.width / 2, y: bounds.height / 2 },
        workspace.navigation.getViewport(),
      );
      const ids = design.pasteObjects(
        tracedObjects(
          result,
          scale.valueAsNumber,
          centre,
          design.activeLayerId,
        ),
        0,
      );
      if (!ids.length) {
        error.hidden = false;
        error.textContent =
          'Choose a visible, unlocked layer before adding paths.';
        return;
      }
      tools.setActive('select');
      selection.setSelectedIds(ids);
      close();
    },
    { signal },
  );
  signal.addEventListener('abort', stop, { once: true });
  /** Initialise tracing only once a file is chosen, so cancelling leaves the canvas alone. */
  function showTraceDialog(): void {
    workspace.cancelGesture();
    stop();
    source = undefined;
    result = undefined;
    settings = { ...DEFAULT_TRACE_SETTINGS };
    selectMode('outline');
    scale.value = '0.25';
    get<HTMLInputElement>('[data-invert]').checked = false;
    for (const [key] of sliders) {
      const field = get<HTMLElement>(`[data-setting="${key}"]`);
      field.hidden = false;
      const input = field.querySelector('input')!;
      input.value = String(settings[key]);
      field.querySelector('output')!.textContent = input.value;
      input.style.setProperty(
        '--slider-progress',
        `${((Number(input.value) - Number(input.min)) / (Number(input.max) - Number(input.min))) * 100}%`,
      );
    }
    original.width = 0;
    binary.width = 0;
    output.setAttribute('hidden', '');
    get<HTMLElement>('[data-output-empty]').hidden = false;
    get<HTMLElement>('[data-count]').textContent = '';
    status.textContent = '';
    error.hidden = true;
    view = 'binary';
    updateView();
    updateAdd();
    unregister = keyboard.pushEscapeOverlay({
      dismiss: close,
      ownsEditableEscape: () => true,
    });
    dialog.showModal();
    get<HTMLButtonElement>('[data-upload]').focus();
  }

  return {
    element: dialog,
    close,
    open() {
      if (!dialog.open) file.click();
    },
  };
}

// Shows a live gradient preview and two shared in-house colour swatch pickers.
import type { KeyboardControls } from '../app/keyboard-controls';
import type { ToolState } from '../app/tool-state';
import {
  validFillGradient,
  type FillGradient,
} from '../document/fill-gradient';
import { createFillGradientSvg } from '../rendering/fill-gradient-svg';
import {
  createColourSwatchPicker,
  paintColourSwatch,
} from './colour-swatch-picker';
import { createFillPanel } from './fill-panel';

/** Creates the non-modal settings for applying a two-colour gradient to an enclosed region. */
export function createFillGradientPanel(
  tools: ToolState,
  keyboard: KeyboardControls,
  signal: AbortSignal,
  registerOpen: (close: () => void) => void,
) {
  const pickerClosers: (() => void)[] = [];
  const panel = createFillPanel('Fill Gradient', signal, () =>
    pickerClosers.forEach((close) => close()),
  );
  const { content, header } = panel;
  const title = document.createElement('span');
  title.textContent = 'Fill Gradient';
  header.prepend(title);
  content.classList.add('fill-gradient-content');
  content.innerHTML = `
    <svg class="fill-gradient-sample" viewBox="0 0 40 20" role="img" aria-label="Gradient preview">
      <defs></defs><rect width="40" height="20"/>
    </svg>
    <label>Type<select aria-label="Gradient type"><option value="linear">Linear</option><option value="radial">Radial</option></select></label>
    <label>Angle (°)<input aria-label="Gradient angle (°)" type="number" min="0" max="359" step="1"></label>
    <label>Start colour<button class="gradient-colour-swatch" type="button" aria-label="Start colour" aria-haspopup="dialog"></button></label>
    <label>End colour<button class="gradient-colour-swatch" type="button" aria-label="End colour" aria-haspopup="dialog"></button></label>
    <label>Opacity (%)<input aria-label="Gradient opacity" type="number" min="0" max="100" step="1"></label>
    <p class="fill-settings-error" role="status"></p>
  `;
  const kind = content.querySelector('select')!;
  const [angle, opacity] = content.querySelectorAll('input');
  const [start, end] = content.querySelectorAll<HTMLButtonElement>(
    '.gradient-colour-swatch',
  );
  const defs = content.querySelector('defs')!;
  const sample = content.querySelector('rect')!;
  const status = content.querySelector('[role="status"]')!;
  const sampleBounds = { x: 0, y: 0, width: 40, height: 20 };
  const id = `gradient-sample-${crypto.randomUUID()}`;
  const pickers = (
    [
      ['start', start],
      ['end', end],
    ] as const
  ).map(([stop, swatch]) =>
    createColourSwatchPicker({
      parent: panel.element,
      swatch,
      label: stop === 'start' ? 'Start colour picker' : 'End colour picker',
      getChoice: () => {
        const fill = tools.getGradientFill();
        return {
          color: stop === 'start' ? fill.color : fill.gradient.endColor,
          opacity: fill.opacity,
        };
      },
      onChange: ({ color, opacity: alpha }) => {
        const fill = tools.getGradientFill();
        tools.setGradientFill({
          ...fill,
          color: stop === 'start' ? color : fill.color,
          opacity: alpha,
          gradient: {
            ...fill.gradient,
            endColor: stop === 'end' ? color : fill.gradient.endColor,
          },
        });
        opacity.value = String(Math.round(alpha * 100));
        render();
      },
      keyboard,
      signal,
      registerOpen,
    }),
  );
  pickerClosers.push(...pickers.map((picker) => picker.close));

  /** Updates the sample and full-colour swatches from validated tool settings. */
  function render() {
    const fill = tools.getGradientFill();
    paintColourSwatch(start, fill.color);
    paintColourSwatch(end, fill.gradient.endColor);
    defs.replaceChildren(createFillGradientSvg(id, fill, sampleBounds));
    sample.setAttribute('fill', `url(#${id})`);
    sample.setAttribute('fill-opacity', String(fill.opacity));
  }

  /** Restores the tool's independent settings from the last accepted values. */
  function sync() {
    const fill = tools.getGradientFill();
    kind.value = fill.gradient.kind;
    angle.value = String(fill.gradient.angle);
    opacity.value = String(Math.round(fill.opacity * 100));
    angle.disabled = fill.gradient.kind === 'radial';
    status.textContent = '';
    render();
  }

  /** Applies valid type, angle and uniform opacity settings without changing either colour stop. */
  function update() {
    const fill = tools.getGradientFill();
    const gradient: FillGradient = {
      ...fill.gradient,
      kind: kind.value as FillGradient['kind'],
      angle:
        kind.value === 'radial' ? fill.gradient.angle : angle.valueAsNumber,
    };
    const alpha = opacity.valueAsNumber / 100;
    angle.disabled = gradient.kind === 'radial';
    if (angle.disabled) angle.value = String(gradient.angle);
    if (!validFillGradient(gradient) || !(alpha >= 0 && alpha <= 1)) {
      status.textContent =
        'Enter an angle from 0 to 359° and opacity from 0 to 100%. Last valid gradient remains active.';
      return;
    }
    tools.setGradientFill({ ...fill, gradient, opacity: alpha });
    status.textContent = '';
    render();
    pickers.forEach((picker) => picker.sync());
  }
  content.addEventListener('input', update, { signal });
  content.addEventListener('change', update, { signal });
  sync();
  return {
    element: panel.element,
    /** Reopens the gradient panel without changing the active tool's settings. */
    open(anchor: HTMLElement) {
      sync();
      panel.open(anchor);
    },
    close: panel.close,
  };
}

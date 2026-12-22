// Displays live hatch settings in the same movable surface as Fill colour.
import type { KeyboardControls } from '../app/keyboard-controls';
import {
  createColourSwatchPicker,
  paintColourSwatch,
} from './colour-swatch-picker';
import type { ToolState } from '../app/tool-state';
import {
  FILL_PATTERN_OPTIONS,
  validFillPattern,
  type FillPattern,
} from '../document/fill-pattern';
import { fillPaintOpacity } from '../rendering/fill-paint-svg';
import { createFillPatternSvg } from '../rendering/fill-pattern-svg';
import { createFillPanel } from './fill-panel';

/** Creates an independent, non-modal pattern settings panel with a physical-scale sample. */
export function createFillPatternPanel(
  tools: ToolState,
  keyboard: KeyboardControls,
  signal: AbortSignal,
  registerOpen: (close: () => void) => void,
) {
  let closePicker: (() => void) | undefined;
  const panel = createFillPanel('Fill Pattern', signal, () => closePicker?.());

  const { content, header } = panel;
  const title = document.createElement('span');
  title.textContent = 'Fill Pattern';
  header.prepend(title);
  content.classList.add('fill-pattern-content');
  content.innerHTML = `
    <svg class="fill-pattern-sample" viewBox="0 0 40 20" role="img" aria-label="Pattern preview">
      <defs></defs><rect width="40" height="20"/>
    </svg>
    <label>Pattern<select aria-label="Pattern">${FILL_PATTERN_OPTIONS.map(({ kind, label }) => `<option value="${kind}">${label}</option>`).join('')}</select></label>
    <label>Spacing (mm)<input aria-label="Spacing (mm)" type="number" min="0.25" max="100" step="0.25"></label>
    <label>Angle (°)<input aria-label="Angle (°)" type="number" min="0" max="179" step="1"></label>
    <label>Line width (mm)<input aria-label="Line width (mm)" type="number" min="0.05" max="10" step="0.05"></label>
    <label>Colour<button class="pattern-colour-swatch" type="button" aria-label="Pattern colour" aria-haspopup="dialog"></button></label>
    <label>Opacity (%)<input aria-label="Pattern opacity" type="number" min="0" max="100" step="1"></label>
    <div class="pattern-background">
      <label>Background<input type="checkbox" role="switch" class="grid-snap-toggle"></label>
      <button class="pattern-colour-swatch" type="button" aria-label="Background colour" aria-haspopup="dialog" hidden></button>
    </div>
    <p class="fill-settings-error" role="status"></p>
  `;
  const select = content.querySelector('select')!;
  const [spacing, angle, width, opacity] =
    content.querySelectorAll<HTMLInputElement>('input[type=number]');
  const swatch = content.querySelector<HTMLButtonElement>(
    '.pattern-colour-swatch',
  )!;
  const toggle = content.querySelector<HTMLInputElement>('[role="switch"]')!;
  const backgroundSwatch = content.querySelector<HTMLButtonElement>(
    '.pattern-background button',
  )!;
  let background = tools.getPatternFill().pattern.background ?? {
    color: '#ffffff',
    opacity: 1,
  };
  const defs = content.querySelector('defs')!;
  const sample = content.querySelector('rect')!;
  const status = content.querySelector('[role="status"]')!;
  const id = `pattern-sample-${crypto.randomUUID()}`;

  const picker = createColourSwatchPicker({
    parent: panel.element,
    swatch,
    label: 'Pattern colour picker',
    getChoice: () => tools.getPatternFill(),
    onChange: ({ color, opacity: alpha }) => {
      // Colour choices change only the pattern, even if a numeric field is unfinished.
      tools.setPatternFill({
        ...tools.getPatternFill(),
        color,
        opacity: alpha,
      });
      opacity.value = String(Math.round(alpha * 100));
      renderSample();
    },
    keyboard,
    signal,
    registerOpen,
  });
  const backgroundPicker = createColourSwatchPicker({
    parent: panel.element,
    swatch: backgroundSwatch,
    label: 'Background colour picker',
    getChoice: () => background,
    onChange: (choice) => {
      background = { ...choice };
      updateBackground();
    },
    keyboard,
    signal,
    registerOpen,
  });
  closePicker = () => {
    picker.close();
    backgroundPicker.close();
  };

  function updateBackground() {
    const fill = tools.getPatternFill();
    const { background: _previous, ...pattern } = fill.pattern;
    tools.setPatternFill({
      ...fill,
      pattern: toggle.checked ? { ...pattern, background } : pattern,
    });
    if (!toggle.checked) backgroundPicker.close();
    renderSample();
  }
  toggle.addEventListener('change', updateBackground, { signal });

  /** Repaints the sample from the last accepted settings, in sample millimetres. */
  function renderSample() {
    const fill = tools.getPatternFill();
    paintColourSwatch(swatch, fill.color);
    backgroundSwatch.hidden = !fill.pattern.background;
    paintColourSwatch(backgroundSwatch, background.color);
    defs.replaceChildren(
      createFillPatternSvg(id, fill.pattern, fill.color, 0, 0, fill.opacity),
    );
    sample.setAttribute('fill', `url(#${id})`);
    sample.setAttribute('fill-opacity', String(fillPaintOpacity(fill)));
  }
  /** Synchronizes controls to the active document's last valid pattern settings. */
  function sync() {
    const fill = tools.getPatternFill();
    toggle.checked = !!fill.pattern.background;
    background = fill.pattern.background ?? background;
    select.value = fill.pattern.kind;
    spacing.value = String(fill.pattern.spacing);
    angle.value = String(fill.pattern.angle);
    width.value = String(fill.pattern.width);
    opacity.value = String(Math.round(fill.opacity * 100));
    status.textContent = '';
    renderSample();
  }
  /** Commits valid settings only; invalid intermediate input cannot corrupt geometry. */
  function update(event: Event) {
    if (event.target === toggle) return;
    const pattern: FillPattern = {
      ...tools.getPatternFill().pattern,
      kind: select.value as FillPattern['kind'],
      spacing: spacing.valueAsNumber,
      angle: angle.valueAsNumber,
      width: width.valueAsNumber,
    };
    const alpha = opacity.valueAsNumber / 100;
    if (!validFillPattern(pattern) || !(alpha >= 0 && alpha <= 1)) {
      status.textContent =
        'Enter valid values. Line width cannot exceed spacing. Last valid pattern remains active.';
      return;
    }
    tools.setPatternFill({
      pattern,
      color: tools.getPatternFill().color,
      opacity: alpha,
    });
    status.textContent = '';
    renderSample();
    picker.sync();
  }
  content.addEventListener('input', update, { signal });
  content.addEventListener('change', update, { signal });
  sync();
  return {
    element: panel.element,
    /** Opens the same draggable panel, restoring previously chosen settings. */
    open(anchor: HTMLElement) {
      sync();
      panel.open(anchor);
    },
    close: panel.close,
  };
}

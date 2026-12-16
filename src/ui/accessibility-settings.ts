// Builds the controls for scaling the editor's interface.
import {
  INTERFACE_SCALE_STEP,
  MAX_INTERFACE_SCALE,
  MIN_INTERFACE_SCALE,
  type InterfaceSettings,
  type ScaleTarget,
} from '../app/interface-settings';
import { createSettingsRow } from './grid-settings';

/** Creates the Accessibility settings section using the shared scale preferences. */
export function createAccessibilitySettings(
  state: InterfaceSettings,
  signal: AbortSignal,
): HTMLElement {
  const section = document.createElement('section');
  section.className = 'settings-section';
  section.setAttribute('aria-label', 'Accessibility settings');
  const header = document.createElement('header');
  header.className = 'settings-section-header';
  const heading = document.createElement('h2');
  heading.textContent = 'Accessibility';
  header.append(heading);

  const fields = document.createElement('div');
  fields.className = 'grid-setting-fields';

  /** Adds a keyboard-operable slider with its current percentage beside the label. */
  function addSlider(target: ScaleTarget, title: string): void {
    const row = document.createElement('div');
    row.className = 'grid-setting-field interface-scale-row';
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.id = `interface-scale-${target}`;
    slider.min = String(MIN_INTERFACE_SCALE);
    slider.max = String(MAX_INTERFACE_SCALE);
    slider.step = String(INTERFACE_SCALE_STEP);
    const label = document.createElement('label');
    label.htmlFor = slider.id;
    label.textContent = title;
    const value = document.createElement('span');
    value.setAttribute('aria-hidden', 'true');

    /** Keeps the slider and its visible and spoken value in sync. */
    function refresh(): void {
      const percent = state.get(target);
      slider.value = String(percent);
      value.textContent = `${percent}%`;
      slider.setAttribute('aria-valuetext', `${percent}%`);
      const progress =
        (100 * (percent - MIN_INTERFACE_SCALE)) /
        (MAX_INTERFACE_SCALE - MIN_INTERFACE_SCALE);
      slider.style.setProperty('--slider-progress', `${progress}%`);
    }

    slider.addEventListener(
      'input',
      () => state.set(target, slider.valueAsNumber),
      { signal },
    );
    signal.addEventListener('abort', state.subscribe(refresh), { once: true });
    refresh();
    row.append(label, value, slider);
    fields.append(row);
  }

  addSlider('text', 'Text scale');
  addSlider('icons', 'Icon scale');
  addSlider('menus', 'Menu and button scale');

  const bold = document.createElement('input');
  bold.type = 'checkbox';
  bold.id = 'interface-bold';
  bold.className = 'grid-snap-toggle';
  bold.setAttribute('role', 'switch');
  bold.setAttribute('aria-describedby', 'interface-bold-description');
  fields.append(
    createSettingsRow(
      'Bold text',
      'Use bold text throughout the interface.',
      bold.id,
      bold,
    ),
  );
  bold.addEventListener('change', () => state.setBold(bold.checked), {
    signal,
  });
  /** Reflects the current weight after resets and changes from other Settings panels. */
  function refreshBold(): void {
    bold.checked = state.getBold();
  }
  signal.addEventListener('abort', state.subscribe(refreshBold), {
    once: true,
  });
  refreshBold();

  section.append(header, fields);
  return section;
}

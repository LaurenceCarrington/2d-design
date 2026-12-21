// Work area controls use the same rows and units as the grid preferences.
import icon from '@phosphor-icons/core/regular/bounding-box.svg?raw';
import {
  DEFAULT_GUIDES,
  MAX_GUIDE_MM,
  MIN_GUIDE_MM,
  type GuideSettingsState,
} from '../app/guide-settings';
import { createIcon } from './icons/icon';
import { createSettingsRow, createSettingsSection } from './grid-settings';

/** Allow sizing before the boundary is shown and preserve dimensions when hidden. */
export function createGuideSettings(
  state: GuideSettingsState,
  fitArea: () => void,
  signal: AbortSignal,
) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'settings-navigation-item';
  button.append(createIcon(icon, { size: 18 }), 'Guides');
  const { section: content, fields } = createSettingsSection(
    'Guides',
    'Match the work area to your laser bed or material. The guide stays out of saved projects and exports.',
  );
  const toggle = document.createElement('input');
  toggle.type = 'checkbox';
  toggle.id = 'work-area-visible';
  toggle.className = 'grid-snap-toggle';
  toggle.setAttribute('aria-describedby', toggle.id + '-description');
  toggle.addEventListener(
    'change',
    () => state.update({ visible: toggle.checked }),
    { signal },
  );
  fields.append(
    createSettingsRow(
      'Show work area',
      'Draw a dashed boundary from the canvas origin and shade the area outside it.',
      toggle.id,
      toggle,
    ),
  );

  /** Keep partial decimal edits intact until the field loses focus. */
  function measurement(
    key: 'width' | 'height',
    label: string,
    description: string,
  ) {
    const input = document.createElement('input');
    input.id = 'work-area-' + key;
    input.type = 'number';
    input.min = String(MIN_GUIDE_MM);
    input.max = String(MAX_GUIDE_MM);
    input.step = 'any';
    input.required = true;
    input.setAttribute('aria-describedby', input.id + '-description');
    input.addEventListener(
      'change',
      () => {
        if (input.validity.valid) state.update({ [key]: input.valueAsNumber });
        input.value = String(state.get()[key]);
      },
      { signal },
    );
    fields.append(createSettingsRow(label, description, input.id, input));
    return input;
  }
  const width = measurement(
    'width',
    'Width (mm)',
    'Horizontal distance from the left edge.',
  );
  const height = measurement(
    'height',
    'Height (mm)',
    'Vertical distance from the top edge.',
  );
  const fit = document.createElement('button');
  fit.type = 'button';
  fit.className = 'export-submit';
  fit.textContent = 'Fit work area to view';
  fit.addEventListener('click', fitArea, { signal });

  function refresh() {
    const settings = state.get();
    toggle.checked = settings.visible;
    width.value = String(settings.width);
    height.value = String(settings.height);
    fit.disabled = !settings.visible;
  }
  state.subscribe(refresh, signal);
  refresh();
  return { button, content, fit, restore: () => state.update(DEFAULT_GUIDES) };
}

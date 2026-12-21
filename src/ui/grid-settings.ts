// Builds grid appearance and snapping controls in the editor's Settings dialog.
import type { KeyboardControls } from '../app/keyboard-controls';
import type { GridAppearance, GridSettingsState } from '../app/grid-settings';
import { SNAP_TYPES } from '../geometry/object-snap';
import { createEditorDropdown } from './editor-dropdown';

/** Creates a section header and a container for its existing settings. */
export function createSettingsSection(
  name: string,
  description: string,
): { section: HTMLElement; fields: HTMLElement } {
  const section = document.createElement('section');
  section.className = 'grid-settings';
  section.setAttribute('aria-label', `${name} settings`);
  const header = document.createElement('header');
  header.className = 'settings-section-header';
  const title = document.createElement('h2');
  title.textContent = name;
  const detail = document.createElement('p');
  detail.textContent = description;
  header.append(title, detail);
  const fields = document.createElement('div');
  fields.className = 'grid-setting-fields';
  section.append(header, fields);
  return { section, fields };
}

/** Groups a labelled control with a short, accessible description. */
export function createSettingsRow(
  name: string,
  description: string,
  controlId: string,
  control: HTMLElement,
): HTMLElement {
  const row = document.createElement('div');
  row.className = 'grid-setting-field';
  const copy = document.createElement('div');
  copy.className = 'settings-row-copy';
  const label = document.createElement('label');
  label.htmlFor = controlId;
  label.textContent = name;
  const detail = document.createElement('p');
  detail.id = `${controlId}-description`;
  detail.textContent = description;
  copy.append(label, detail);
  row.append(copy, control);
  return row;
}

/** Creates accessible settings bound to the shared editor grid preferences. */
export function createGridSettingsControls(
  state: GridSettingsState,
  dialog: HTMLDialogElement,
  keyboard: KeyboardControls,
  previous: HTMLElement,
  signal: AbortSignal,
): HTMLElement {
  const { section, fields } = createSettingsSection(
    'Grid',
    'Choose how the grid appears on the drawing canvas.',
  );
  const spacing = document.createElement('input');
  const interval = document.createElement('input');
  const dropdown = createEditorDropdown<GridAppearance>({
    id: 'grid-appearance',
    label: 'Appearance',
    values: [
      { value: 'lines', label: 'Lines' },
      { value: 'dots', label: 'Dots' },
      { value: 'crosses', label: 'Crosses' },
      { value: 'diagonal', label: 'Diagonal' },
      { value: 'isometric', label: 'Isometric' },
      { value: 'triangular', label: 'Triangular' },
      { value: 'hexagonal', label: 'Hexagonal' },
      { value: 'none', label: 'None' },
    ],
    dialog,
    keyboard,
    signal,
    onChange: (appearance) => state.update({ appearance }),
    onTabOut: (backward) =>
      (backward ? previous : spacing).focus({ preventScroll: true }),
  });
  dropdown.button.setAttribute(
    'aria-describedby',
    'grid-appearance-description',
  );
  fields.append(
    createSettingsRow(
      'Appearance',
      'Choose a grid style or hide the grid.',
      'grid-appearance',
      dropdown.element,
    ),
  );
  /** Connects a numeric control to its validated, unrounded preference. */
  function addNumber(
    input: HTMLInputElement,
    name: string,
    description: string,
    id: string,
    key: 'spacing' | 'majorInterval',
    min: string,
    max: string,
    step: string,
  ): void {
    input.id = id;
    input.setAttribute('aria-describedby', `${id}-description`);
    input.type = 'number';
    input.min = min;
    input.max = max;
    input.step = step;
    input.addEventListener(
      'input',
      () => {
        if (input.value !== '' && input.validity.valid)
          state.update({ [key]: input.valueAsNumber });
      },
      { signal },
    );
    input.addEventListener(
      'change',
      () => {
        if (!input.validity.valid || input.value === '')
          input.value = String(state.get()[key]);
      },
      { signal },
    );
    fields.append(createSettingsRow(name, description, id, input));
  }
  addNumber(
    spacing,
    'Grid spacing (mm)',
    'Set the distance between grid points.',
    'grid-spacing',
    'spacing',
    '0.001',
    '1000000',
    'any',
  );
  addNumber(
    interval,
    'Major interval (grid steps)',
    'Emphasise every set number of grid steps.',
    'grid-major-interval',
    'majorInterval',
    '1',
    '10000',
    '1',
  );
  /** Refreshes all documents' controls without interrupting a numeric edit. */
  function refresh(): void {
    const settings = state.get();
    dropdown.setValue(settings.appearance);
    if (document.activeElement !== spacing)
      spacing.value = String(settings.spacing);
    if (document.activeElement !== interval)
      interval.value = String(settings.majorInterval);
  }
  const unsubscribe = state.subscribe(refresh);
  signal.addEventListener('abort', unsubscribe, { once: true });
  refresh();
  return section;
}

/** Creates the snapping section bound to the same persistent grid preferences. */
export function createSnappingSettingsControls(
  state: GridSettingsState,
  signal: AbortSignal,
): HTMLElement {
  const { section, fields } = createSettingsSection(
    'Snapping',
    'Control how points and objects align while editing.',
  );
  const snapInput = document.createElement('input');
  snapInput.type = 'checkbox';
  snapInput.id = 'grid-snap';
  snapInput.className = 'grid-snap-toggle';
  snapInput.setAttribute('aria-describedby', 'grid-snap-description');
  fields.append(
    createSettingsRow(
      'Snap to grid',
      'Align drawing points and transformations to grid points.',
      snapInput.id,
      snapInput,
    ),
  );
  snapInput.addEventListener(
    'change',
    () => state.update({ snapEnabled: snapInput.checked }),
    { signal },
  );
  /** Reflects changes made to the shared snapping preference. */
  function refresh(): void {
    snapInput.checked = state.get().snapEnabled;
  }
  const heading = document.createElement('h3');
  heading.textContent = 'Object Snapping';
  heading.className = 'object-snap-heading';
  fields.append(heading);
  /** Adds a switch connected to one independent object-snap preference. */
  function addToggle(
    label: string,
    description: string,
    id: string,
    onChange: (checked: boolean) => void,
  ): HTMLInputElement {
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.id = id;
    input.className = 'grid-snap-toggle';
    input.setAttribute('aria-describedby', `${id}-description`);
    input.addEventListener('change', () => onChange(input.checked), { signal });
    fields.append(createSettingsRow(label, description, id, input));
    return input;
  }
  const master = addToggle(
    'Snap to objects',
    'Snap to visible object geometry, including locked layers.',
    'object-snap',
    (enabled) => state.updateObjectSnap({ enabled }),
  );
  const radius = document.createElement('input');
  radius.id = 'object-snap-radius';
  radius.type = 'number';
  radius.min = '1';
  radius.max = '100';
  radius.step = '1';
  radius.setAttribute('aria-describedby', 'object-snap-radius-description');
  radius.addEventListener(
    'input',
    () => {
      if (radius.value && radius.validity.valid)
        state.updateObjectSnap({ radius: radius.valueAsNumber });
    },
    { signal },
  );
  radius.addEventListener(
    'change',
    () => {
      if (!radius.value || !radius.validity.valid)
        radius.value = String(state.getObjectSnap().radius);
    },
    { signal },
  );
  fields.append(
    createSettingsRow(
      'Snap radius (px)',
      'Distance from the pointer in screen pixels.',
      radius.id,
      radius,
    ),
  );
  const labels = {
    endpoint: 'Endpoint',
    midpoint: 'Midpoint',
    centre: 'Centre',
    quadrant: 'Quadrant',
    intersection: 'Intersection',
    perpendicular: 'Perpendicular',
    tangent: 'Tangent',
    nearest: 'Nearest',
    extension: 'Extension',
    insertion: 'Insertion point',
  };
  const descriptions = {
    endpoint: 'Ends and corners.',
    midpoint: 'Centres of straight segments and circular arcs.',
    centre: 'Centres of shapes with a defined centre.',
    quadrant: 'World-axis extrema of circles and ellipses.',
    intersection: 'Intersections of straight segments and circular outlines.',
    perpendicular: 'Available from an established segment start.',
    tangent: 'Available from an established start to circular outlines.',
    nearest: 'Closest point on a straight segment or circular outline.',
    extension: 'Projection onto an extended straight segment.',
    insertion: 'Anchors of supported objects, when available.',
  };
  const toggles = SNAP_TYPES.map((type) => ({
    type,
    input: addToggle(
      labels[type],
      descriptions[type],
      `object-snap-${type}`,
      (checked) =>
        state.updateObjectSnap({
          types: { ...state.getObjectSnap().types, [type]: checked },
        }),
    ),
  }));
  /** Reflects the master switch, individual switches and radius without interrupting edits. */
  function refreshObject(): void {
    const settings = state.getObjectSnap();
    master.checked = settings.enabled;
    if (document.activeElement !== radius)
      radius.value = String(settings.radius);
    for (const toggle of toggles)
      toggle.input.checked = settings.types[toggle.type];
  }
  const unsubscribe = state.subscribe(() => {
    refresh();
    refreshObject();
  });
  signal.addEventListener('abort', unsubscribe, { once: true });
  refresh();
  refreshObject();
  return section;
}

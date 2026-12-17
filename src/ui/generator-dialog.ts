// Opens a generator profile with a live millimetre preview and native editor controls.
import { CATALOG, defaults, type Family } from '../geometry/generators/catalog';
import {
  generate,
  contourSVG,
  type Generated,
} from '../geometry/generators/geometry';
import {
  generatorDestination,
  prepareGeneratedArtwork,
} from '../document/generated-artwork';
import {
  generatorSurface,
  generatorDropdown,
  generatorNumber,
  generatorField,
  type GeneratorHost,
} from './generator-surface';

// Per-document parameters survive closing the workbench, as in Vectora.
const workbenchSettings = new WeakMap<
  GeneratorHost,
  Map<string, ReturnType<typeof defaults>>
>();

/** Shows a profile family on demand. Only Insert paths writes to the active document. */
export function openGenerator(
  family: Family,
  initial: string | undefined,
  host: GeneratorHost,
  owner: AbortSignal,
) {
  const familyInfo = CATALOG[family];
  const ui = generatorSurface(familyInfo.title, host, owner);
  let profile =
    familyInfo.profiles.find((p) => p.id === initial) ?? familyInfo.profiles[0];
  const saved =
    workbenchSettings.get(host) ??
    new Map<string, ReturnType<typeof defaults>>();
  workbenchSettings.set(host, saved);
  let values = saved.get(profile.id) ?? defaults(profile),
    result: Generated | undefined,
    timer: ReturnType<typeof setTimeout> | undefined;
  ui.preview.innerHTML =
    '<label class="generator-guides-toggle"><input type="checkbox" checked> Guides</label><svg role="img" aria-label="Generated profile preview"></svg><p class="generator-size"></p>';
  const svg = ui.preview.querySelector('svg')!,
    guides = ui.preview.querySelector('input')!,
    size = ui.preview.querySelector('p')!;
  /** Keep layout labels readable as the millimetre preview fits different viewport sizes. */
  function scaleLabels() {
    const scale = svg.getScreenCTM()?.a;
    if (scale && scale > 0)
      svg.style.setProperty('--generator-preview-scale', String(scale));
  }
  const observer = new ResizeObserver(scaleLabels);
  observer.observe(svg);
  ui.signal.addEventListener('abort', () => observer.disconnect(), {
    once: true,
  });
  const dropdown = generatorDropdown(
    ui.controls,
    ui.dialog,
    host.keyboard,
    ui.signal,
    'Profile',
    familyInfo.profiles.map((p) => ({ value: p.id, label: p.label })),
    profile.id,
    (id) => {
      saved.set(profile.id, values);
      profile = familyInfo.profiles.find((p) => p.id === id)!;
      // Changing the error correction level must preserve the user's payload and size.
      if (family !== 'qr') values = saved.get(id) ?? defaults(profile);
      fields();
      render();
    },
  );
  const multiple = familyInfo.profiles.length > 1;
  if (!multiple)
    dropdown.element.closest<HTMLElement>('.export-field')!.hidden = true;
  const description = document.createElement('p');
  description.className = 'generator-description';
  ui.controls.append(description);
  const grid = document.createElement('div');
  grid.className = 'generator-fields';
  const actions = document.createElement('div');
  actions.className = 'export-actions generator-parameters';
  const reset = document.createElement('button');
  reset.textContent = 'Reset parameters';
  actions.append(reset);
  const metrics = document.createElement('dl');
  metrics.className = 'generator-metrics';
  const notes = document.createElement('p');
  notes.className = 'generator-description';
  ui.controls.append(grid, actions, metrics, notes);
  /** Rebuilds controls only when the profile or its defaults change, retaining focus during live edits. */
  function fields() {
    grid.replaceChildren();
    description.textContent = profile.description;
    if (profile.text) {
      const { key, label } = profile.text;
      const input = document.createElement('input');
      input.type = 'text';
      input.value = String(values[key]);
      input.autocomplete = 'off';
      input.spellcheck = false;
      generatorField(grid, label, input).style.gridColumn = '1 / -1';
      input.oninput = () => {
        values[key] = input.value;
        queue();
      };
    }
    for (const f of profile.fields) {
      const input = generatorNumber(
        grid,
        f.label,
        Number(values[f.key]),
        f.min,
        f.max,
        f.step,
        f.unit,
      );
      input.oninput = () => {
        values[f.key] = input.valueAsNumber;
        queue();
      };
    }
  }
  /** Keeps unfinished parameter changes out of the insert operation. */
  function queue() {
    clearTimeout(timer);
    result = undefined;
    ui.insert.disabled = true;
    ui.feedback('Updating preview…');
    timer = setTimeout(render, 80);
  }
  /** Updates geometry, measurements, and the destination from the same validated profile. */
  function render() {
    clearTimeout(timer);
    metrics.replaceChildren();
    notes.textContent = '';
    try {
      result = generate(family, profile.id, values);
      const { bounds: b, parts } = result,
        pad = Math.max(b.width, b.height) * 0.08 + 1;
      svg.setAttribute(
        'viewBox',
        `${b.x - pad} ${b.y - pad} ${b.width + 2 * pad} ${b.height + 2 * pad}`,
      );
      // Generated markup contains numeric coordinates and fixed SVG tags only.
      svg.innerHTML =
        `<g class="generator-guides">${result.guides.map(contourSVG).join('')}</g>` +
        parts
          .map(
            (p) =>
              `<g class="generator-cuts${p.solid ? ' generator-solid' : ''}">${p.contours.map(contourSVG).join('')}</g>`,
          )
          .join('');
      const construction = svg.querySelector('g')!;
      guides.parentElement!.hidden =
        !result.guides.length && parts.length === 1;
      if (parts.length > 1)
        for (const part of parts) {
          const pts = part.contours.flatMap((c) =>
            'points' in c ? c.points : [c.center],
          );
          const xs = pts.map((p) => p[0]),
            ys = pts.map((p) => p[1]);
          const text = document.createElementNS(
            'http://www.w3.org/2000/svg',
            'text',
          );
          text.setAttribute(
            'x',
            String((Math.min(...xs) + Math.max(...xs)) / 2),
          );
          text.setAttribute(
            'y',
            String((Math.min(...ys) + Math.max(...ys)) / 2),
          );
          // Use short labels on thin dividers and rotate long rail labels along their length.
          const width = Math.max(...xs) - Math.min(...xs),
            height = Math.max(...ys) - Math.min(...ys);
          if (height > 2 * width)
            text.setAttribute(
              'transform',
              `rotate(-90 ${text.getAttribute('x')} ${text.getAttribute('y')})`,
            );
          text.textContent = part.name
            .replace('Row divider ', 'R')
            .replace('Column divider ', 'C');
          construction.append(text);
        }
      scaleLabels();
      svg.classList.toggle('hide-guides', !guides.checked);
      const count =
        parts.length > 1
          ? parts.length + ' parts'
          : parts[0].contours.length === 1
            ? '1 path'
            : parts[0].contours.length + ' paths';
      size.textContent = `${b.width.toFixed(2)} × ${b.height.toFixed(2)} mm · ${count}`;
      for (const [key, value] of Object.entries(result.metrics)) {
        const dt = document.createElement('dt'),
          dd = document.createElement('dd');
        dt.textContent = key;
        dd.textContent = value;
        metrics.append(dt, dd);
      }
      notes.textContent = result.notes.join(' ');
      const error = generatorDestination(host.design);
      const layer = host.design.layers.find(
        (l) => l.id === host.design.activeLayerId,
      )!;
      ui.feedback(error ?? `Insert into ${layer.name}.`, !!error);
      ui.insert.disabled = !!error;
    } catch (cause) {
      result = undefined;
      svg.replaceChildren();
      size.textContent = '';
      ui.insert.disabled = true;
      ui.feedback(
        cause instanceof Error
          ? cause.message
          : 'Could not generate this profile.',
        true,
      );
    }
  }
  guides.onchange = () => svg.classList.toggle('hide-guides', !guides.checked);
  reset.onclick = () => {
    values = defaults(profile);
    fields();
    render();
  };
  ui.insert.onclick = () => {
    if (!result) return;
    try {
      host.insert(prepareGeneratedArtwork(host.design, result, host.centre()));
      ui.close();
    } catch (error) {
      ui.feedback((error as Error).message, true);
    }
  };
  ui.signal.addEventListener('abort', () => clearTimeout(timer), {
    once: true,
  });
  ui.signal.addEventListener('abort', () => saved.set(profile.id, values), {
    once: true,
  });
  fields();
  render();
  if (multiple) dropdown.button.focus();
  else grid.querySelector('input')?.focus({ preventScroll: true });
  return ui.close;
}

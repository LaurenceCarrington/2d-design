// Provides the editor's shared HSV wheel, brightness, opacity and Hex controls.
import { hexToHsv, hsvToHex } from '../app/fill-colour';

/** A chosen RGB colour and normalized opacity. */
interface ColourChoice {
  readonly color: string;
  readonly opacity: number;
}

/** Creates the in-house colour picker with independent state and live updates. */
export function createColourPicker(
  content: HTMLElement,
  initial: ColourChoice,
  onChange: (choice: ColourChoice) => void,
  signal: AbortSignal,
) {
  content.innerHTML = `<div class="fill-colour-wheel" role="slider" tabindex="0" aria-label="Hue and saturation" aria-valuemin="0" aria-valuemax="359"><span></span></div>
    <div class="fill-colour-sliders"></div>
    <label class="fill-colour-hex"><span>Hex</span><input type="text" aria-label="Hex colour" maxlength="7" spellcheck="false"></label>`;
  const wheel = content.querySelector<HTMLElement>('.fill-colour-wheel')!;
  const marker = wheel.querySelector<HTMLElement>('span')!;
  const hex = content.querySelector<HTMLInputElement>(
    'input[aria-label="Hex colour"]',
  )!;
  const sliders = content.querySelector('.fill-colour-sliders')!;
  let hsv = hexToHsv(initial.color);
  let opacity = initial.opacity;
  const inputs = new Map<
    string,
    { input: HTMLInputElement; output: HTMLOutputElement }
  >();
  for (const label of ['Brightness', 'Opacity']) {
    const row = document.createElement('label');
    row.className = 'preview-material-slider';
    const caption = document.createElement('span');
    caption.textContent = label;
    const value = document.createElement('output');
    const input = document.createElement('input');
    input.type = 'range';
    input.min = '0';
    input.max = '100';
    input.step = '1';
    input.setAttribute('aria-label', label);
    inputs.set(label, { input, output: value });
    input.addEventListener(
      'input',
      () => {
        if (label === 'Brightness') hsv.value = input.valueAsNumber / 100;
        else opacity = input.valueAsNumber / 100;
        updateColour();
      },
      { signal },
    );
    row.append(caption, value, input);
    sliders.append(row);
  }
  /** Keeps the wheel, sliders and Hex field in sync without changing tool state. */
  function render(): void {
    const color = hsvToHex(hsv.hue, hsv.saturation, hsv.value);
    if (document.activeElement !== hex) hex.value = color.toUpperCase();
    const angle = ((hsv.hue - 180) * Math.PI) / 180;
    marker.style.left = `${50 + 50 * hsv.saturation * Math.cos(angle)}%`;
    marker.style.top = `${50 + 50 * hsv.saturation * Math.sin(angle)}%`;
    marker.style.backgroundColor = color;
    wheel.setAttribute('aria-valuenow', String(Math.round(hsv.hue) % 360));
    wheel.setAttribute(
      'aria-valuetext',
      `Hue ${Math.round(hsv.hue)} degrees, saturation ${Math.round(hsv.saturation * 100)}%`,
    );
    for (const [label, percentage] of [
      ['Brightness', Math.round(hsv.value * 100)],
      ['Opacity', Math.round(opacity * 100)],
    ] as const) {
      const control = inputs.get(label)!;
      control.input.value = String(percentage);
      control.input.setAttribute('aria-valuetext', `${percentage}%`);
      control.input.style.setProperty('--slider-progress', `${percentage}%`);
      control.output.textContent = `${percentage}%`;
    }
  }
  /** Publishes a colour choice to the owning tool. */
  function updateColour(): void {
    render();
    onChange({ color: hsvToHex(hsv.hue, hsv.saturation, hsv.value), opacity });
  }
  /** Chooses hue and saturation from the wheel in screen pixels. */
  function pickWheel(event: PointerEvent): void {
    const box = wheel.getBoundingClientRect();
    const x = (event.clientX - box.left - box.width / 2) / (box.width / 2);
    const y = (event.clientY - box.top - box.height / 2) / (box.height / 2);
    hsv.hue = ((Math.atan2(y, x) * 180) / Math.PI + 180) % 360;
    hsv.saturation = Math.min(1, Math.hypot(x, y));
    updateColour();
  }
  wheel.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      wheel.focus();
      wheel.setPointerCapture(event.pointerId);
      pickWheel(event);
    },
    { signal },
  );
  wheel.addEventListener(
    'pointermove',
    (event) => {
      if (wheel.hasPointerCapture(event.pointerId)) pickWheel(event);
    },
    { signal },
  );
  wheel.addEventListener(
    'pointerup',
    (event) => {
      if (wheel.hasPointerCapture(event.pointerId))
        wheel.releasePointerCapture(event.pointerId);
    },
    { signal },
  );
  wheel.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
        hsv.hue = (hsv.hue + (event.key === 'ArrowRight' ? 1 : 359)) % 360;
      else if (event.key === 'ArrowUp' || event.key === 'ArrowDown')
        hsv.saturation = Math.max(
          0,
          Math.min(
            1,
            hsv.saturation + (event.key === 'ArrowUp' ? 0.01 : -0.01),
          ),
        );
      else return;
      event.preventDefault();
      event.stopPropagation();
      updateColour();
    },
    { signal },
  );
  /** Commits a valid RGB hex value and restores the last valid value otherwise. */
  function commitHex(): void {
    const value = hex.value.trim();
    if (/^#?[0-9a-f]{6}$/i.test(value))
      hsv = hexToHsv(value.startsWith('#') ? value : `#${value}`);
    hex.value = hsvToHex(hsv.hue, hsv.saturation, hsv.value).toUpperCase();
    updateColour();
  }
  hex.addEventListener('change', commitHex, { signal });
  hex.addEventListener('blur', commitHex, { signal });
  hex.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        commitHex();
      }
    },
    { signal },
  );
  render();
  return {
    /** Resets controls from the owning tool's current colour without notifying it. */
    setColour(choice: ColourChoice) {
      hsv = hexToHsv(choice.color);
      opacity = choice.opacity;
      hex.value = choice.color.toUpperCase();
      render();
    },
    /** Gives keyboard users immediate access to the wheel. */
    focus() {
      wheel.focus({ preventScroll: true });
    },
  };
}

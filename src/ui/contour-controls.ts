/** Shared settings for the selection dialog and the persistent click tool. */
export function contourFields() {
  const id = 'contour-distance-' + crypto.randomUUID();
  return ` <fieldset><legend>Direction</legend>
 <label><input type="radio" name="direction" value="outside" checked>Outside</label>
 <label><input type="radio" name="direction" value="inside">Inside</label></fieldset>
 <div class="export-field"><label for="${id}">Offset (mm)</label>
 <input id="${id}" type="number" min="0.001" step="any" required value="2"></div>
 <fieldset><legend>Corners</legend>
 <label><input type="radio" name="corners" value="sharp" checked>Sharp</label>
 <label><input type="radio" name="corners" value="round">Round</label></fieldset>
 <div class="preview-material-slider contour-smoothing">
 <span>Path smoothing</span><output>0%</output>
 <input type="range" aria-label="Path smoothing" min="0" max="100" step="1" value="0">
 </div>
`;
}
export function contourControls(form: HTMLFormElement) {
  const distance = form.querySelector<HTMLInputElement>(
    'input[type="number"]',
  )!;
  const smoothing = form.querySelector<HTMLInputElement>(
    'input[type="range"]',
  )!;
  const amount = form.querySelector('output')!;
  function updateSlider() {
    const percent = smoothing.value + '%';
    amount.value = percent;
    smoothing.style.setProperty('--slider-progress', percent);
    smoothing.setAttribute('aria-valuetext', percent);
  }

  function read() {
    const settings = new FormData(form);
    return {
      delta:
        distance.valueAsNumber *
        (settings.get('direction') === 'inside' ? -1 : 1),
      round: settings.get('corners') === 'round',
      smoothing: smoothing.valueAsNumber,
    };
  }
  return { distance, smoothing, updateSlider, read };
}

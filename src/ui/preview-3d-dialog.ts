// Opens a disposable, on-demand 3D preview of the current document.
import resetCameraIcon from '@phosphor-icons/core/regular/camera-rotate.svg?raw';
import cubeIcon from '@phosphor-icons/core/regular/cube.svg?raw';
import trashIcon from '@phosphor-icons/core/regular/trash.svg?raw';
import addMaterialIcon from './icons/custom/add-material.svg?raw';
import topIcon from './icons/custom/cube-view-top.svg?raw';
import frontIcon from './icons/custom/cube-view-front.svg?raw';
import rightIcon from './icons/custom/cube-view-right.svg?raw';
import type { DesignDocument } from '../document/document';
import type { KeyboardControls } from '../app/keyboard-controls';
import type { Workspace } from '../rendering/workspace';
import type { DeleteConfirmation } from './delete-confirmation';
import type {
  MaterialPreview,
  PreviewView,
  PreviewViewport,
} from '../rendering/preview-3d/viewport';
import { createIcon } from './icons/icon';
import { createTabIndicator } from './tab-indicator';
import { clearLegacyMaterialCache } from '../storage/preview-materials';
import {
  PREVIEW_3D,
  PREVIEW_DEPTH_LIMITS,
} from '../rendering/preview-3d/config';
import {
  DEFAULT_PREVIEW_MATERIAL,
  MATERIAL_PREVIEW_PIXELS,
  PREVIEW_MATERIALS,
  previewHueTint,
  previewMaterialTint,
  previewTintHue,
  type PreviewMaterial,
} from '../rendering/preview-3d/materials';

let nextMaterialTabsId = 0;
const DEFAULT_MATERIAL_TAB = 0;

/** The material controls use percentages; transparency is the inverse of opacity. */
type MaterialAdjustment =
  'roughness' | 'metalness' | 'brightness' | 'transparency';

/** Creates a centred preview dialog with no persistent rendering resources. */
export function createPreview3dDialog(
  trigger: HTMLButtonElement,
  design: DesignDocument,
  workspace: Workspace,
  keyboard: KeyboardControls,
  deleteConfirmation: DeleteConfirmation,
  closeMenus: () => void,
  signal: AbortSignal,
): HTMLDialogElement {
  const dialog = document.createElement('dialog');
  dialog.id = 'preview-3d-dialog';
  dialog.className = 'preview-3d-dialog';
  dialog.setAttribute('aria-label', '3D visualiser');
  const viewport = document.createElement('div');
  viewport.className = 'preview-3d-viewport';
  const viewControls = document.createElement('div');
  viewControls.className = 'preview-view-controls';
  viewControls.setAttribute('role', 'group');
  viewControls.setAttribute('aria-label', '3D view perspectives');
  viewControls.hidden = true;
  const materials = document.createElement('section');
  materials.className = 'preview-materials';
  materials.setAttribute('aria-label', 'Preview materials');
  materials.hidden = true;
  const materialSettings = document.createElement('section');
  materialSettings.className = 'preview-material-settings';
  materialSettings.setAttribute('aria-label', 'Material settings');
  materialSettings.hidden = true;
  const properties = document.createElement('section');
  properties.className = 'preview-properties';
  properties.setAttribute('aria-label', '3D preview properties');
  properties.hidden = true;
  const sidePanels = document.createElement('div');
  sidePanels.className = 'preview-side-panels';
  sidePanels.append(materials, materialSettings, properties);
  const message = document.createElement('p');
  message.className = 'preview-3d-message';
  message.setAttribute('role', 'status');
  message.setAttribute('aria-live', 'polite');
  dialog.append(viewport, viewControls, sidePanels, message);
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-controls', dialog.id);
  let active: PreviewViewport | undefined;
  let unregisterEscape: (() => void) | undefined;
  let generation = 0;
  let currentMaterial: PreviewMaterial = DEFAULT_PREVIEW_MATERIAL;
  let selectedPreset: PreviewMaterial | undefined;
  let editedPresets = new WeakMap<PreviewMaterial, PreviewMaterial>();
  const swatches: HTMLButtonElement[] = [];
  const swatchPresets = new WeakMap<HTMLButtonElement, PreviewMaterial>();
  const previewOrigins = new WeakMap<HTMLCanvasElement, PreviewMaterial>();
  const sliders = new Map<MaterialAdjustment, HTMLInputElement>();
  const values = new Map<MaterialAdjustment, HTMLOutputElement>();
  const colorInput = document.createElement('input');
  const colorValue = document.createElement('output');
  const resetMaterial = document.createElement('button');
  resetMaterial.type = 'button';
  resetMaterial.className = 'preview-material-reset';
  resetMaterial.textContent = 'Reset';
  resetMaterial.setAttribute('aria-label', 'Reset material');
  const tabList = document.createElement('div');
  tabList.className = 'preview-material-tabs';
  tabList.setAttribute('role', 'tablist');
  tabList.setAttribute('aria-label', 'Material types');
  const tabIndicator = createTabIndicator(tabList, signal);
  materials.append(tabList);
  const tabs: HTMLButtonElement[] = [];
  const panels: HTMLDivElement[] = [];
  const materialPreviews: MaterialPreview[][] = [];
  const customUrls: string[] = [];
  const textureStatus = document.createElement('p');
  textureStatus.className = 'preview-material-status';
  textureStatus.setAttribute('role', 'status');
  // Show the full material collection whenever the preview opens.
  let selectedTab = DEFAULT_MATERIAL_TAB;
  const tabsId = ++nextMaterialTabsId;

  /** Announces success without changing layout and displays actionable errors. */
  function setTextureStatus(message: string, announcement = false): void {
    textureStatus.toggleAttribute('data-announcement', announcement);
    textureStatus.textContent = message;
  }

  /** Switches the visible category without changing the selected appearance. */
  function selectMaterialTab(index: number, focus = false): void {
    selectedTab = index;
    tabs.forEach((tab, i) => {
      const selected = i === index;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      panels[i].hidden = !selected;
    });
    tabIndicator.select(tabs[index]);
    active?.setMaterialPreviews(materialPreviews[index]);
    if (focus) tabs[index].focus();
  }

  /** Reflects the current appearance in the controls and live 3D scene. */
  function updateMaterial(edited = false): void {
    resetMaterial.disabled = !selectedPreset;
    const tint = previewMaterialTint(currentMaterial);
    const hue = previewTintHue(tint);
    colorInput.value = String(hue);
    colorInput.style.setProperty('--hue-thumb-color', tint);
    colorInput.setAttribute('aria-valuetext', `${hue} degrees`);
    colorValue.textContent = `${hue}°`;
    for (const property of [
      'roughness',
      'metalness',
      'brightness',
      'transparency',
    ] as const) {
      const fraction =
        property === 'transparency'
          ? 1 - (currentMaterial.opacity ?? 1)
          : property === 'brightness'
            ? (currentMaterial.brightness ?? 1)
            : currentMaterial[property];
      const percent = Math.round(fraction * 100);
      sliders.get(property)!.value = String(percent);
      sliders
        .get(property)!
        .style.setProperty(
          '--slider-progress',
          `${(percent / Number(sliders.get(property)!.max)) * 100}%`,
        );
      sliders.get(property)!.setAttribute('aria-valuetext', `${percent}%`);
      values.get(property)!.textContent = `${percent}%`;
    }
    if (edited && selectedPreset) {
      editedPresets.set(selectedPreset, currentMaterial);
      for (const previews of materialPreviews)
        for (const preview of previews)
          if (previewOrigins.get(preview.canvas) === selectedPreset)
            preview.preset = currentMaterial;
      for (const swatch of swatches)
        if (swatchPresets.get(swatch) === selectedPreset)
          swatch.toggleAttribute(
            'data-transparent',
            (currentMaterial.opacity ?? 1) < 1,
          );
      active?.updateMaterialPreviews(
        materialPreviews[selectedTab].filter(
          (preview) => previewOrigins.get(preview.canvas) === selectedPreset,
        ),
      );
    }
    active?.setMaterial(currentMaterial);
  }

  /** Adds a selectable material sphere while retaining its preset identity. */
  function addSwatch(
    preset: PreviewMaterial,
    choices: HTMLElement,
    previews: MaterialPreview[],
  ): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'preview-material-swatch';
    const canvas = document.createElement('canvas');
    canvas.width = MATERIAL_PREVIEW_PIXELS;
    canvas.height = MATERIAL_PREVIEW_PIXELS;
    canvas.setAttribute('aria-hidden', 'true');
    button.append(canvas);
    previews.push({ preset, canvas });
    previewOrigins.set(canvas, preset);
    button.title = preset.name;
    button.setAttribute('aria-label', preset.name);
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener(
      'click',
      () => {
        selectedPreset = preset;
        currentMaterial = editedPresets.get(preset) ?? preset;
        updateMaterial();
        for (const swatch of swatches)
          swatch.setAttribute(
            'aria-pressed',
            String(swatchPresets.get(swatch) === selectedPreset),
          );
      },
      { signal },
    );
    swatchPresets.set(button, preset);
    swatches.push(button);
    // Keep the upload control last as materials are inserted.
    choices.insertBefore(
      button,
      choices.querySelector('.preview-material-add'),
    );
    return button;
  }

  /** Adds an image only for the lifetime of the open preview. */
  function addCustomMaterial(file: File, index: number): void {
    const category = (['wood', 'plastic', 'metal'] as const)[index - 1];
    const textureUrl = URL.createObjectURL(file);
    customUrls.push(textureUrl);
    const preset: PreviewMaterial = {
      name: file.name.replace(/\.[^.]+$/, '') || 'Custom material',
      color: '#ffffff',
      roughness: category === 'wood' ? 0.85 : 0.35,
      metalness: category === 'metal' ? 0.7 : 0,
      category,
      textureUrl,
    };
    for (const panelIndex of [index, 0]) {
      const button = addSwatch(
        preset,
        panels[panelIndex],
        materialPreviews[panelIndex],
      );
      button.dataset.customMaterial = '';
      const wrapper = document.createElement('div');
      wrapper.className = 'preview-custom-material';
      button.replaceWith(wrapper);
      wrapper.append(button);
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'preview-material-delete';
      remove.title = `Delete ${preset.name}`;
      remove.setAttribute('aria-label', remove.title);
      remove.setAttribute('aria-controls', deleteConfirmation.element.id);
      remove.append(createIcon(trashIcon, { size: 16 }));
      remove.addEventListener(
        'click',
        () => {
          deleteConfirmation.open(
            remove,
            keyboard,
            `Delete ${preset.name}?`,
            () => {
              removeCustomMaterial(preset);
              tabs[selectedTab].focus({ preventScroll: true });
            },
          );
        },
        { signal },
      );
      wrapper.append(remove);
    }
    if (selectedTab === index || selectedTab === 0)
      active?.setMaterialPreviews(materialPreviews[selectedTab]);
  }

  /** Removes both representations and restores the default if this material was active. */
  function removeCustomMaterial(preset: PreviewMaterial): void {
    for (let i = swatches.length - 1; i >= 0; i--) {
      const swatch = swatches[i];
      if (swatchPresets.get(swatch) !== preset) continue;
      swatch.parentElement?.remove();
      swatches.splice(i, 1);
    }
    for (const previews of materialPreviews)
      for (let i = previews.length - 1; i >= 0; i--)
        if (previewOrigins.get(previews[i].canvas) === preset)
          previews.splice(i, 1);
    editedPresets.delete(preset);
    if (selectedPreset === preset) {
      selectedPreset = undefined;
      currentMaterial = DEFAULT_PREVIEW_MATERIAL;
      updateMaterial();
    }
    active?.setMaterialPreviews(materialPreviews[selectedTab]);
    active?.releaseMaterial(preset);
    if (preset.textureUrl) {
      const index = customUrls.indexOf(preset.textureUrl);
      if (index !== -1) customUrls.splice(index, 1);
      URL.revokeObjectURL(preset.textureUrl);
    }
    setTextureStatus('Custom material deleted.', true);
  }
  const orderedGroups = [
    PREVIEW_MATERIALS[2],
    PREVIEW_MATERIALS[0],
    PREVIEW_MATERIALS[1],
  ];
  const materialGroups = [
    {
      name: 'All',
      materials: orderedGroups.flatMap((group) => [...group.materials]),
    },
    ...orderedGroups,
  ];
  for (const [index, group] of materialGroups.entries()) {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = 'preview-material-tab';
    tab.id = `preview-material-tab-${tabsId}-${index}`;
    tab.setAttribute('role', 'tab');
    tab.setAttribute(
      'aria-controls',
      `preview-material-panel-${tabsId}-${index}`,
    );
    tab.textContent = group.name;
    tab.addEventListener('click', () => selectMaterialTab(index), { signal });
    tab.addEventListener(
      'keydown',
      (event) => {
        let next: number;
        if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
        else if (event.key === 'ArrowLeft')
          next = (index + tabs.length - 1) % tabs.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = tabs.length - 1;
        else return;
        event.preventDefault();
        selectMaterialTab(next, true);
      },
      { signal },
    );
    tabs.push(tab);
    tabList.append(tab);
    tabIndicator.observe(tab);
    const choices = document.createElement('div');
    choices.className = 'preview-material-choices';
    choices.id = `preview-material-panel-${tabsId}-${index}`;
    choices.setAttribute('role', 'tabpanel');
    choices.setAttribute('aria-labelledby', tab.id);
    panels.push(choices);
    const previews: MaterialPreview[] = [];
    materialPreviews.push(previews);
    for (const preset of group.materials) addSwatch(preset, choices, previews);
    // Uploaded textures belong to a specific category; All only lists them.
    if (index === 0) {
      materials.append(choices);
      continue;
    }
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'preview-material-swatch preview-material-add';
    add.title = `Add custom material to ${group.name}`;
    add.setAttribute('aria-label', add.title);
    add.append(createIcon(addMaterialIcon, { size: 64 }));
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.hidden = true;
    add.addEventListener('click', () => input.click(), { signal });
    input.addEventListener(
      'change',
      () => {
        const file = input.files?.[0];
        input.value = '';
        if (!file) return;
        const ticket = generation;
        void (async () => {
          const url = URL.createObjectURL(file);
          try {
            const image = new Image();
            image.src = url;
            await image.decode();
            if (signal.aborted || !dialog.open || ticket !== generation) return;
            addCustomMaterial(file, index);
            setTextureStatus('Custom material added.', true);
          } catch {
            if (!signal.aborted && dialog.open && ticket === generation)
              setTextureStatus(
                'Could not open that image. Choose a supported image file.',
              );
          } finally {
            URL.revokeObjectURL(url);
          }
        })();
      },
      { signal },
    );
    choices.append(add, input);
    materials.append(choices);
  }
  selectMaterialTab(DEFAULT_MATERIAL_TAB);
  const colorRow = document.createElement('label');
  colorRow.className = 'preview-material-slider';
  const colorCaption = document.createElement('span');
  colorCaption.textContent = 'Colour';
  colorInput.type = 'range';
  colorInput.className = 'preview-hue-slider';
  colorInput.min = '0';
  colorInput.max = '359';
  colorInput.step = '1';
  colorInput.setAttribute('aria-label', 'Material colour');
  colorInput.addEventListener(
    'input',
    () => {
      currentMaterial = {
        ...currentMaterial,
        colorOverride: previewHueTint(Number(colorInput.value)),
      };
      updateMaterial(true);
    },
    { signal },
  );
  colorRow.append(colorCaption, colorValue, colorInput);
  materialSettings.append(colorRow);
  for (const [property, label] of [
    ['roughness', 'Roughness'],
    ['metalness', 'Metallic'],
    ['brightness', 'Brightness'],
    ['transparency', 'Transparency'],
  ] as const) {
    const row = document.createElement('label');
    row.className = 'preview-material-slider';
    const caption = document.createElement('span');
    caption.textContent = label;
    const value = document.createElement('output');
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '0';
    slider.max = property === 'brightness' ? '200' : '100';
    slider.step = '1';
    slider.setAttribute('aria-label', label);
    slider.addEventListener(
      'input',
      () => {
        const value = Number(slider.value) / 100;
        currentMaterial =
          property === 'transparency'
            ? { ...currentMaterial, opacity: 1 - value }
            : { ...currentMaterial, [property]: value };
        updateMaterial(true);
      },
      { signal },
    );
    sliders.set(property, slider);
    values.set(property, value);
    row.append(caption, value, slider);
    materialSettings.append(row);
  }
  materials.append(textureStatus);
  resetMaterial.addEventListener(
    'click',
    () => {
      if (!selectedPreset) return;
      const preset = selectedPreset;
      currentMaterial = preset;
      updateMaterial(true);
      editedPresets.delete(preset);
    },
    { signal },
  );
  materialSettings.append(resetMaterial);
  updateMaterial();
  const dimensionInputs = new Map<
    'sheetThickness' | 'engraveDepth',
    HTMLInputElement
  >();
  const dimensionValues = new Map<
    'sheetThickness' | 'engraveDepth',
    HTMLOutputElement
  >();

  /** Synchronizes the millimetre controls and the current preview geometry. */
  function updateDimensions(): void {
    const thickness = dimensionInputs.get('sheetThickness')!;
    const engrave = dimensionInputs.get('engraveDepth')!;
    const thicknessValue = Number(thickness.value);
    // Keep engraving above the fixed score depth and below the sheet surface.
    const maximumEngraving =
      Math.round((thicknessValue - PREVIEW_DEPTH_LIMITS.step) * 10) / 10;
    engrave.max = String(maximumEngraving);
    if (Number(engrave.value) > maximumEngraving) engrave.value = engrave.max;
    for (const [name, input] of dimensionInputs) {
      const value = Number(input.value);
      const min = Number(input.min);
      const max = Number(input.max);
      const progress = max > min ? ((value - min) / (max - min)) * 100 : 0;
      input.style.setProperty('--slider-progress', `${progress}%`);
      input.setAttribute('aria-valuetext', `${value.toFixed(1)} mm`);
      dimensionValues.get(name)!.textContent = `${value.toFixed(1)} mm`;
    }
    active?.setDimensions(thicknessValue, Number(engrave.value));
  }

  for (const [name, label, min, max, initial] of [
    [
      'sheetThickness',
      'Thickness',
      PREVIEW_DEPTH_LIMITS.thicknessMin,
      PREVIEW_DEPTH_LIMITS.thicknessMax,
      PREVIEW_3D.sheetThickness,
    ],
    [
      'engraveDepth',
      'Engrave depth',
      PREVIEW_DEPTH_LIMITS.engravingMin,
      PREVIEW_3D.sheetThickness - PREVIEW_DEPTH_LIMITS.step,
      PREVIEW_3D.engraveDepth,
    ],
  ] as const) {
    const row = document.createElement('label');
    row.className = 'preview-material-slider';
    const caption = document.createElement('span');
    caption.textContent = label;
    const value = document.createElement('output');
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = String(min);
    slider.max = String(max);
    slider.step = String(PREVIEW_DEPTH_LIMITS.step);
    slider.value = String(initial);
    slider.setAttribute('aria-label', label);
    slider.addEventListener('input', updateDimensions, { signal });
    dimensionInputs.set(name, slider);
    dimensionValues.set(name, value);
    row.append(caption, value, slider);
    properties.append(row);
  }
  updateDimensions();
  clearLegacyMaterialCache(() => {
    if (!signal.aborted)
      setTextureStatus(
        'Previously saved material textures could not be cleared.',
      );
  });
  const resetCamera = document.createElement('button');
  resetCamera.type = 'button';
  resetCamera.className = 'placeholder-button preview-reset-button';
  resetCamera.append(createIcon(resetCameraIcon, { size: 16 }));
  resetCamera.title = 'Reset camera';
  resetCamera.setAttribute('aria-label', 'Reset camera');
  resetCamera.addEventListener('click', () => active?.resetCamera(), {
    signal,
  });
  viewControls.append(resetCamera);
  for (const [view, icon, name] of [
    ['isometric', cubeIcon, 'Isometric view'],
    ['top', topIcon, 'Top view'],
    ['front', frontIcon, 'Front view'],
    ['right', rightIcon, 'Right view'],
  ] as const satisfies readonly (readonly [PreviewView, string, string])[]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'placeholder-button preview-view-button';
    button.append(createIcon(icon, { size: 16 }));
    button.title = name;
    button.setAttribute('aria-label', name);
    button.addEventListener('click', () => active?.setView(view), { signal });
    viewControls.append(button);
  }

  /** Destroys the current scene, invalidates pending loads, and restores focus. */
  function closeDialog(restoreFocus = true): void {
    if (!dialog.open) return;
    generation++;
    unregisterEscape?.();
    unregisterEscape = undefined;
    active?.dispose();
    active = undefined;
    for (let i = swatches.length - 1; i >= 0; i--) {
      if (swatches[i].dataset.customMaterial === undefined) continue;
      swatches[i].parentElement?.remove();
      swatches.splice(i, 1);
    }
    for (const previews of materialPreviews)
      for (let i = previews.length - 1; i >= 0; i--)
        if (previews[i].preset.textureUrl) previews.splice(i, 1);
        else previews[i].preset = previewOrigins.get(previews[i].canvas)!;
    editedPresets = new WeakMap();
    for (const swatch of swatches) swatch.removeAttribute('data-transparent');
    customUrls.splice(0).forEach((url) => URL.revokeObjectURL(url));
    viewControls.hidden = true;
    materials.hidden = true;
    materialSettings.hidden = true;
    properties.hidden = true;
    setTextureStatus('');
    currentMaterial = DEFAULT_PREVIEW_MATERIAL;
    selectedPreset = undefined;
    updateMaterial();
    dimensionInputs.get('sheetThickness')!.value = String(
      PREVIEW_3D.sheetThickness,
    );
    dimensionInputs.get('engraveDepth')!.value = String(
      PREVIEW_3D.engraveDepth,
    );
    updateDimensions();
    selectMaterialTab(DEFAULT_MATERIAL_TAB);
    for (const swatch of swatches) swatch.setAttribute('aria-pressed', 'false');
    viewport.replaceChildren();
    dialog.close();
    if (restoreFocus && !signal.aborted) trigger.focus({ preventScroll: true });
  }
  /** Captures the current document on every opening and ignores stale async results. */
  async function open(): Promise<void> {
    if (dialog.open) return;
    workspace.cancelGesture();
    closeMenus();
    dialog.showModal();
    unregisterEscape = keyboard.pushEscapeOverlay({
      dismiss: () => closeDialog(),
      ownsEditableEscape: (target) =>
        target instanceof Node && sidePanels.contains(target),
    });
    dialog.focus({ preventScroll: true });
    const ticket = ++generation;
    const stage = document.createElement('div');
    stage.className = 'preview-3d-stage';
    viewport.replaceChildren(stage);
    message.textContent = 'Preparing 3D preview…';
    message.hidden = false;
    try {
      const { createPreviewViewport } =
        await import('../rendering/preview-3d/viewport');
      if (ticket !== generation || !dialog.open) return;
      const result = await createPreviewViewport(stage, design, (message) => {
        setTextureStatus(message);
      });
      if (ticket !== generation || !dialog.open) {
        result.dispose();
        return;
      }
      active = result;
      active.setMaterialPreviews(materialPreviews[selectedTab]);
      viewControls.hidden = false;
      materials.hidden = false;
      tabIndicator.select(tabs[selectedTab], false);
      materialSettings.hidden = false;
      properties.hidden = false;
      if (document.activeElement === dialog)
        viewport
          .querySelector<HTMLCanvasElement>('.preview-3d-canvas')
          ?.focus({ preventScroll: true });
      message.textContent = result.isEmpty
        ? 'There is no visible cut, engraving or score geometry to preview.'
        : '';
      message.hidden = !result.isEmpty;
    } catch (error) {
      if (ticket !== generation || !dialog.open) return;
      stage.replaceChildren();
      message.textContent =
        error instanceof Error
          ? error.message
          : 'The 3D preview could not be created.';
      message.hidden = false;
    }
  }
  trigger.addEventListener(
    'click',
    () => {
      void open();
    },
    { signal },
  );
  dialog.addEventListener(
    'cancel',
    (event) => {
      event.preventDefault();
      closeDialog();
    },
    { signal },
  );
  dialog.addEventListener(
    'click',
    (event) => {
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (
        event.clientX < box.left ||
        event.clientX > box.right ||
        event.clientY < box.top ||
        event.clientY > box.bottom
      )
        closeDialog();
    },
    { signal },
  );
  dialog.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Tab') return;
      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>('button, input, [tabindex]'),
      ).filter(
        (element) =>
          element.tabIndex >= 0 &&
          !element.hasAttribute('disabled') &&
          element.getClientRects().length > 0,
      );
      if (!focusable.length) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (
        event.shiftKey &&
        (document.activeElement === first || document.activeElement === dialog)
      ) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    },
    { signal },
  );
  signal.addEventListener(
    'abort',
    () => {
      closeDialog(false);
    },
    { once: true },
  );
  return dialog;
}

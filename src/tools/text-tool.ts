// Creates one font-outlined text object from direct canvas typing.
import type { KeyboardControls } from '../app/keyboard-controls';
import {
  DEFAULT_TEXT_FONT_ID,
  loadTextFont,
  type LoadedTextFont,
} from '../app/text-fonts';
import type { SelectionState } from '../app/selection-state';
import type { ToolState } from '../app/tool-state';
import {
  objectsInPaintOrder,
  type DesignDocument,
  type RectangleObject,
} from '../document/document';
import { findShapeAtPoint, shapeWorldPoint } from '../geometry/shape-geometry';
import {
  outlineText,
  replaceTextGeometry,
  textAdvanceWidth,
  textOrigin,
} from '../geometry/text-outline';
import { layoutPathText } from '../geometry/text-on-path';
import { textStrokes } from '../geometry/text-strokes';
import type { CanvasNavigation } from '../rendering/navigation';
import type { GridSnapIndicator } from '../rendering/grid-snap-indicator';
import {
  screenToWorld,
  worldToScreen,
  type WorldPoint,
} from '../rendering/viewport';

// Font sizes and glyph outlines are measured in document millimetres.
const FONT_SIZE_MM = 10;

/** Installs canvas text entry and returns draft cleanup for document transitions. */
export function enableTextTool(
  svg: SVGSVGElement,
  document: DesignDocument,
  navigation: CanvasNavigation,
  keyboard: KeyboardControls,
  tools: ToolState,
  selection: SelectionState,
  snapping: GridSnapIndicator,
  signal: AbortSignal,
): { cancel(): void } {
  let draft:
    | {
        origin: WorldPoint;
        input: HTMLTextAreaElement;
        wrapper: HTMLElement;
        message: HTMLElement;
        loaded: LoadedTextFont;
        layerId: string;
        original?: RectangleObject;
        hiddenShape?: SVGElement;
        size: number;
      }
    | undefined;
  let generation = 0;
  /** Removes the view-only input without touching committed document state. */
  function cancel(): void {
    generation++;
    const old = draft;
    draft = undefined;
    if (old?.hiddenShape) old.hiddenShape.style.visibility = '';
    old?.wrapper.remove();
    snapping.clear();
  }
  /** Keeps the typing overlay in screen coordinates while preserving its document anchor. */
  function render(): void {
    if (!draft) return;
    const viewport = navigation.getViewport();
    const canvas = svg.getBoundingClientRect();
    const original = draft.original;
    const basis = original?.basis;
    const sx = original && basis ? original.width / basis.width : 1;
    const sy = original && basis ? original.height / basis.height : 1;
    const mapped =
      original && basis
        ? shapeWorldPoint(original, {
            x: original.x + (draft.origin.x - basis.x) * sx,
            y: original.y + (draft.origin.y - basis.y) * sy,
          })
        : draft.origin;
    const point = worldToScreen(mapped, viewport);
    const scale = viewport.scale;
    const lines = draft.input.value.split('\n');
    let widest = 0;
    try {
      for (const line of lines)
        widest = Math.max(
          widest,
          textAdvanceWidth(draft.loaded.font, line, draft.size),
        );
    } catch {
      // Approximate only the temporary input width when the font cannot shape the draft.
      widest =
        lines.reduce((max, line) => Math.max(max, line.length), 0) * draft.size;
    }
    draft.wrapper.style.left = `${canvas.left + point.x}px`;
    draft.wrapper.style.top = `${canvas.top + point.y}px`;
    draft.input.style.fontSize = `${draft.size * scale}px`;
    draft.input.style.fontFamily = `"2D Design ${draft.loaded.definition.id}"`;
    draft.input.style.width = `${Math.max(120, (widest + draft.size) * scale)}px`;
    draft.input.style.height = `${Math.max(1, lines.length) * draft.size * 1.2 * scale + 4}px`;
    const angle = ((original?.rotation ?? 0) * Math.PI) / 180;
    const cosine = Math.cos(angle),
      sine = Math.sin(angle),
      shear = original?.shear ?? 0;
    const direction = original?.mirrored ? -1 : 1;
    draft.wrapper.style.transform = `matrix(${cosine * sx * direction}, ${sine * sx * direction}, ${(cosine * shear - sine) * sy}, ${(sine * shear + cosine) * sy}, 0, 0)`;
  }
  /** Commits exact glyph contours once; empty text simply closes the draft. */
  function finish(): boolean {
    if (!draft) return true;
    const active = draft;
    if (!active.input.value.trim()) {
      cancel();
      return true;
    }
    if (
      !document.canEditLayer(active.layerId) ||
      (!active.original && document.activeLayerId !== active.layerId)
    ) {
      active.message.textContent =
        'The original layer is hidden, locked, or no longer active.';
      return false;
    }
    try {
      const curved =
        active.original?.textBaseline &&
        layoutPathText(
          active.loaded,
          active.input.value,
          active.size,
          active.original.textBaseline,
          active.original.textGuidePosition,
        );
      const outline =
        curved?.outline ??
        outlineText(
          active.loaded.font,
          active.input.value,
          active.origin.x,
          active.origin.y,
          active.size,
        );
      if (!outline) {
        cancel();
        return true;
      }
      const strokes = curved
        ? curved.strokes
        : active.loaded.strokes && active.loaded.paper
          ? textStrokes(
              active.loaded.font,
              active.loaded.strokes,
              active.loaded.paper,
              active.input.value,
              active.origin.x,
              active.origin.y,
              active.size,
            )
          : undefined;
      let id: string;
      if (active.original && active.original.basis) {
        const original = active.original;
        id = original.id;
        if (active.input.value !== original.text)
          document.updateObject(
            id,
            replaceTextGeometry(
              original,
              outline,
              active.input.value,
              active.size,
              active.loaded.definition.id,
              strokes,
            ),
          );
      } else {
        id = document.addText(
          outline.bounds,
          active.input.value,
          active.size,
          outline.contours,
          active.loaded.definition.id,
          strokes,
        );
      }
      cancel();
      selection.setSelectedId(id);
      return true;
    } catch (error) {
      active.message.textContent =
        error instanceof Error
          ? error.message
          : 'The text could not be created.';
      return false;
    }
  }
  /** Places a native multiline text editor at a document-coordinate origin. */
  async function start(
    origin: WorldPoint,
    original?: RectangleObject,
  ): Promise<void> {
    const attempt = ++generation;
    let loaded: LoadedTextFont;
    try {
      loaded = await loadTextFont(
        original?.fontId ?? (original ? 'montserrat' : DEFAULT_TEXT_FONT_ID),
      );
    } catch {
      if (attempt === generation)
        window.alert('The text font could not be loaded.');
      return;
    }
    if (
      attempt !== generation ||
      signal.aborted ||
      !svg.getClientRects().length ||
      (tools.getActive() !== 'text' &&
        !(original && tools.getActive() === 'select')) ||
      !document.canEditLayer(original?.layerId ?? document.activeLayerId) ||
      (original !== undefined && !document.objects.includes(original))
    )
      return;
    const size = original?.fontSize ?? FONT_SIZE_MM;
    if (original?.text && original.basis) {
      try {
        origin = textOrigin(loaded.font, original);
      } catch {
        window.alert('The saved text cannot be edited with the bundled font.');
        return;
      }
    }
    const wrapper = window.document.createElement('div');
    wrapper.className = 'canvas-text-editor';
    const input = window.document.createElement('textarea');
    input.className = 'canvas-text-input';
    input.setAttribute('aria-label', 'Canvas text');
    input.setAttribute(
      'aria-description',
      'Type text. Press Enter to finish and switch to Select, Shift and Enter for a new line, or Escape to cancel.',
    );
    input.spellcheck = false;
    input.wrap = 'off';
    input.value = original?.text ?? '';
    const message = window.document.createElement('div');
    message.className = 'canvas-text-error';
    message.setAttribute('role', 'status');
    wrapper.append(input, message);
    svg.parentElement?.append(wrapper);
    const hiddenShape = original
      ? (svg.querySelector<SVGElement>(
          `.artwork [data-object-id="${CSS.escape(original.id)}"]`,
        ) ?? undefined)
      : undefined;
    if (hiddenShape) hiddenShape.style.visibility = 'hidden';
    draft = {
      origin,
      wrapper,
      input,
      message,
      loaded,
      layerId: original?.layerId ?? document.activeLayerId,
      original,
      hiddenShape,
      size,
    };
    input.addEventListener(
      'input',
      () => {
        if (draft) {
          draft.message.textContent = '';
          render();
        }
      },
      { signal },
    );
    input.addEventListener(
      'keydown',
      (event) => {
        if (event.isComposing) return;
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          cancel();
          svg.focus();
        } else if (event.key === 'Enter' && !event.shiftKey) {
          event.preventDefault();
          event.stopPropagation();
          const newText = !draft?.original;
          if (finish()) {
            // New artwork gains selection feedback only after an explicit Select click.
            if (newText) selection.setSelectedId(null);
            tools.setActive('select');
            svg.focus();
          }
        } else if (event.key === 'Tab') {
          event.preventDefault();
          event.stopPropagation();
          if (finish()) svg.focus();
        }
      },
      { signal },
    );
    input.addEventListener(
      'blur',
      () => {
        if (draft?.input === input) finish();
      },
      { signal },
    );
    render();
    input.focus({ preventScroll: true });
  }
  svg.addEventListener(
    'pointerdown',
    (event) => {
      if (
        tools.getActive() !== 'text' ||
        event.button !== 0 ||
        !event.isPrimary ||
        keyboard.isSpaceHeld() ||
        !document.canEditLayer(document.activeLayerId)
      )
        return;
      event.preventDefault();
      if (draft && !finish()) {
        draft.input.focus({ preventScroll: true });
        return;
      }
      const bounds = svg.getBoundingClientRect();
      const pointer = screenToWorld(
        { x: event.clientX - bounds.left, y: event.clientY - bounds.top },
        navigation.getViewport(),
      );
      const hit = findShapeAtPoint(
        objectsInPaintOrder(document).filter((item) =>
          document.canEditLayer(item.layerId),
        ),
        pointer,
        4 / navigation.getViewport().scale,
      );
      const original = hit?.type === 'text' ? hit : undefined;
      const origin = original ? pointer : snapping.snap(pointer);
      snapping.clear();
      void start(origin, original);
    },
    { signal },
  );
  // Finish before another control acts; invalid drafts remain available for correction.
  window.document.addEventListener(
    'pointerdown',
    (event) => {
      if (
        !draft ||
        (event.target instanceof Node && draft.wrapper.contains(event.target))
      )
        return;
      if (finish()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      draft?.input.focus({ preventScroll: true });
    },
    { capture: true, signal },
  );
  /** Double-clicking selected text opens the same editor without changing the tool. */
  svg.addEventListener(
    'dblclick',
    (event) => {
      if (
        tools.getActive() !== 'select' ||
        keyboard.isSpaceHeld() ||
        event.button !== 0
      )
        return;
      const box = svg.getBoundingClientRect();
      const pointer = screenToWorld(
        { x: event.clientX - box.left, y: event.clientY - box.top },
        navigation.getViewport(),
      );
      const hit = findShapeAtPoint(
        objectsInPaintOrder(document).filter((item) =>
          document.canEditLayer(item.layerId),
        ),
        pointer,
        4 / navigation.getViewport().scale,
      );
      if (hit?.type !== 'text') return;
      event.preventDefault();
      if (draft && !finish()) return;
      void start(pointer, hit);
    },
    { signal },
  );
  const unsubscribers = [
    navigation.subscribe(render),
    tools.subscribe((mode) => {
      if (mode === 'text') return;
      if (draft && !finish()) {
        tools.setActive('text');
        draft?.input.focus({ preventScroll: true });
      } else cancel();
    }),
    keyboard.registerCommand('Escape', () => {
      if (tools.getActive() !== 'text') return false;
      if (draft) cancel();
      else tools.setActive('select');
      return true;
    }),
  ];
  signal.addEventListener(
    'abort',
    () => {
      cancel();
      unsubscribers.forEach((unsubscribe) => unsubscribe());
    },
    { once: true },
  );
  return {
    cancel,
  };
}

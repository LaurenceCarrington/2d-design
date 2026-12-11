// Provides a selection-only centreline for repositioning editable path text.
import { loadTextFont, type LoadedTextFont } from '../app/text-fonts';
import type { KeyboardControls } from '../app/keyboard-controls';
import type { SelectionState } from '../app/selection-state';
import type { ToolState } from '../app/tool-state';
import type { DesignDocument, RectangleObject } from '../document/document';
import { rectangleSvgTransform } from '../geometry/rectangle-transform';
import { shapeWorldPoint } from '../geometry/shape-geometry';
import {
  guideStart,
  measureGuide,
  parallelGuide,
  projectGuide,
  sampleGuide,
  textTrack,
} from '../geometry/text-guide';
import { layoutPathText } from '../geometry/text-on-path';
import {
  replaceTextGeometry,
  textAdvanceWidth,
} from '../geometry/text-outline';
import type { CanvasNavigation } from '../rendering/navigation';

/** Installs the guide below the ordinary transform handles; only its stroke and grip accept input. */
export function enableTextGuide(
  svg: SVGSVGElement,
  design: DesignDocument,
  navigation: CanvasNavigation,
  keyboard: KeyboardControls,
  tools: ToolState,
  selection: SelectionState,
  signal: AbortSignal,
): () => void {
  const ns = 'http://www.w3.org/2000/svg';
  const group = document.createElementNS(ns, 'g');
  group.classList.add('text-guide');
  const line = document.createElementNS(ns, 'polyline');
  const hit = document.createElementNS(ns, 'polyline');
  const grip = document.createElementNS(ns, 'circle');
  const title = document.createElementNS(ns, 'title');
  title.textContent =
    'Drag along the guide to move the text, or away from it to adjust spacing.';
  group.append(title, line, hit, grip);
  svg.append(group);
  let fontId: string | undefined, loaded: LoadedTextFont | undefined;
  let drag: ReturnType<typeof begin> | undefined;

  /** Returns the one editable path-text object associated with this overlay. */
  function selected() {
    const id = selection.getSelectedId();
    if (!id || selection.getPreviewIds() || tools.getActive() !== 'select')
      return;
    const o = design.objects.find((item) => item.id === id);
    if (
      o?.type === 'text' &&
      o.textBaseline &&
      o.basis &&
      o.text &&
      o.fontSize &&
      design.canEditLayer(o.layerId)
    )
      return o;
  }

  /** Places the guide through the middle of capital letters in the actual font. */
  function midHeight(o: RectangleObject, font: LoadedTextFont) {
    const cap = font.font.tables.os2?.sCapHeight || font.font.ascender * 0.8;
    return (o.fontSize! * cap) / (2 * font.font.unitsPerEm);
  }

  /** Maps the stored guide through exactly the same affine frame as the glyphs. */
  function render(): void {
    const o = selected();
    group.setAttribute('display', 'none');
    if (!o) return;
    const id = o.fontId ?? 'montserrat';
    if (id !== fontId) {
      fontId = id;
      loaded = undefined;
      void loadTextFont(id).then(
        (font) => {
          if (!signal.aborted && fontId === id) {
            loaded = font;
            render();
          }
        },
        () => {
          /* Saved contours remain usable when a font cannot load. */
        },
      );
    }
    if (!loaded) return;
    const raw = measureGuide(o.textBaseline!);
    const gap = o.textGuidePosition?.gap ?? 0;
    let track;
    try {
      track = textTrack(raw, gap);
    } catch {
      return;
    }
    const centre = midHeight(o, loaded);
    const points = parallelGuide(track, centre);
    const basis = o.basis!,
      sx = o.width / basis.width,
      sy = o.height / basis.height;
    const transform =
      rectangleSvgTransform(o) +
      ` translate(${o.x} ${o.y}) scale(${sx} ${sy}) translate(${-basis.x} ${-basis.y})`;
    const vertices = points.map((p) => `${p.x},${p.y}`).join(' ');
    for (const path of [line, hit]) {
      path.setAttribute('transform', transform);
      path.setAttribute('points', vertices);
    }
    const width = textAdvanceWidth(loaded.font, o.text!, o.fontSize!);
    const start = guideStart(track, o.textGuidePosition?.start ?? 0, width);
    const p = sampleGuide(track, start + width / 2);
    // Clip the normal projection to its offset edge at tight inside corners.
    const a = points[p.segmentIndex],
      b = points[p.segmentIndex + 1];
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const t = Math.min(
      1,
      Math.max(
        0,
        ((p.x + p.uy * centre - a.x) * dx + (p.y - p.ux * centre - a.y) * dy) /
          (dx * dx + dy * dy || 1),
      ),
    );
    const handle = shapeWorldPoint(o, {
      x: o.x + (a.x + t * dx - basis.x) * sx,
      y: o.y + (a.y + t * dy - basis.y) * sy,
    });
    grip.setAttribute('cx', String(handle.x));
    grip.setAttribute('cy', String(handle.y));
    grip.setAttribute('r', String(4 / navigation.getViewport().scale));
    group.removeAttribute('display');
  }

  /** Freezes the screen-to-original-frame transform and grab offsets at pointer down. */
  function begin(o: RectangleObject, font: LoadedTextFont, e: PointerEvent) {
    const inverse = line.getScreenCTM()!.inverse();
    const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(inverse);
    const raw = measureGuide(o.textBaseline!);
    const gap = o.textGuidePosition?.gap ?? 0,
      track = textTrack(raw, gap);
    const width = textAdvanceWidth(font.font, o.text!, o.fontSize!);
    const grab = projectGuide(track, point);
    let along =
      grab.start - guideStart(track, o.textGuidePosition?.start ?? 0, width);
    if (track.closed) along -= Math.round(along / track.length) * track.length;
    return {
      before: o,
      font,
      inverse,
      raw,
      track,
      width,
      gap,
      grabGap: grab.gap,
      along,
      pointer: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      moved: false,
    };
  }

  /** Ends capture before publishing the restored geometry or the single history entry. */
  function finish(commit = false): boolean {
    if (!drag) return false;
    const { before, pointer, moved } = drag;
    drag = undefined;
    if (group.hasPointerCapture(pointer)) group.releasePointerCapture(pointer);
    if (moved) {
      if (commit) design.commitObject(before.id, before);
      else design.updateObject(before.id, before, false);
    }
    return true;
  }

  /** Rebuilds glyphs from the original shape; impossible offsets retain the last valid preview. */
  function update(e: PointerEvent): void {
    if (!drag || e.pointerId !== drag.pointer) return;
    e.stopPropagation();
    const d = drag,
      before = d.before;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 2) return;
    if (e.clientX === d.x && e.clientY === d.y) {
      if (d.moved) design.updateObject(before.id, before, false);
      d.moved = false;
      return;
    }
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(d.inverse);
    const gap = d.gap + projectGuide(d.track, p).gap - d.grabGap;
    try {
      const track = textTrack(d.raw, gap);
      const start = guideStart(
        track,
        projectGuide(track, p).start - d.along,
        d.width,
      );
      const position = { start, gap };
      const { outline, strokes } = layoutPathText(
        d.font,
        before.text!,
        before.fontSize!,
        before.textBaseline!,
        position,
      );
      const next = replaceTextGeometry(
        before,
        outline,
        before.text!,
        before.fontSize!,
        d.font.definition.id,
        strokes,
      );
      d.moved = true;
      design.updateObject(
        before.id,
        { ...next, textGuidePosition: position },
        false,
      );
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
    }
  }

  group.addEventListener(
    'pointerdown',
    (e) => {
      const o = selected();
      if (
        drag ||
        !loaded ||
        !o ||
        e.button !== 0 ||
        !e.isPrimary ||
        e.shiftKey ||
        keyboard.isSpaceHeld()
      )
        return;
      e.preventDefault();
      e.stopPropagation();
      svg.focus();
      drag = begin(o, loaded, e);
      group.setPointerCapture(e.pointerId);
    },
    { signal },
  );
  group.addEventListener('pointermove', update, { signal });
  group.addEventListener(
    'pointerup',
    (e) => {
      if (drag?.pointer !== e.pointerId) return;
      update(e);
      finish(true);
    },
    { signal },
  );
  for (const event of ['lostpointercapture', 'pointercancel'] as const)
    group.addEventListener(
      event,
      (e) => {
        if (drag?.pointer === e.pointerId) finish();
      },
      { signal },
    );
  /** Cancels a gesture whose selection or tool was replaced. */
  function refresh() {
    if (drag && selected()?.id !== drag.before.id) finish();
    render();
  }
  const subscriptions = [
    design.subscribe(refresh),
    selection.subscribe(refresh),
    tools.subscribe(refresh),
    navigation.subscribe(render),
    keyboard.registerCommand('Escape', () => finish()),
    keyboard.onFocusLost(() => finish()),
    keyboard.onSpaceChange((held) => {
      if (held) finish();
    }),
  ];
  signal.addEventListener(
    'abort',
    () => {
      subscriptions.forEach((off) => off());
      finish();
      group.remove();
    },
    { once: true },
  );
  render();
  return () => {
    finish();
  };
}

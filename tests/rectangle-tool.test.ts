// Exercises pointer gestures against the real document and tool state without a browser.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDocument } from '../src/document/document';
import { createSelectionState } from '../src/app/selection-state';
import { createToolState } from '../src/app/tool-state';
import { enableSelectTool } from '../src/tools/select-tool';
import { enableRectangleTool } from '../src/tools/rectangle-tool';
import {
  rectangleHandles,
  groupBounds,
  scaleGroup,
  rotatePoint,
  resizeRectangle,
} from '../src/geometry/rectangle-transform';
import { hitsRectangleOutline } from '../src/geometry/rectangle-hit-test';

/** Minimal SVG surface that exposes pointer capture and preview attributes. */
class FakeSvg extends EventTarget {
  attributes = new Map<string, string>();
  classList = { add: () => {} };
  captured = new Set<number>();
  append() {}
  focus() {}
  setAttribute(key: string, value: string) {
    this.attributes.set(key, value);
  }
  removeAttribute(key: string) {
    this.attributes.delete(key);
  }
  getBoundingClientRect() {
    return { left: 0, top: 0 };
  }
  setPointerCapture(id: number) {
    this.captured.add(id);
  }
  hasPointerCapture(id: number) {
    return this.captured.has(id);
  }
  releasePointerCapture(id: number) {
    this.captured.delete(id);
  }
}

/** Sets up a tool with deterministic viewport and keyboard dispatch. */
function setup(scale = 1) {
  const svg = new FakeSvg();
  const preview = new FakeSvg();
  const fakeWindow = new EventTarget();
  Object.assign(fakeWindow, { document: { createElementNS: () => preview } });
  vi.stubGlobal('window', fakeWindow);
  const design = createDocument(),
    tools = createToolState(),
    selection = createSelectionState();
  const commands = new Map<string, ((event: KeyboardEvent) => boolean)[]>();
  const shiftListeners = new Set<(held: boolean) => void>();
  const altListeners = new Set<(held: boolean) => void>();
  fakeWindow.addEventListener('keydown', (event) => {
    if ((event as KeyboardEvent).key === 'Shift')
      shiftListeners.forEach((listener) => listener(true));
    if ((event as KeyboardEvent).key === 'Alt')
      altListeners.forEach((listener) => listener(true));
  });
  fakeWindow.addEventListener('keyup', (event) => {
    if ((event as KeyboardEvent).key === 'Shift')
      shiftListeners.forEach((listener) => listener(false));
    if ((event as KeyboardEvent).key === 'Alt')
      altListeners.forEach((listener) => listener(false));
  });
  const keyboard = {
    isSpaceHeld: () => false,
    onSpaceChange: () => () => {},
    onShiftChange: (listener: (held: boolean) => void) => {
      shiftListeners.add(listener);
      return () => shiftListeners.delete(listener);
    },
    onAltChange: (listener: (held: boolean) => void) => {
      altListeners.add(listener);
      return () => altListeners.delete(listener);
    },
    onFocusLost: () => () => {},
    registerCommand: (
      code: string,
      command: (event: KeyboardEvent) => boolean,
    ) => {
      const registered = commands.get(code) ?? [];
      registered.push(command);
      commands.set(code, registered);
      return () => {
        const index = registered.indexOf(command);
        if (index >= 0) registered.splice(index, 1);
      };
    },
  };
  const controller = new AbortController();
  const snapping = {
    enabled: () => false,
    snap: <T>(point: T): T => point,
    clear: () => {},
  };
  enableSelectTool(
    svg as unknown as SVGSVGElement,
    design,
    {
      getViewport: () => ({ originX: 0, originY: 0, scale }),
      subscribe: () => () => {},
    },
    keyboard as never,
    tools,
    selection,
    snapping,
    controller.signal,
  );
  enableRectangleTool(
    svg as unknown as SVGSVGElement,
    design,
    {
      getViewport: () => ({ originX: 0, originY: 0, scale }),
      subscribe: () => () => {},
    },
    keyboard as never,
    tools,
    selection,
    snapping,
    controller.signal,
  );
  /** Dispatches commands in the same reverse registration order as the editor. */
  function command(code: string, event: KeyboardEvent): boolean | undefined {
    return commands
      .get(code)
      ?.slice()
      .reverse()
      .some((handler) => handler(event));
  }
  /** Sends one primary pointer event in client pixels. */
  function pointer(
    type: string,
    x: number,
    y: number,
    shiftKey = false,
    altKey = false,
  ) {
    const event = new Event(type, { cancelable: true });
    Object.assign(event, {
      pointerId: 1,
      clientX: x,
      clientY: y,
      button: 0,
      isPrimary: true,
      shiftKey,
      altKey,
    });
    svg.dispatchEvent(event);
  }
  return {
    design,
    tools,
    selection,
    preview,
    pointer,
    escape: () => command('Escape', {} as KeyboardEvent),
    key: (code: string, modifiers = {}) =>
      command(code, modifiers as KeyboardEvent),
    controller,
  };
}
afterEach(() => vi.unstubAllGlobals());

describe('rectangle interactions', () => {
  it('keeps full-precision coordinates while drawing', () => {
    const t = setup();
    t.tools.setActive('rectangle');
    t.pointer('pointerdown', 10.4, 20.3);
    t.pointer('pointermove', 40.6, 50.7);
    const unsnappedWidth = Number(t.preview.attributes.get('width'));
    const altDown = new Event('keydown');
    Object.assign(altDown, { key: 'Alt' });
    window.dispatchEvent(altDown);
    expect(Number(t.preview.attributes.get('x'))).toBe(10.4);
    expect(Number(t.preview.attributes.get('width'))).toBe(unsnappedWidth);
    const altUp = new Event('keyup');
    Object.assign(altUp, { key: 'Alt' });
    window.dispatchEvent(altUp);
    expect(Number(t.preview.attributes.get('width'))).toBe(unsnappedWidth);
    t.pointer('pointerup', 40.6, 50.7, true, true);
    expect(t.design.objects[0].x).toBe(10.4);
    expect(t.design.objects[0].y).toBe(20.3);
    expect(t.design.objects[0].width).toBeCloseTo(30.4, 12);
    expect(t.design.objects[0].height).toBeCloseTo(30.4, 12);
    t.controller.abort();
  });
  it.each([0.5, 5])(
    'does not move a rectangle for pointer jitter at scale %s',
    (scale) => {
      const t = setup(scale);
      const id = t.design.addRectangle({
        x: 10,
        y: 10,
        width: 80,
        height: 60,
        rotation: 0,
      });
      t.tools.setActive('select');
      t.pointer('pointerdown', 30 * scale, 10 * scale);
      t.pointer('pointermove', 30 * scale + 1, 10 * scale + 1);
      t.pointer('pointerup', 30 * scale + 1, 10 * scale + 1);
      expect(t.selection.getSelectedId()).toBe(id);
      expect(t.design.objects[0]).toMatchObject({ x: 10, y: 10 });
      t.design.undo();
      expect(t.design.objects).toHaveLength(0);
      t.controller.abort();
    },
  );

  it('does not move multiple selected objects for pointer jitter', () => {
    const t = setup();
    const first = t.design.addRectangle({
      x: 10,
      y: 10,
      width: 40,
      height: 40,
      rotation: 0,
    });
    const second = t.design.addRectangle({
      x: 90,
      y: 10,
      width: 40,
      height: 40,
      rotation: 0,
    });
    t.tools.setActive('select');
    t.selection.setSelectedIds([first, second]);
    t.pointer('pointerdown', 30, 10);
    t.pointer('pointerup', 31, 11);
    expect(t.design.objects.map(({ x, y }) => [x, y])).toEqual([
      [10, 10],
      [90, 10],
    ]);
    t.controller.abort();
  });

  it.each([
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ])('keeps a fractional square start fixed in direction %i, %i', (dx, dy) => {
    const t = setup(2);
    t.tools.setActive('rectangle');
    t.pointer('pointerdown', 20.8, 40.6);
    t.pointer('pointermove', 20.8 + dx * 60.5, 40.6 + dy * 20.2, true);
    t.pointer('pointerup', 20.8 + dx * 60.5, 40.6 + dy * 20.2, true);
    const rect = t.design.objects[0];
    expect(dx < 0 ? rect.x + rect.width : rect.x).toBeCloseTo(10.4, 12);
    expect(dy < 0 ? rect.y + rect.height : rect.y).toBeCloseTo(20.3, 12);
    expect(rect.width).toBeCloseTo(rect.height, 12);
    t.controller.abort();
  });
  it.each([0.5, 5])(
    'draws and selects with a live preview at scale %s',
    (scale) => {
      const t = setup(scale);
      t.tools.setActive('rectangle');
      t.pointer('pointerdown', 80 * scale, 60 * scale);
      t.pointer('pointermove', 20 * scale, 10 * scale);
      expect(t.preview.attributes.get('width')).toBe('60');
      expect(t.design.objects).toHaveLength(0);
      t.pointer('pointerup', 20 * scale, 10 * scale);
      expect(t.design.objects[0]).toMatchObject({
        x: 20,
        y: 10,
        width: 60,
        height: 50,
        rotation: 0,
      });
      expect(t.selection.getSelectedId()).toBe(t.design.objects[0].id);
      expect(t.tools.getActive()).toBe('rectangle');
      t.design.undo();
      expect(t.design.objects).toHaveLength(0);
      t.design.redo();
      expect(t.design.objects).toHaveLength(1);
      t.controller.abort();
    },
  );
  it.each([
    [1, 1, 100, 100],
    [-1, 1, 60, 100],
    [1, -1, 100, 60],
    [-1, -1, 60, 60],
  ])(
    'constrains Shift-drawing in each direction and updates the preview',
    (dx, dy, x, y) => {
      const t = setup(2);
      t.tools.setActive('rectangle');
      t.pointer('pointerdown', 200, 200);
      t.pointer('pointermove', (100 + dx * 40) * 2, (100 + dy * 20) * 2);
      expect(t.preview.attributes.get('height')).toBe('20');
      const shiftDown = new Event('keydown');
      Object.assign(shiftDown, { key: 'Shift' });
      window.dispatchEvent(shiftDown);
      expect(t.preview.attributes.get('height')).toBe('40');
      const shiftUp = new Event('keyup');
      Object.assign(shiftUp, { key: 'Shift' });
      window.dispatchEvent(shiftUp);
      expect(t.preview.attributes.get('height')).toBe('20');
      t.pointer('pointerup', (100 + dx * 40) * 2, (100 + dy * 20) * 2, true);
      expect(t.design.objects[0]).toMatchObject({
        x,
        y,
        width: 40,
        height: 40,
      });
      t.controller.abort();
    },
  );
  it('stays in Rectangle mode for multiple shapes until Escape or another tool', () => {
    const t = setup();
    t.tools.setActive('rectangle');
    t.pointer('pointerdown', 10, 10);
    t.pointer('pointerup', 50, 50);
    t.pointer('pointerdown', 100, 100);
    t.pointer('pointerup', 150, 150);
    expect(t.design.objects).toHaveLength(2);
    expect(t.tools.getActive()).toBe('rectangle');
    t.escape();
    expect(t.tools.getActive()).toBe('select');
    t.tools.setActive('rectangle');
    t.tools.setActive('select');
    expect(t.tools.getActive()).toBe('select');
    t.controller.abort();
  });
  it('cancels drawing and live transforms without creating history', () => {
    const t = setup();
    t.tools.setActive('rectangle');
    t.pointer('pointerdown', 10, 10);
    t.pointer('pointermove', 80, 80);
    t.escape();
    t.pointer('pointerup', 80, 80);
    expect(t.design.objects).toHaveLength(0);
    expect(t.design.canUndo()).toBe(false);
    expect(t.tools.getActive()).toBe('rectangle');
    t.tools.setActive('rectangle');
    t.pointer('pointerdown', 10, 10);
    t.pointer('pointerup', 80, 80);
    t.tools.setActive('select');
    t.pointer('pointerdown', 45, 10);
    t.pointer('pointermove', 55, 20);
    t.escape();
    expect(t.design.objects[0]).toMatchObject({
      x: 10,
      y: 10,
      width: 70,
      height: 70,
    });
    t.design.undo();
    expect(t.design.objects).toHaveLength(0);
    t.controller.abort();
  });
  it('moves, resizes, rotates, selects rotated outlines, and undoes each gesture', () => {
    const t = setup();
    t.tools.setActive('rectangle');
    t.pointer('pointerdown', 100, 100);
    t.pointer('pointerup', 200, 160);
    t.tools.setActive('select');
    t.pointer('pointerdown', 125, 100);
    t.pointer('pointermove', 135, 110);
    t.pointer('pointerup', 135, 110);
    expect(t.design.objects[0]).toMatchObject({ x: 110, y: 110 });
    t.pointer('pointerdown', 210, 170);
    t.pointer('pointerup', 230, 190);
    expect(t.design.objects[0]).toMatchObject({ width: 120, height: 80 });
    const rect = t.design.objects[0],
      handle = rectangleHandles(rect, 1)[8];
    const cx = rect.x + rect.width / 2,
      cy = rect.y + rect.height / 2;
    t.pointer('pointerdown', handle.x, handle.y);
    t.pointer('pointerup', cx + (cy - handle.y), cy, true);
    expect(t.design.objects[0].rotation).toBeCloseTo(90);
    expect(
      hitsRectangleOutline(t.design.objects[0], { x: cx, y: cy - 60 }, 0.01),
    ).toBe(true);
    t.design.undo();
    expect(t.design.objects[0].rotation).toBe(0);
    t.design.undo();
    expect(t.design.objects[0].width).toBe(100);
    t.design.undo();
    expect(t.design.objects[0].x).toBe(100);
    t.design.redo();
    expect(t.design.objects[0].x).toBe(110);
    t.controller.abort();
  });

  it('selects a rotated outline after clearing selection', () => {
    const t = setup(2);
    const id = t.design.addRectangle({
      x: 40,
      y: 50,
      width: 100,
      height: 60,
      rotation: 90,
    });
    t.tools.setActive('select');
    t.pointer('pointerdown', 180, 60);
    t.pointer('pointerup', 180, 60);
    expect(t.selection.getSelectedId()).toBe(id);
    t.pointer('pointerdown', 600, 600);
    t.pointer('pointerup', 600, 600);
    expect(t.selection.getSelectedId()).toBeNull();
    t.controller.abort();
  });
  it.each([0.5, 5])(
    'marquee-selects enclosed shapes at scale %s and moves the group as one edit',
    (scale) => {
      const t = setup(scale);
      const first = t.design.addRectangle({
        x: 20,
        y: 20,
        width: 20,
        height: 20,
        rotation: 0,
      });
      const second = t.design.addRectangle({
        x: 60,
        y: 20,
        width: 20,
        height: 20,
        rotation: 45,
      });
      const outside = t.design.addRectangle({
        x: 110,
        y: 20,
        width: 20,
        height: 20,
        rotation: 0,
      });
      t.tools.setActive('select');
      t.pointer('pointerdown', 0, 0);
      t.pointer('pointermove', 100 * scale, 70 * scale);
      expect(t.preview.attributes.get('width')).toBe('100');
      t.pointer('pointerup', 100 * scale, 70 * scale);
      expect(t.selection.getSelectedIds()).toEqual([first, second]);
      t.pointer('pointerdown', 40 * scale, 30 * scale);
      t.pointer('pointermove', 50 * scale, 40 * scale);
      t.pointer('pointerup', 50 * scale, 40 * scale);
      expect(t.design.objects.map((item) => [item.id, item.x, item.y])).toEqual(
        [
          [first, 30, 30],
          [second, 70, 30],
          [outside, 110, 20],
        ],
      );
      t.design.undo();
      expect(t.design.objects.map((item) => item.x)).toEqual([20, 60, 110]);
      t.design.redo();
      expect(t.design.objects.map((item) => item.x)).toEqual([30, 70, 110]);
      expect(t.key('Delete')).toBe(true);
      expect(t.design.objects.map((item) => item.id)).toEqual([outside]);
      t.design.undo();
      expect(t.design.objects.map((item) => item.id)).toEqual([
        first,
        second,
        outside,
      ]);
      t.controller.abort();
    },
  );
  it('selects only fully enclosed rotated shapes and cancels marquee and group movement', () => {
    const t = setup();
    const first = t.design.addRectangle({
      x: 20,
      y: 20,
      width: 20,
      height: 20,
      rotation: 0,
    });
    const second = t.design.addRectangle({
      x: 60,
      y: 20,
      width: 20,
      height: 20,
      rotation: 45,
    });
    t.tools.setActive('select');
    t.pointer('pointerdown', 0, 0);
    t.pointer('pointermove', 80, 50);
    t.pointer('pointerup', 80, 50);
    expect(t.selection.getSelectedIds()).toEqual([first]);
    t.pointer('pointerdown', 0, 0);
    t.pointer('pointermove', 100, 60);
    t.escape();
    expect(t.selection.getSelectedIds()).toEqual([first]);
    t.pointer('pointerdown', 0, 0);
    t.pointer('pointerup', 100, 60);
    expect(t.selection.getSelectedIds()).toEqual([first, second]);
    t.pointer('pointerdown', 30, 20);
    t.pointer('pointermove', 40, 30);
    t.escape();
    expect(t.design.objects.map((item) => item.x)).toEqual([20, 60]);
    expect(t.selection.getSelectedIds()).toEqual([first, second]);
    t.escape();
    expect(t.selection.getSelectedIds()).toEqual([]);
    t.controller.abort();
  });
  it('previews enclosed objects and Shift additions without changing the selection until release', () => {
    const t = setup();
    const first = t.design.addRectangle({
      x: 20,
      y: 20,
      width: 20,
      height: 20,
      rotation: 0,
    });
    const second = t.design.addRectangle({
      x: 80,
      y: 20,
      width: 20,
      height: 20,
      rotation: 0,
    });
    t.tools.setActive('select');
    t.selection.setSelectedId(first);
    t.pointer('pointerdown', 60, 0);
    t.pointer('pointermove', 90, 50);
    expect(t.selection.getPreviewIds()).toEqual([]);
    t.pointer('pointermove', 110, 50);
    expect(t.selection.getPreviewIds()).toEqual([second]);
    expect(t.selection.getSelectedIds()).toEqual([first]);
    const shiftDown = new Event('keydown');
    Object.assign(shiftDown, { key: 'Shift' });
    window.dispatchEvent(shiftDown);
    expect(t.selection.getPreviewIds()).toEqual([first, second]);
    const shiftUp = new Event('keyup');
    Object.assign(shiftUp, { key: 'Shift' });
    window.dispatchEvent(shiftUp);
    expect(t.selection.getPreviewIds()).toEqual([second]);
    t.escape();
    expect(t.selection.getPreviewIds()).toBeNull();
    expect(t.selection.getSelectedIds()).toEqual([first]);
    t.pointer('pointerdown', 60, 0, true);
    t.pointer('pointermove', 110, 50, true);
    t.pointer('pointerup', 110, 50, true);
    expect(t.selection.getPreviewIds()).toBeNull();
    expect(t.selection.getSelectedIds()).toEqual([first, second]);
    t.controller.abort();
  });
  it.each([0.5, 4])(
    'resizes and rotates multiple rectangles from their shared handles at scale %s',
    (scale) => {
      const t = setup(scale);
      const first = t.design.addRectangle({
        x: 20,
        y: 20,
        width: 20,
        height: 20,
        rotation: 0,
      });
      const second = t.design.addRectangle({
        x: 80,
        y: 40,
        width: 20,
        height: 20,
        rotation: 0,
      });
      t.tools.setActive('select');
      t.selection.setSelectedIds([first, second]);
      t.pointer('pointerdown', 100 * scale, 60 * scale);
      t.pointer('pointermove', 180 * scale, 100 * scale);
      expect(t.design.objects[0]).toMatchObject({
        x: 20,
        y: 20,
        width: 40,
        height: 40,
      });
      expect(t.design.objects[1]).toMatchObject({
        x: 140,
        y: 60,
        width: 40,
        height: 40,
      });
      t.pointer('pointerup', 180 * scale, 100 * scale);
      t.design.undo();
      expect(t.design.objects[1]).toMatchObject({
        x: 80,
        y: 40,
        width: 20,
        height: 20,
      });
      t.design.redo();
      expect(t.design.objects[1]).toMatchObject({
        x: 140,
        y: 60,
        width: 40,
        height: 40,
      });
      const frame = groupBounds(t.design.objects);
      const handle = rectangleHandles(frame, scale)[8];
      const centre = {
        x: frame.x + frame.width / 2,
        y: frame.y + frame.height / 2,
      };
      t.pointer('pointerdown', handle.x * scale, handle.y * scale);
      t.pointer(
        'pointerup',
        (centre.x + centre.y - handle.y) * scale,
        centre.y * scale,
        true,
      );
      expect(t.selection.getGroupRotation()).toBeCloseTo(90);
      expect(t.design.objects[0].rotation).toBeCloseTo(90);
      expect(t.design.objects[0].width).toBeCloseTo(40);
      expect(t.design.objects[0].x).toBeCloseTo(100);
      expect(t.design.objects[0].y).toBeCloseTo(-20);
      t.design.undo();
      expect(t.design.objects[0]).toMatchObject({ x: 20, y: 20, rotation: 0 });
      t.design.redo();
      expect(t.design.objects[0].rotation).toBeCloseTo(90);
      t.controller.abort();
    },
  );
  it('cancels group transforms and keeps a rotated rectangle exact while scaling', () => {
    const t = setup();
    const first = t.design.addRectangle({
      x: 20,
      y: 20,
      width: 30,
      height: 10,
      rotation: 30,
    });
    const second = t.design.addRectangle({
      x: 100,
      y: 50,
      width: 20,
      height: 20,
      rotation: 0,
    });
    t.tools.setActive('select');
    t.selection.setSelectedIds([first, second]);
    const original = t.design.objects.map((item) => ({ ...item }));
    const frame = groupBounds(original);
    const corner = rectangleHandles(frame, 1)[4];
    t.pointer('pointerdown', corner.x, corner.y);
    t.pointer(
      'pointermove',
      corner.x + frame.width,
      corner.y + frame.height,
      true,
    );
    expect(t.design.objects[0].rotation).toBe(30);
    expect(t.design.objects[0].width).toBeCloseTo(60);
    expect(t.design.objects[0].height).toBeCloseTo(20);
    t.escape();
    expect(t.design.objects).toEqual(original);
    const handle = rectangleHandles(frame, 1)[8];
    t.pointer('pointerdown', handle.x, handle.y);
    t.pointer('pointermove', handle.x + 30, handle.y + 20);
    expect(t.selection.getGroupRotation()).not.toBe(0);
    t.escape();
    expect(t.design.objects).toEqual(original);
    expect(t.selection.getGroupRotation()).toBe(0);
    t.controller.abort();
  });
  it.each([0.5, 4])(
    'freely resizes a group and constrains its proportions with Shift at scale %s',
    (scale) => {
      const t = setup(scale);
      const first = t.design.addRectangle({
        x: 20,
        y: 20,
        width: 20,
        height: 20,
        rotation: 0,
      });
      const second = t.design.addRectangle({
        x: 80,
        y: 40,
        width: 20,
        height: 20,
        rotation: 0,
      });
      t.tools.setActive('select');
      t.selection.setSelectedIds([first, second]);
      t.pointer('pointerdown', 100 * scale, 60 * scale);
      t.pointer('pointerup', 140 * scale, 70 * scale);
      expect(t.design.objects[0].width).toBeCloseTo(30);
      expect(t.design.objects[0].height).toBeCloseTo(25);
      expect(t.design.objects[1].x).toBeCloseTo(110);
      t.design.undo();
      t.pointer('pointerdown', 100 * scale, 60 * scale);
      t.pointer('pointerup', 140 * scale, 70 * scale, true);
      expect(
        t.design.objects[0].width / t.design.objects[0].height,
      ).toBeCloseTo(1);
      expect(
        t.design.objects[1].width / t.design.objects[1].height,
      ).toBeCloseTo(1);
      t.controller.abort();
    },
  );
  it('preserves exact rotated corners through non-uniform group scaling and history', () => {
    const t = setup();
    const first = t.design.addRectangle({
      x: 20,
      y: 20,
      width: 30,
      height: 10,
      rotation: 30,
    });
    const second = t.design.addRectangle({
      x: 100,
      y: 50,
      width: 20,
      height: 20,
      rotation: 0,
    });
    t.tools.setActive('select');
    t.selection.setSelectedIds([first, second]);
    const before = t.design.objects.map((item) => ({ ...item }));
    const frame = groupBounds(before);
    const corner = rectangleHandles(frame, 1)[4];
    const originalCorners = [0, 2, 4, 6].map(
      (index) => rectangleHandles(before[0], 1)[index],
    );
    t.pointer('pointerdown', corner.x, corner.y);
    t.pointer('pointerup', corner.x + frame.width, corner.y + frame.height / 2);
    const after = t.design.objects[0];
    expect(Math.abs(after.shear ?? 0)).toBeGreaterThan(0.01);
    const actual = [0, 2, 4, 6].map(
      (index) => rectangleHandles(after, 1)[index],
    );
    actual.forEach((point, index) => {
      expect(point.x).toBeCloseTo(
        frame.x + (originalCorners[index].x - frame.x) * 2,
        10,
      );
      expect(point.y).toBeCloseTo(
        frame.y + (originalCorners[index].y - frame.y) * 1.5,
        10,
      );
    });
    const edge = {
      x: (actual[0].x + actual[1].x) / 2,
      y: (actual[0].y + actual[1].y) / 2,
    };
    expect(hitsRectangleOutline(after, edge, 0.00001)).toBe(true);
    t.design.undo();
    expect(t.design.objects[0].shear ?? 0).toBe(0);
    t.design.redo();
    expect(t.design.objects[0].shear).toBeCloseTo(after.shear!);
    t.controller.abort();
  });
  it('scales along a rotated selection frame and preserves proportions on side handles with Shift', () => {
    const rect = { x: 10, y: 20, width: 40, height: 20, rotation: 17 };
    const frame = { x: -10, y: 5, width: 100, height: 60, rotation: 40 };
    const handles = rectangleHandles(frame, 1);
    const anchor = handles[6],
      start = handles[2];
    const local = rotatePoint(start, anchor, -frame.rotation);
    const destination = rotatePoint(
      {
        x: anchor.x + (local.x - anchor.x) * 1.8,
        y: anchor.y + (local.y - anchor.y) * 0.7,
      },
      anchor,
      frame.rotation,
    );
    const resized = scaleGroup([rect], frame, 2, start, destination)[0];
    const oldCorners = rectangleHandles(rect, 1),
      newCorners = rectangleHandles(resized, 1);
    for (const index of [0, 2, 4, 6]) {
      const localPoint = rotatePoint(
        oldCorners[index],
        anchor,
        -frame.rotation,
      );
      const expected = rotatePoint(
        {
          x: anchor.x + (localPoint.x - anchor.x) * 1.8,
          y: anchor.y + (localPoint.y - anchor.y) * 0.7,
        },
        anchor,
        frame.rotation,
      );
      expect(newCorners[index].x).toBeCloseTo(expected.x, 10);
      expect(newCorners[index].y).toBeCloseTo(expected.y, 10);
    }
    const side = handles[3],
      sideAnchor = handles[7];
    const sideTarget = {
      x: sideAnchor.x + (side.x - sideAnchor.x) * 2,
      y: sideAnchor.y + (side.y - sideAnchor.y) * 2,
    };
    const proportional = scaleGroup(
      [rect],
      frame,
      3,
      side,
      sideTarget,
      true,
    )[0];
    expect(proportional.width).toBeCloseTo(80);
    expect(proportional.height).toBeCloseTo(40);
    expect(proportional.rotation).toBe(17);
  });
  it('constrains a single rectangle resize with Shift', () => {
    const t = setup();
    const id = t.design.addRectangle({
      x: 10,
      y: 10,
      width: 80,
      height: 40,
      rotation: 0,
    });
    t.tools.setActive('select');
    t.selection.setSelectedId(id);
    t.pointer('pointerdown', 90, 50);
    t.pointer('pointermove', 130, 60);
    expect(
      t.design.objects[0].width / t.design.objects[0].height,
    ).not.toBeCloseTo(2);
    const shiftDown = new Event('keydown');
    Object.assign(shiftDown, { key: 'Shift' });
    window.dispatchEvent(shiftDown);
    expect(t.design.objects[0].width / t.design.objects[0].height).toBeCloseTo(
      2,
    );
    const shiftUp = new Event('keyup');
    Object.assign(shiftUp, { key: 'Shift' });
    window.dispatchEvent(shiftUp);
    expect(
      t.design.objects[0].width / t.design.objects[0].height,
    ).not.toBeCloseTo(2);
    t.pointer('pointerup', 130, 60, true);
    expect(t.design.objects[0].width / t.design.objects[0].height).toBeCloseTo(
      2,
    );
    t.controller.abort();
  });
  it('keeps the opposite rotated corner fixed while resizing', () => {
    const rect = { x: 10, y: 20, width: 80, height: 40, rotation: 37 };
    const handles = rectangleHandles(rect, 1);
    const resized = resizeRectangle(rect, 4, {
      x: handles[4].x + 20,
      y: handles[4].y + 15,
    });
    const opposite = rectangleHandles(resized, 1)[0];
    expect(opposite.x).toBeCloseTo(handles[0].x, 10);
    expect(opposite.y).toBeCloseTo(handles[0].y, 10);
    expect(resized.rotation).toBe(37);
  });
  it.each(['Delete', 'Backspace'])(
    'deletes the selected rectangle with %s and restores it through history',
    (key) => {
      const t = setup();
      const first = t.design.addRectangle({
        x: 0,
        y: 0,
        width: 40,
        height: 30,
        rotation: 0,
      });
      const second = t.design.addRectangle({
        x: 50,
        y: 50,
        width: 20,
        height: 10,
        rotation: 0,
      });
      t.tools.setActive('select');
      t.selection.setSelectedId(first);
      expect(t.key(key)).toBe(true);
      expect(t.design.objects.map((object) => object.id)).toEqual([second]);
      expect(t.selection.getSelectedId()).toBeNull();
      expect(t.key(key)).toBe(false);
      t.design.undo();
      expect(t.design.objects.map((object) => object.id)).toEqual([
        first,
        second,
      ]);
      t.design.redo();
      expect(t.design.objects.map((object) => object.id)).toEqual([second]);
      t.controller.abort();
    },
  );
  it('rolls back an unfinished drag before deleting, and ignores modified keys', () => {
    const t = setup();
    const id = t.design.addRectangle({
      x: 10,
      y: 10,
      width: 80,
      height: 60,
      rotation: 0,
    });
    t.tools.setActive('select');
    t.selection.setSelectedId(id);
    expect(t.key('Delete', { ctrlKey: true })).toBe(false);
    t.pointer('pointerdown', 30, 10);
    t.pointer('pointermove', 45, 20);
    expect(t.key('Delete')).toBe(true);
    t.pointer('pointerup', 45, 20);
    t.design.undo();
    expect(t.design.objects[0]).toMatchObject({ id, x: 10, y: 10 });
    t.controller.abort();
  });
  it('keeps square drawing and movement precise and discards redo on a new edit', () => {
    const t = setup();
    t.tools.setActive('rectangle');
    t.pointer('pointerdown', 10.3, 20.4, true);
    t.pointer('pointerup', 40.6, 60.7, true);
    expect(t.design.objects[0]).toMatchObject({
      x: 10.3,
      y: 20.4,
    });
    expect(t.design.objects[0].width).toBeCloseTo(40.3, 12);
    expect(t.design.objects[0].height).toBeCloseTo(40.3, 12);
    t.tools.setActive('select');
    t.pointer('pointerdown', 18, 20);
    t.pointer('pointerup', 21.6, 24.7, true);
    expect(t.design.objects[0].x).toBeCloseTo(13.9);
    expect(t.design.objects[0].y).toBeCloseTo(25.1);
    t.design.undo();
    expect(t.design.canRedo()).toBe(true);
    t.design.updateRectangle(t.design.objects[0].id, {
      ...t.design.objects[0],
      width: 50,
    });
    expect(t.design.canRedo()).toBe(false);
    t.controller.abort();
  });
  it('toggles outline selection and adds marquee selection with Shift', () => {
    const t = setup(2);
    const first = t.design.addRectangle({
      x: 20,
      y: 20,
      width: 20,
      height: 20,
      rotation: 0,
    });
    const second = t.design.addRectangle({
      x: 70,
      y: 20,
      width: 20,
      height: 20,
      rotation: 30,
    });
    t.tools.setActive('select');
    t.pointer('pointerdown', 60, 40);
    t.pointer('pointerup', 60, 40);
    expect(t.selection.getSelectedIds()).toEqual([first]);
    // The second rectangle's rotated top edge passes through its top midpoint.
    t.pointer('pointerdown', 170, 43, true);
    t.pointer('pointerup', 170, 43, true);
    expect(t.selection.getSelectedIds()).toEqual([first, second]);
    t.pointer('pointerdown', 60, 40, true);
    t.pointer('pointerup', 60, 40, true);
    expect(t.selection.getSelectedIds()).toEqual([second]);
    t.pointer('pointerdown', 10, 10, true);
    t.pointer('pointermove', 100, 100, true);
    t.pointer('pointerup', 100, 100, true);
    expect(t.selection.getSelectedIds()).toEqual([second, first]);
    t.controller.abort();
  });
  it('changes polygon sides and star points with arrow commands within the allowed range', () => {
    const t = setup();
    t.tools.setActive('polygon');
    expect(t.key('ArrowUp')).toBe(true);
    expect(t.tools.getShapeCount('polygon')).toBe(7);
    expect(t.key('ArrowDown')).toBe(true);
    expect(t.tools.getShapeCount('polygon')).toBe(6);
    t.tools.setShapeCount('polygon', 3);
    expect(t.key('ArrowDown')).toBe(true);
    expect(t.tools.getShapeCount('polygon')).toBe(3);
    t.tools.setActive('star');
    t.tools.setShapeCount('star', 64);
    expect(t.key('ArrowUp')).toBe(true);
    expect(t.tools.getShapeCount('star')).toBe(64);
    expect(t.key('ArrowDown', { ctrlKey: true })).toBe(false);
    expect(t.tools.getShapeCount('star')).toBe(64);
    t.tools.setActive('select');
    expect(t.key('ArrowDown')).toBe(false);
    t.controller.abort();
  });
});

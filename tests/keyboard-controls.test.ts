// Checks shortcut routing, held-key cleanup, and overlay precedence.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createKeyboardControls,
  historyAction,
} from '../src/app/keyboard-controls';

/** Minimal target for testing editable and native control exclusions without a DOM. */
class TestElement {
  isContentEditable = false;
  constructor(readonly kind: 'canvas' | 'input' | 'button') {}
  /** Matches the target groups queried by the keyboard controller. */
  closest(selector: string): TestElement | null {
    if (this.kind === 'input' && selector.startsWith('input,')) return this;
    if (this.kind === 'button' && selector.startsWith('button,')) return this;
    return null;
  }
}

/** Dispatches a cancellable keyboard event at a simulated target. */
function dispatchKey(
  type: 'keydown' | 'keyup',
  key: string,
  code: string,
  target: TestElement,
  options: {
    repeat?: boolean;
    ctrlKey?: boolean;
    metaKey?: boolean;
    altKey?: boolean;
    shiftKey?: boolean;
  } = {},
): Event {
  const event = new Event(type, { cancelable: true });
  Object.defineProperties(event, {
    key: { value: key },
    code: { value: code },
    target: { value: target },
    repeat: { value: options.repeat ?? false },
    ctrlKey: { value: options.ctrlKey ?? false },
    metaKey: { value: options.metaKey ?? false },
    altKey: { value: options.altKey ?? false },
    shiftKey: { value: options.shiftKey ?? false },
  });
  window.dispatchEvent(event);
  return event;
}

beforeEach(() => {
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('Element', TestElement);
  vi.stubGlobal('HTMLElement', TestElement);
});
afterEach(() => vi.unstubAllGlobals());

describe('keyboard controls', () => {
  it('tracks drawing modifiers without taking keys from editable fields', () => {
    const lifetime = new AbortController();
    const keyboard = createKeyboardControls(lifetime.signal);
    const shifts: boolean[] = [],
      alts: boolean[] = [];
    keyboard.onShiftChange((held) => shifts.push(held));
    keyboard.onAltChange((held) => alts.push(held));
    const canvas = new TestElement('canvas');
    const input = new TestElement('input');
    dispatchKey('keydown', 'Shift', 'ShiftLeft', input);
    dispatchKey('keydown', 'Alt', 'AltLeft', input);
    expect(shifts).toEqual([]);
    expect(alts).toEqual([]);
    dispatchKey('keydown', 'Shift', 'ShiftLeft', canvas);
    dispatchKey('keydown', 'Alt', 'AltLeft', canvas);
    window.dispatchEvent(new Event('blur'));
    expect(shifts).toEqual([true, false]);
    expect(alts).toEqual([true, false]);
    lifetime.abort();
  });
  it('tracks Space, clears it on release and blur, and cleans up on disposal', () => {
    const lifetime = new AbortController();
    const keyboard = createKeyboardControls(lifetime.signal);
    const changes: boolean[] = [];
    keyboard.onSpaceChange((held) => changes.push(held));
    const canvas = new TestElement('canvas');
    expect(dispatchKey('keydown', ' ', 'Space', canvas).defaultPrevented).toBe(
      true,
    );
    dispatchKey('keyup', ' ', 'Space', canvas);
    dispatchKey('keydown', ' ', 'Space', canvas);
    window.dispatchEvent(new Event('blur'));
    expect(changes).toEqual([true, false, true, false]);
    lifetime.abort();
    expect(dispatchKey('keydown', ' ', 'Space', canvas).defaultPrevented).toBe(
      false,
    );
  });

  it('leaves Space and Enter to text fields and native buttons', () => {
    const lifetime = new AbortController();
    const keyboard = createKeyboardControls(lifetime.signal);
    const changes: boolean[] = [];
    keyboard.onSpaceChange((held) => changes.push(held));
    for (const target of [
      new TestElement('input'),
      new TestElement('button'),
    ]) {
      expect(
        dispatchKey('keydown', ' ', 'Space', target).defaultPrevented,
      ).toBe(false);
      expect(
        dispatchKey('keydown', 'Enter', 'Enter', target).defaultPrevented,
      ).toBe(false);
    }
    expect(changes).toEqual([]);
    lifetime.abort();
  });

  it('dismisses only the top overlay and lets editable fields own Escape', () => {
    const lifetime = new AbortController();
    const keyboard = createKeyboardControls(lifetime.signal);
    const canvas = new TestElement('canvas'),
      input = new TestElement('input');
    const outer = vi.fn(),
      inner = vi.fn();
    const removeOuter = keyboard.pushEscapeOverlay({ dismiss: outer });
    const removeInner = keyboard.pushEscapeOverlay({
      dismiss: () => {
        inner();
        removeInner();
      },
    });
    expect(
      dispatchKey('keydown', 'Escape', 'Escape', input).defaultPrevented,
    ).toBe(false);
    expect(
      dispatchKey('keydown', 'Escape', 'Escape', canvas).defaultPrevented,
    ).toBe(true);
    expect(inner).toHaveBeenCalledOnce();
    expect(
      dispatchKey('keydown', 'Escape', 'Escape', canvas, { repeat: true })
        .defaultPrevented,
    ).toBe(true);
    expect(outer).not.toHaveBeenCalled();
    dispatchKey('keydown', 'Escape', 'Escape', canvas);
    expect(outer).toHaveBeenCalledOnce();
    removeOuter();
    const search = vi.fn();
    keyboard.pushEscapeOverlay({
      dismiss: search,
      ownsEditableEscape: (target) => target === input,
    });
    expect(
      dispatchKey('keydown', 'Escape', 'Escape', input).defaultPrevented,
    ).toBe(true);
    expect(search).toHaveBeenCalledOnce();
    lifetime.abort();
  });

  it('allows explicitly permitted overlay commands while preserving text editing', () => {
    const lifetime = new AbortController();
    const keyboard = createKeyboardControls(lifetime.signal);
    const command = vi.fn(() => true);
    keyboard.registerCommand('Delete', command);
    keyboard.pushEscapeOverlay({
      dismiss: () => {},
      allowsCommand: (event) => event.code === 'Delete',
    });
    expect(
      dispatchKey('keydown', 'Delete', 'Delete', new TestElement('input'))
        .defaultPrevented,
    ).toBe(false);
    expect(command).not.toHaveBeenCalled();
    expect(
      dispatchKey('keydown', 'Delete', 'Delete', new TestElement('button'))
        .defaultPrevented,
    ).toBe(true);
    expect(command).toHaveBeenCalledOnce();
    lifetime.abort();
  });

  it('routes history through an overlay while leaving editable fields alone', () => {
    const lifetime = new AbortController();
    const keyboard = createKeyboardControls(lifetime.signal);
    const actions: string[] = [];
    const command = (event: KeyboardEvent) => {
      const action = historyAction(event);
      if (!action) return false;
      actions.push(action);
      return true;
    };
    keyboard.registerCommand('KeyZ', command);
    keyboard.registerCommand('KeyY', command);
    keyboard.pushEscapeOverlay({
      dismiss: () => {},
      allowsCommand: (event) => historyAction(event) !== undefined,
    });
    const button = new TestElement('button');
    const input = new TestElement('input');
    expect(
      dispatchKey('keydown', 'z', 'KeyZ', button, { metaKey: true })
        .defaultPrevented,
    ).toBe(true);
    expect(
      dispatchKey('keydown', 'z', 'KeyZ', button, {
        ctrlKey: true,
        shiftKey: true,
      }).defaultPrevented,
    ).toBe(true);
    expect(
      dispatchKey('keydown', 'y', 'KeyY', button, { ctrlKey: true })
        .defaultPrevented,
    ).toBe(true);
    expect(
      dispatchKey('keydown', 'z', 'KeyZ', input, { metaKey: true })
        .defaultPrevented,
    ).toBe(false);
    expect(
      dispatchKey('keydown', 'z', 'KeyZ', button, {
        ctrlKey: true,
        altKey: true,
      }).defaultPrevented,
    ).toBe(false);
    expect(actions).toEqual(['undo', 'redo', 'redo']);
    lifetime.abort();
  });

  it('only prevents a future command key when the registered action handles it', () => {
    const lifetime = new AbortController();
    const keyboard = createKeyboardControls(lifetime.signal);
    const canvas = new TestElement('canvas');
    const remove = keyboard.registerCommand('KeyR', () => true);
    expect(dispatchKey('keydown', 'r', 'KeyR', canvas).defaultPrevented).toBe(
      true,
    );
    remove();
    expect(dispatchKey('keydown', 'r', 'KeyR', canvas).defaultPrevented).toBe(
      false,
    );
    lifetime.abort();
  });

  it('repeats opted-in commands without taking arrow keys from inputs', () => {
    const lifetime = new AbortController();
    const keyboard = createKeyboardControls(lifetime.signal);
    const command = vi.fn(() => true);
    const remove = keyboard.registerCommand('ArrowUp', command, {
      allowRepeat: true,
    });
    const canvas = new TestElement('canvas');
    const input = new TestElement('input');
    expect(
      dispatchKey('keydown', 'ArrowUp', 'ArrowUp', canvas, { repeat: true })
        .defaultPrevented,
    ).toBe(true);
    expect(
      dispatchKey('keydown', 'ArrowUp', 'ArrowUp', input, { repeat: true })
        .defaultPrevented,
    ).toBe(false);
    expect(command).toHaveBeenCalledOnce();
    remove();
    expect(
      dispatchKey('keydown', 'ArrowUp', 'ArrowUp', canvas).defaultPrevented,
    ).toBe(false);
    lifetime.abort();
  });
});

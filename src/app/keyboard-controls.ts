// Centralizes editor shortcuts, held keys, and Escape overlay priority.

/** A command returns true only when it handled the key. */
export type KeyboardCommand = (event: KeyboardEvent) => boolean;

/** Identifies the editor's Undo and Redo shortcuts without handling text input. */
export function historyAction(
  event: KeyboardEvent,
): 'undo' | 'redo' | undefined {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
  if (event.code === 'KeyZ') return event.shiftKey ? 'redo' : 'undo';
  if (event.code === 'KeyY' && !event.shiftKey) return 'redo';
}

/** An overlay may explicitly own Escape from an editable field such as Search. */
export interface EscapeOverlay {
  readonly dismiss: () => void;
  readonly ownsEditableEscape?: (target: EventTarget | null) => boolean;
  readonly allowsCommand?: (event: KeyboardEvent) => boolean;
}

/** Shared keyboard controls for navigation, overlays, and future implemented commands. */
export interface KeyboardControls {
  registerCommand(
    code: string,
    command: KeyboardCommand,
    options?: { readonly allowRepeat?: boolean },
  ): () => void;
  onSpaceChange(listener: (held: boolean) => void): () => void;
  isSpaceHeld(): boolean;
  onShiftChange(listener: (held: boolean) => void): () => void;
  onAltChange(listener: (held: boolean) => void): () => void;
  onFocusLost(listener: () => void): () => void;
  pushEscapeOverlay(overlay: EscapeOverlay): () => void;
  deactivate(): void;
}

/** Identifies text-entry targets whose typing belongs to the field. */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return (
    Boolean(
      target.closest(
        'input, textarea, select, [contenteditable]:not([contenteditable="false"])',
      ),
    ) ||
    (target instanceof HTMLElement && target.isContentEditable)
  );
}

/** Preserves native Space activation for focused controls. */
function isKeyboardControl(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return (
    isEditableTarget(target) ||
    Boolean(
      target.closest(
        'button, a[href], summary, [role="button"], [tabindex]:not([tabindex="-1"])',
      ),
    )
  );
}

/** Installs one keyboard dispatcher for the editor lifetime. */
export function createKeyboardControls(
  signal: AbortSignal,
  isActive: () => boolean = () => true,
): KeyboardControls {
  const commands = new Map<
    string,
    { command: KeyboardCommand; allowRepeat: boolean }[]
  >();
  const spaceListeners = new Set<(held: boolean) => void>();
  const shiftListeners = new Set<(held: boolean) => void>();
  const altListeners = new Set<(held: boolean) => void>();
  const focusLostListeners = new Set<() => void>();
  const overlays: EscapeOverlay[] = [];
  let spaceHeld = false;
  let shiftHeld = false;
  let altHeld = false;

  /** Publishes held-Space changes only when the state changes. */
  function setSpaceHeld(held: boolean): void {
    if (spaceHeld === held) return;
    spaceHeld = held;
    spaceListeners.forEach((listener) => listener(held));
  }

  /** Publishes Shift transitions for active gestures without preventing typing. */
  function setShiftHeld(held: boolean): void {
    if (shiftHeld === held) return;
    shiftHeld = held;
    shiftListeners.forEach((listener) => listener(held));
  }

  /** Publishes Alt transitions for modifier-aware commands. */
  function setAltHeld(held: boolean): void {
    if (altHeld === held) return;
    altHeld = held;
    altListeners.forEach((listener) => listener(held));
  }

  /** Clears held keys and gestures when this editor stops receiving input. */
  function deactivate(): void {
    setSpaceHeld(false);
    setShiftHeld(false);
    setAltHeld(false);
    focusLostListeners.forEach((listener) => listener());
  }

  window.addEventListener(
    'keydown',
    (event) => {
      if (!isActive() || event.defaultPrevented) return;
      const overlay = overlays.at(-1);
      if (event.key === 'Shift' && !overlay && !isEditableTarget(event.target))
        setShiftHeld(true);
      if (event.key === 'Alt' && !overlay && !isEditableTarget(event.target))
        setAltHeld(true);
      if (event.key === 'Escape' && overlay) {
        if (
          isEditableTarget(event.target) &&
          !overlay.ownsEditableEscape?.(event.target)
        )
          return;
        event.preventDefault();
        // A held Escape must not dismiss successive overlays through key repeat.
        if (event.repeat) return;
        overlay.dismiss();
        return;
      }
      if (
        event.code === 'Space' &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !overlay &&
        !isKeyboardControl(event.target)
      ) {
        event.preventDefault();
        setSpaceHeld(true);
        return;
      }
      // Tab and native control activation never become editor commands.
      if (
        isEditableTarget(event.target) ||
        (overlay && !overlay.allowsCommand?.(event)) ||
        event.code === 'Tab' ||
        ((event.code === 'Space' || event.code === 'Enter') &&
          isKeyboardControl(event.target))
      )
        return;
      const registered = commands.get(event.code);
      if (!registered) return;
      for (let index = registered.length - 1; index >= 0; index--) {
        const entry = registered[index];
        if (event.repeat && !entry.allowRepeat) continue;
        if (entry.command(event)) {
          event.preventDefault();
          return;
        }
      }
    },
    { signal },
  );
  window.addEventListener(
    'keyup',
    (event) => {
      if (!isActive()) return;
      if (event.key === 'Shift') setShiftHeld(event.shiftKey);
      if (event.key === 'Alt') setAltHeld(event.altKey);
      if (event.code === 'Space' && spaceHeld) {
        event.preventDefault();
        setSpaceHeld(false);
      }
    },
    { signal },
  );
  window.addEventListener('blur', deactivate, { signal });
  signal.addEventListener(
    'abort',
    () => {
      setSpaceHeld(false);
      setShiftHeld(false);
      setAltHeld(false);
      commands.clear();
      spaceListeners.clear();
      shiftListeners.clear();
      altListeners.clear();
      focusLostListeners.clear();
      overlays.length = 0;
    },
    { once: true },
  );

  return {
    deactivate,
    /** Registers an implemented command and returns its unregister function. */
    registerCommand(code, command, options) {
      const registered = commands.get(code) ?? [];
      const entry = { command, allowRepeat: options?.allowRepeat ?? false };
      registered.push(entry);
      commands.set(code, registered);
      return () => {
        const index = registered.indexOf(entry);
        if (index >= 0) registered.splice(index, 1);
        if (!registered.length && commands.get(code) === registered)
          commands.delete(code);
      };
    },
    /** Observes Space navigation state and returns an unsubscribe function. */
    onSpaceChange(listener) {
      spaceListeners.add(listener);
      return () => spaceListeners.delete(listener);
    },
    /** Reads the current pan modifier without exposing mutable state. */
    isSpaceHeld() {
      return spaceHeld;
    },
    /** Observes Shift changes during drawing and resizing. */
    onShiftChange(listener) {
      shiftListeners.add(listener);
      return () => shiftListeners.delete(listener);
    },
    /** Observes Alt modifier changes for editor commands. */
    onAltChange(listener) {
      altListeners.add(listener);
      return () => altListeners.delete(listener);
    },
    /** Observes focus loss for non-keyboard navigation cleanup. */
    onFocusLost(listener) {
      focusLostListeners.add(listener);
      return () => focusLostListeners.delete(listener);
    },
    /** Gives the most recently opened overlay first refusal on Escape. */
    pushEscapeOverlay(overlay) {
      setSpaceHeld(false);
      setShiftHeld(false);
      setAltHeld(false);
      overlays.push(overlay);
      return () => {
        const index = overlays.indexOf(overlay);
        if (index >= 0) overlays.splice(index, 1);
      };
    },
  };
}

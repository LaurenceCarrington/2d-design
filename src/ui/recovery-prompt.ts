// Offers optional local project recovery without interrupting the current tool.

/** The prompt reports storage failures and lets the user retry or dismiss it. */
export interface RecoveryPrompt {
  readonly element: HTMLElement;
  show(): void;
  hide(): void;
  report(message: string): void;
}

/** Creates a keyboard-accessible, non-blocking first-use choice. */
export function createRecoveryPrompt(
  enable: () => Promise<void>,
  decline: () => void,
  signal: AbortSignal,
): RecoveryPrompt {
  const panel = document.createElement('section');
  panel.className = 'recovery-prompt';
  panel.hidden = true;
  panel.setAttribute('role', 'region');
  panel.setAttribute('aria-labelledby', 'recovery-prompt-title');
  const title = document.createElement('h2');
  title.id = 'recovery-prompt-title';
  title.textContent = 'Keep a local backup?';
  const detail = document.createElement('p');
  detail.textContent =
    'Automatically save your edits in this browser so you can recover them after a crash or work offline.';
  const note = document.createElement('p');
  note.className = 'recovery-note';
  note.textContent =
    'Your work stays on this device. Browser data can be cleared, so remember to save your project files too.';
  const message = document.createElement('p');
  message.className = 'recovery-error';
  message.setAttribute('role', 'status');
  message.hidden = true;
  const actions = document.createElement('div');
  actions.className = 'recovery-actions';
  const later = document.createElement('button');
  later.type = 'button';
  later.textContent = 'Not now';
  const allow = document.createElement('button');
  allow.type = 'button';
  allow.className = 'recovery-enable';
  allow.textContent = 'Enable local recovery';
  actions.append(later, allow);
  panel.append(title, detail, note, message, actions);
  let reporting = false;
  later.addEventListener(
    'click',
    () => {
      if (!reporting) decline();
      panel.hidden = true;
    },
    { signal },
  );
  allow.addEventListener(
    'click',
    () => {
      allow.disabled = true;
      message.hidden = true;
      void enable()
        .then(() => {
          panel.hidden = true;
        })
        .catch((error: unknown) => {
          message.textContent =
            error instanceof Error
              ? error.message
              : 'Local recovery could not be enabled. Please try again.';
          message.hidden = false;
        })
        .finally(() => {
          allow.disabled = false;
        });
    },
    { signal },
  );
  return {
    element: panel,
    /** Displays the choice without stealing focus from the user's current task. */
    show() {
      reporting = false;
      title.textContent = 'Keep a local backup?';
      detail.hidden = false;
      note.hidden = false;
      message.hidden = true;
      later.textContent = 'Not now';
      allow.textContent = 'Enable local recovery';
      panel.hidden = false;
    },
    /** Hides the choice after it is handled elsewhere. */
    hide() {
      panel.hidden = true;
    },
    /** Makes a failed autosave visible so the user can save a project file. */
    report(text) {
      reporting = true;
      title.textContent = 'Local recovery needs attention';
      detail.hidden = true;
      note.hidden = true;
      later.textContent = 'Dismiss';
      allow.textContent = 'Try again';
      message.textContent = text;
      message.hidden = false;
      panel.hidden = false;
    },
  };
}

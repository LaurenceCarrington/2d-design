// Tracks keyboard navigation and pointer use for composite focus styling.

import { isEditableTarget } from '../app/keyboard-controls';

/** Tracks pointer use and keyboard navigation without treating text entry as navigation. */
export function trackInputModality(signal: AbortSignal): void {
  // Default to keyboard styling for focus initiated by assistive technology.
  document.documentElement.dataset.inputModality = 'keyboard';
  document.addEventListener(
    'pointerdown',
    () => {
      document.documentElement.dataset.inputModality = 'pointer';
    },
    { capture: true, signal },
  );
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const navigationKey = event.key === 'Tab';
      const activationKey =
        (event.key === 'Enter' || event.key === ' ') &&
        !isEditableTarget(event.target);
      if (navigationKey || activationKey) {
        document.documentElement.dataset.inputModality = 'keyboard';
      }
    },
    { capture: true, signal },
  );
}

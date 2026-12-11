// Displays the shared editor colour picker in the movable solid-fill panel.
import { createFillPanel } from './fill-panel';
import { createColourPicker } from './colour-picker';
import type { ToolState } from '../app/tool-state';

/** Creates a screen-space panel with HSV and opacity controls. */
export function createFillColourPanel(
  tools: ToolState,
  signal: AbortSignal,
): {
  element: HTMLElement;
  open: (anchor: HTMLElement) => void;
  close: () => void;
} {
  const panel = createFillPanel('Fill colour', signal);
  const picker = createColourPicker(
    panel.content,
    tools.getFill(),
    ({ color, opacity }) => tools.setFill(color, opacity),
    signal,
  );
  return {
    element: panel.element,
    /** Opens the picker with the currently selected solid fill. */
    open(anchor) {
      picker.setColour(tools.getFill());
      panel.open(anchor);
    },
    close: panel.close,
  };
}

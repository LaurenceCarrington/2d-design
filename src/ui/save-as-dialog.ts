// Configures the shared download dialog for editable projects and exports.
import type { DesignDocument } from '../document/document';
import type { KeyboardControls } from '../app/keyboard-controls';
import type { Workspace } from '../rendering/workspace';
import { createExportDialog, type ExportDialog } from './export-dialog';

/** Creates Save As with project and artwork formats using the shared export flow. */
export function createSaveAsDialog(
  document: DesignDocument,
  workspace: Workspace,
  keyboard: KeyboardControls,
  getName: () => string,
  restoreFocus: () => void,
  signal: AbortSignal,
  onProjectDownload: () => void,
): ExportDialog {
  return createExportDialog(
    document,
    workspace,
    keyboard,
    getName,
    restoreFocus,
    signal,
    'save-as',
    onProjectDownload,
  );
}

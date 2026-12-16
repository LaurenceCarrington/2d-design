// Copies editable document objects through the browser clipboard.
import type { DesignDocument, RectangleObject } from '../document/document';
import { parseProject, serializeProject } from '../io/project-json';
import type { Workspace } from '../rendering/workspace';
import { isEditableTarget } from './keyboard-controls';
import type { SelectionState } from './selection-state';
import type { ToolState } from './tool-state';

/** Consecutive pastes of the same clipboard data advance together across documents. */
export interface PasteTracker {
  contents: string;
  count: number;
}

/** Installs native copy and paste handling without overriding text editing. */
export function installClipboard(
  design: DesignDocument,
  tools: ToolState,
  selection: SelectionState,
  workspace: Workspace,
  sourceId: string,
  tracker: PasteTracker,
  isActive: () => boolean,
  signal: AbortSignal,
): void {
  /** Leaves editable fields, modal dialogs and inactive documents to the browser. */
  function canHandle(event: ClipboardEvent): boolean {
    return (
      isActive() &&
      !!event.clipboardData &&
      !isEditableTarget(event.target) &&
      !document.querySelector('dialog[open]')
    );
  }

  window.addEventListener(
    'copy',
    (event) => {
      if (
        !canHandle(event) ||
        tools.getActive() !== 'select' ||
        window.getSelection()?.toString()
      )
        return;
      workspace.cancelGesture();
      const selected = new Set(selection.getSelectedIds());
      const objects = design.objects.filter(
        (item) => selected.has(item.id) && design.canEditLayer(item.layerId),
      );
      if (!objects.length) return;
      const payload = {
        format: '2d-design-clipboard',
        version: 1,
        sourceId,
        // Serialize only the selection and keep the normalized fields required by paste.
        project: JSON.parse(
          serializeProject(
            {
              objects,
              layers: design.layers,
              unit: design.unit,
              activeLayerId: design.activeLayerId,
            },
            'Clipboard',
          ),
        ),
      };
      event.clipboardData!.setData('text/plain', JSON.stringify(payload));
      event.preventDefault();
    },
    { signal },
  );

  window.addEventListener(
    'paste',
    (event) => {
      if (!canHandle(event)) return;
      const contents = event.clipboardData!.getData('text/plain');
      let items: readonly RectangleObject[];
      let sameDocument: boolean;
      try {
        const payload: unknown = JSON.parse(contents);
        if (!payload || typeof payload !== 'object' || Array.isArray(payload))
          return;
        const record = payload as Record<string, unknown>;
        if (
          record.format !== '2d-design-clipboard' ||
          record.version !== 1 ||
          typeof record.sourceId !== 'string'
        )
          return;
        items = parseProject(JSON.stringify(record.project)).objects;
        sameDocument = record.sourceId === sourceId;
      } catch {
        return;
      }
      if (!items.length) return;
      const destinations = items.map((item) => ({
        ...item,
        layerId:
          sameDocument && design.canEditLayer(item.layerId)
            ? item.layerId
            : design.activeLayerId,
      }));
      if (destinations.some((item) => !design.canEditLayer(item.layerId)))
        return;
      workspace.cancelGesture();
      // A fixed 5 mm step makes each successive copy visible without rounding geometry.
      const nextCount = contents === tracker.contents ? tracker.count + 1 : 1;
      const ids = design.pasteObjects(destinations, nextCount * 5);
      if (!ids.length) return;
      tracker.contents = contents;
      tracker.count = nextCount;
      tools.setActive('select');
      selection.setSelectedIds(ids);
      event.preventDefault();
    },
    { signal },
  );
}

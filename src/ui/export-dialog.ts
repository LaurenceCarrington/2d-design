// Provides shared Save As and Export dialogs for project and artwork downloads.
import type { DesignDocument } from '../document/document';
import type { KeyboardControls } from '../app/keyboard-controls';
import type { Workspace } from '../rendering/workspace';
import { exportSvg, snapshotForExport } from '../io/export-svg';
import { exportDxf } from '../io/export-dxf';
import { exportPng } from '../io/export-png';
import { exportPdf } from '../io/export-pdf';
import { downloadBlob } from '../io/download';
import { serializeProject } from '../io/project-json';
import { createInfoHeader } from './info-header';
import { createEditorDropdown } from './editor-dropdown';

/** Supported artwork and project download formats. */
type DownloadFormat = 'json' | 'svg' | 'dxf' | 'pdf' | 'png';

/** An export dialog and its user-triggered opening action. */
export interface ExportDialog {
  readonly element: HTMLDialogElement;
  open(): void;
}

/** Artwork download rules shared by both file dialogs. */
const ARTWORK_DETAILS =
  'Visible layers only. SVG, PDF and transparent PNG show line styles and fit the artwork with at least a 0.5 mm margin. PDF curves are approximated within 0.01 mm. DXF uses continuous geometry in millimetres with the CAD Y axis.';

/** Creates an accessible download dialog independent of the document viewport. */
export function createExportDialog(
  documentModel: DesignDocument,
  workspace: Workspace,
  keyboard: KeyboardControls,
  getName: () => string,
  restoreFocus: () => void,
  signal: AbortSignal,
  mode: 'export' | 'save-as' = 'export',
  onProjectDownload?: () => void,
): ExportDialog {
  const isSaveAs = mode === 'save-as';
  const title = isSaveAs ? 'Save As' : 'Export';
  const prefix = isSaveAs ? 'save-as' : 'export';
  const dialog = document.createElement('dialog');
  dialog.className = `file-dialog ${prefix}-dialog`;
  dialog.id = `${prefix}-dialog`;
  dialog.setAttribute('aria-labelledby', `${prefix}-dialog-title`);
  const header = createInfoHeader(
    title,
    `${prefix}-dialog-title`,
    `${title} details`,
    `${prefix}-info-tooltip`,
    isSaveAs
      ? `JSON saves the editable project, including hidden layers. ${ARTWORK_DETAILS}`
      : ARTWORK_DETAILS,
  );
  const form = document.createElement('form');
  const nameLabel = document.createElement('label');
  nameLabel.textContent = 'File name';
  nameLabel.htmlFor = `${prefix}-name`;
  const name = document.createElement('input');
  name.id = `${prefix}-name`;
  name.type = 'text';
  name.required = true;
  name.autocomplete = 'off';
  const formatLabel = document.createElement('label');
  formatLabel.textContent = 'Format';
  formatLabel.htmlFor = `${prefix}-format`;
  const format = createEditorDropdown<DownloadFormat>({
    id: `${prefix}-format`,
    label: 'Format',
    values: [
      ...(isSaveAs
        ? [{ value: 'json' as const, label: '2D Design project (.json)' }]
        : []),
      { value: 'svg', label: 'SVG' },
      { value: 'dxf', label: 'DXF' },
      { value: 'pdf', label: 'PDF' },
      { value: 'png', label: 'PNG' },
    ],
    dialog,
    keyboard,
    signal,
    onChange: (value) => {
      dpiField.hidden = value !== 'png';
      error.hidden = true;
    },
    onTabOut: (backward) =>
      (backward ? name : dpiField.hidden ? cancel : dpi).focus(),
  });
  const dpiField = document.createElement('div');
  dpiField.className = 'export-field';
  dpiField.hidden = true;
  const dpiLabel = document.createElement('label');
  dpiLabel.textContent = 'Resolution (DPI)';
  dpiLabel.htmlFor = `${prefix}-dpi`;
  const dpi = document.createElement('input');
  dpi.id = `${prefix}-dpi`;
  dpi.type = 'number';
  dpi.min = '1';
  dpi.max = '2400';
  dpi.step = '1';
  dpi.value = '300';
  dpiField.append(dpiLabel, dpi);
  const error = document.createElement('p');
  error.className = 'export-error';
  error.setAttribute('role', 'alert');
  error.hidden = true;
  const nameField = document.createElement('div');
  nameField.className = 'export-field';
  nameField.append(nameLabel, name);
  const formatField = document.createElement('div');
  formatField.className = 'export-field';
  formatField.append(formatLabel, format.element);
  const actions = document.createElement('div');
  actions.className = 'export-actions';
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.textContent = 'Cancel';
  const submit = document.createElement('button');
  submit.type = 'submit';
  submit.textContent = isSaveAs ? 'Save' : 'Export';
  submit.className = 'export-submit';
  actions.append(cancel, submit);
  form.append(nameField, formatField, dpiField, error, actions);
  dialog.append(header, form);
  let unregisterEscape: (() => void) | undefined;
  let run = 0;

  /** Closes the dialog and invalidates any pending asynchronous PNG export. */
  function close(focus = true): void {
    run++;
    format.close();
    unregisterEscape?.();
    unregisterEscape = undefined;
    if (dialog.open) dialog.close();
    submit.disabled = false;
    if (focus && !signal.aborted) restoreFocus();
  }
  /** Chooses a filename without letting path separators escape the download name. */
  function filename(value: string, extension: string): string {
    const clean = value
      .trim()
      .replace(/[\\/<>:"|?*\u0000-\u001f]/g, '_')
      .replace(
        isSaveAs ? /\.(json|svg|dxf|pdf|png)$/i : /\.(svg|dxf|pdf|png)$/i,
        '',
      )
      .trim();
    if (!clean) throw new Error('Enter a file name.');
    return `${clean}.${extension}`;
  }
  cancel.addEventListener('click', () => close(), { signal });
  dialog.addEventListener(
    'cancel',
    (event) => {
      event.preventDefault();
      close();
    },
    { signal },
  );
  dialog.addEventListener(
    'click',
    (event) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      )
        close();
    },
    { signal },
  );
  dialog.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Tab') return;
      const controls = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'input:not([disabled]), select:not([disabled]), button:not([disabled])',
        ),
      ).filter(
        (element) =>
          element.tabIndex >= 0 && element.getClientRects().length > 0,
      );
      if (!controls.length) return;
      if (event.shiftKey && document.activeElement === controls[0]) {
        event.preventDefault();
        controls.at(-1)!.focus();
      } else if (
        !event.shiftKey &&
        document.activeElement === controls.at(-1)
      ) {
        event.preventDefault();
        controls[0].focus();
      }
    },
    { signal },
  );
  form.addEventListener(
    'submit',
    async (event) => {
      event.preventDefault();
      if (submit.disabled) return;
      const ticket = ++run;
      submit.disabled = true;
      error.hidden = true;
      try {
        const kind = format.getValue();
        if (
          kind !== 'svg' &&
          kind !== 'dxf' &&
          kind !== 'pdf' &&
          kind !== 'png' &&
          !(isSaveAs && kind === 'json')
        )
          throw new Error('Choose a supported format.');
        const outputName = filename(name.value, kind);
        workspace.cancelGesture();
        let blob: Blob;
        if (kind === 'json') {
          blob = new Blob(
            [serializeProject(documentModel, outputName.slice(0, -5))],
            {
              type: 'application/json',
            },
          );
        } else {
          const snapshot = snapshotForExport(documentModel);
          blob =
            kind === 'svg'
              ? new Blob([exportSvg(snapshot)], {
                  type: 'image/svg+xml;charset=utf-8',
                })
              : kind === 'dxf'
                ? new Blob([exportDxf(snapshot)], {
                    type: 'application/dxf;charset=utf-8',
                  })
                : kind === 'pdf'
                  ? new Blob([exportPdf(snapshot)], { type: 'application/pdf' })
                  : await exportPng(snapshot, dpi.valueAsNumber);
        }
        if (ticket !== run || !dialog.open) return;
        downloadBlob(blob, outputName);
        if (kind === 'json') onProjectDownload?.();
        close();
      } catch (problem) {
        if (ticket !== run || !dialog.open) return;
        error.textContent =
          problem instanceof Error
            ? problem.message
            : 'Could not create this file.';
        error.hidden = false;
      } finally {
        if (ticket === run) submit.disabled = false;
      }
    },
    { signal },
  );
  signal.addEventListener('abort', () => close(false), { once: true });
  return {
    element: dialog,
    /** Opens the dialog from the File menu and focuses its filename field. */
    open() {
      if (dialog.open) return;
      workspace.cancelGesture();
      name.value = getName();
      error.hidden = true;
      dpiField.hidden = format.getValue() !== 'png';
      dialog.showModal();
      unregisterEscape = keyboard.pushEscapeOverlay({
        dismiss: () => close(),
        ownsEditableEscape: (target) =>
          target instanceof Node && dialog.contains(target),
      });
      name.focus();
      name.select();
    },
  };
}

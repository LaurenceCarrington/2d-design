// Manages independent documents and optional local recovery in one editor window.
import { createDocument } from '../document/document';
import { detachLegacyFills } from '../document/detach-legacy-fills';
import { createWorkspace } from '../rendering/workspace';
import { createPlaceholderButtons } from '../ui/placeholder-buttons';
import { trackInputModality } from '../ui/input-modality';
import { installTooltips } from '../ui/tooltip';
import {
  createKeyboardControls,
  type KeyboardControls,
} from './keyboard-controls';
import { createToolState } from './tool-state';
import { createSelectionState } from './selection-state';
import { createGuideSettingsState } from './guide-settings';
import { createGridSettingsState } from './grid-settings';
import { createThemeSettingsState } from './theme-settings';
import { createInterfaceSettings } from './interface-settings';
import { installClipboard } from './clipboard';
import { createDeleteConfirmation } from '../ui/delete-confirmation';
import { createRecoveryPrompt } from '../ui/recovery-prompt';
import { createProjectRecovery } from './project-recovery';
import {
  parseProject,
  serializeProject,
  type ProjectJson,
} from '../io/project-json';
import {
  isPickerCancellation,
  pickProjectToOpen,
  pickProjectToSave,
  requestProjectWrite,
  supportsProjectOpenPicker,
  writeProjectFile,
  type ProjectFileHandle,
} from '../io/project-file';

/** One retained editor and its independent document lifetime. */
interface DocumentEditor {
  readonly panel: HTMLElement;
  name: string;
  readonly lifetime: AbortController;
  readonly keyboard: KeyboardControls;
  readonly closeAll: () => void;
  readonly recoverySnapshot: () => string;
  readonly rename: (name: string) => void;
  readonly hasUnsavedChanges: () => boolean;
}

/** File handle and last-seen contents for safe subsequent saves. */
interface ProjectFileAssociation {
  readonly handle: ProjectFileHandle;
  readonly contents: string;
}

/** Makes control IDs and their accessibility references unique across documents. */
function namespaceControls(
  controls: DocumentFragment,
  documentNumber: number,
): void {
  if (documentNumber === 1) return;
  const ids = new Map<string, string>();
  controls.querySelectorAll<HTMLElement>('[id]').forEach((element) => {
    const id = element.id;
    const uniqueId = `${id}--document-${documentNumber}`;
    ids.set(id, uniqueId);
    element.id = uniqueId;
  });
  controls
    .querySelectorAll<HTMLElement>(
      '[aria-controls], [aria-labelledby], [aria-describedby], [for]',
    )
    .forEach((element) => {
      for (const attribute of [
        'aria-controls',
        'aria-labelledby',
        'aria-describedby',
        'for',
      ]) {
        const value = element.getAttribute(attribute);
        if (value)
          element.setAttribute(
            attribute,
            value
              .split(/\s+/)
              .map((id) => ids.get(id) ?? id)
              .join(' '),
          );
      }
    });
}

/** Mounts the document manager and returns an idempotent cleanup function. */
export function mountEditor(root: HTMLElement): () => void {
  const lifetime = new AbortController();
  const gridSettings = createGridSettingsState();
  const guides = createGuideSettingsState();
  const themeSettings = createThemeSettingsState(lifetime.signal);
  const interfaceSettings = createInterfaceSettings(lifetime.signal);
  trackInputModality(lifetime.signal);
  installTooltips(lifetime.signal);
  const deleteConfirmation = createDeleteConfirmation(lifetime.signal);
  root.append(deleteConfirmation.element);
  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = '.json,application/json';
  fileInput.hidden = true;
  root.append(fileInput);
  const editors: DocumentEditor[] = [];
  let nextDocumentNumber = 1;
  let active: DocumentEditor | undefined;
  let disposed = false;
  const pasteTracker = { contents: '', count: 0 };
  let restoring = true;
  const recovery = createProjectRecovery(
    () => ({
      projects: editors.map((editor) => editor.recoverySnapshot()),
      activeIndex: Math.max(0, editors.indexOf(active!)),
    }),
    (message) => recoveryPrompt.report(message),
    () =>
      editors.map((editor) => ({
        name: editor.name,
        active: editor === active,
      })),
    (index) => {
      const editor = editors[index];
      if (editor) activate(editor);
    },
    (project) => addDocument(project),
    closeProject,
    (index, name) => editors[index]?.rename(name),
  );
  const recoveryPrompt = createRecoveryPrompt(
    () => recovery.setEnabled(true),
    () => {
      void recovery.setEnabled(false).catch(() => {});
    },
    lifetime.signal,
  );
  root.append(recoveryPrompt.element);
  if (!recovery.hasChoice()) recoveryPrompt.show();
  let lastRecoveryChoice = recovery.hasChoice();
  let lastRecoveryEnabled = recovery.isEnabled();
  const unsubscribeRecoveryChoice = recovery.subscribe(() => {
    if (
      lastRecoveryChoice !== recovery.hasChoice() ||
      lastRecoveryEnabled !== recovery.isEnabled()
    )
      recoveryPrompt.hide();
    lastRecoveryChoice = recovery.hasChoice();
    lastRecoveryEnabled = recovery.isEnabled();
  });
  lifetime.signal.addEventListener('abort', unsubscribeRecoveryChoice, {
    once: true,
  });

  /** Shows the browser's file chooser in response to the Open command. */
  async function chooseProject(): Promise<void> {
    if (!supportsProjectOpenPicker()) {
      fileInput.value = '';
      fileInput.click();
      return;
    }
    try {
      const handle = await pickProjectToOpen();
      if (!handle || disposed) return;
      const file = await handle.getFile();
      await openProject(file, handle);
    } catch (error) {
      if (!disposed && !isPickerCancellation(error))
        window.alert('Could not open the selected project file.');
    }
  }

  /** Reads and validates a chosen file before adding a new document. */
  async function openProject(
    file: File,
    handle?: ProjectFileHandle,
  ): Promise<void> {
    let contents: string;
    try {
      contents = await file.text();
    } catch {
      if (!disposed) window.alert('Could not read the selected project file.');
      return;
    }
    if (disposed) return;
    let project: ProjectJson;
    try {
      project = parseProject(contents);
    } catch (error) {
      window.alert(
        error instanceof Error
          ? error.message
          : 'Could not open the selected project.',
      );
      return;
    }
    addDocument(project, handle ? { handle, contents } : undefined);
  }
  fileInput.addEventListener(
    'change',
    () => {
      const file = fileInput.files?.[0];
      fileInput.value = '';
      if (file) void openProject(file);
    },
    { signal: lifetime.signal },
  );

  /** Gives open documents distinct labels without changing the saved file. */
  function uniqueName(requested: string, exclude?: DocumentEditor): string {
    let name = requested;
    let suffix = 2;
    while (editors.some((editor) => editor !== exclude && editor.name === name))
      name = `${requested} (${suffix++})`;
    return name;
  }

  /** Reflects a newly chosen filename in the document's accessible label. */
  function updateDocumentName(editor: DocumentEditor, requested: string): void {
    editor.name = uniqueName(requested, editor);
    editor.panel.setAttribute('aria-label', editor.name);
    recovery.changed();
    recovery.projectsChanged();
  }

  /** Switches documents without discarding their geometry, view, or history. */
  function activate(editor: DocumentEditor): void {
    if (active !== editor) {
      if (active) {
        active.closeAll();
        active.keyboard.deactivate();
        active.panel.hidden = true;
      }
      active = editor;
      editor.panel.hidden = false;
      if (!restoring) {
        recovery.changed();
        recovery.projectsChanged();
      }
    }
  }

  /** Close a retained editor only after confirmation, leaving its saved file untouched. */
  function closeProject(index: number, trigger: HTMLButtonElement): void {
    const editor = editors[index];
    if (!editor || !active) return;
    deleteConfirmation.open(
      trigger,
      active.keyboard,
      `Close “${editor.name}”? Unsaved changes will be lost. Saved files will stay on disk.`,
      () => {
        const position = editors.indexOf(editor);
        if (position < 0) return;
        active?.closeAll();
        editors.splice(position, 1);
        editor.lifetime.abort();
        editor.panel.remove();
        if (active === editor) {
          active = undefined;
          if (editors.length)
            activate(editors[Math.min(position, editors.length - 1)]);
          else newDocument();
        } else {
          recovery.changed();
          recovery.projectsChanged();
        }
        active?.panel
          .querySelector<HTMLButtonElement>('[aria-label="File"]')
          ?.focus();
      },
      'Close project',
    );
  }

  /** Creates an editor for a blank or validated project without replacing other documents. */
  function addDocument(
    project?: ProjectJson,
    initialFile?: ProjectFileAssociation,
  ): void {
    // Never reuse IDs or names while other documents remain open.
    const number = nextDocumentNumber++;
    const panel = document.createElement('section');
    panel.className = 'document-editor';
    panel.id = `document-panel-${number}`;
    panel.setAttribute('role', 'region');
    let projectName = project?.name ?? `Untitled ${number}`;
    const name = uniqueName(projectName);
    panel.setAttribute('aria-label', name);
    panel.hidden = true;

    const documentLifetime = new AbortController();
    const keyboard = createKeyboardControls(
      documentLifetime.signal,
      () => !panel.hidden,
    );
    const design = createDocument(
      project ? detachLegacyFills(project) : undefined,
    );
    /** Retain immutable records so a later timer cannot capture a live pointer gesture. */
    function committedState() {
      return {
        unit: design.unit,
        objects: design.objects.slice(),
        layers: design.layers.slice(),
        activeLayerId: design.activeLayerId,
      };
    }
    let committed = committedState();
    let saved = committed;
    let savedName = projectName;
    /** Compare only on navigation or close so undoing to the saved design clears the warning. */
    function hasUnsavedChanges(): boolean {
      return (
        savedName !== projectName ||
        (saved !== committed &&
          serializeProject(saved, projectName) !==
            serializeProject(committed, projectName))
      );
    }
    let recoveryContents: string | undefined;
    const unsubscribeRecovery = design.subscribeCommitted(() => {
      committed = committedState();
      recoveryContents = undefined;
      if (!restoring) recovery.changed();
    });
    documentLifetime.signal.addEventListener('abort', unsubscribeRecovery, {
      once: true,
    });
    const tools = createToolState();
    // Opened artwork is immediately available for selection and editing.
    if (project) tools.setActive('select');
    const selection = createSelectionState();
    const workspace = createWorkspace(
      design,
      keyboard,
      tools,
      selection,
      gridSettings,
      guides,
      documentLifetime.signal,
    );
    installClipboard(
      design,
      tools,
      selection,
      workspace,
      crypto.randomUUID(),
      pasteTracker,
      () => !panel.hidden,
      documentLifetime.signal,
    );
    let editor: DocumentEditor;
    let file = initialFile;
    let saving = false;

    /** Saves to the associated file, asking for a destination on the first save. */
    async function saveDocument(): Promise<boolean> {
      if (saving) return false;
      saving = true;
      workspace.cancelGesture();
      try {
        const chooseLocation = file === undefined;
        const handle = chooseLocation
          ? await pickProjectToSave(projectName)
          : file!.handle;
        if (documentLifetime.signal.aborted) return false;
        if (!chooseLocation && file) {
          await requestProjectWrite(handle);
          const diskContents = await (await handle.getFile()).text();
          if (
            diskContents !== file.contents &&
            !window.confirm(
              'This file has changed outside this document. Overwrite those changes?',
            )
          )
            return false;
        }
        const nextName = chooseLocation
          ? handle.name.replace(/\.json$/i, '').trim() || projectName
          : projectName;
        const writing = committed;
        const contents = serializeProject(writing, nextName);
        if (documentLifetime.signal.aborted) return false;
        await writeProjectFile(handle, contents);
        if (documentLifetime.signal.aborted) return false;
        file = { handle, contents };
        saved = writing;
        savedName = nextName;
        if (chooseLocation) {
          projectName = nextName;
          recoveryContents = undefined;
          updateDocumentName(editor, projectName);
        }
        return true;
      } catch (error) {
        if (!documentLifetime.signal.aborted && !isPickerCancellation(error))
          window.alert(
            error instanceof Error
              ? `Could not save the project: ${error.message}`
              : 'Could not save the project.',
          );
        return false;
      } finally {
        saving = false;
      }
    }
    const ui = createPlaceholderButtons(
      keyboard,
      documentLifetime.signal,
      design,
      tools,
      selection,
      workspace,
      gridSettings,
      themeSettings,
      interfaceSettings,
      deleteConfirmation,
      newDocument,
      saveDocument,
      chooseProject,
      () => projectName,
      recovery,
      () => {
        saved = committed;
        savedName = projectName;
      },
    );
    namespaceControls(ui.controls, number);
    panel.append(workspace.element, ui.controls);
    editor = {
      panel,
      name,
      lifetime: documentLifetime,
      keyboard,
      closeAll: ui.closeAll,
      hasUnsavedChanges,
      /** Rename the project while preserving its existing disk handle. */
      rename(requested) {
        const next = requested.trim();
        if (!next || next === editor.name || saving) return;
        projectName = uniqueName(next, editor);
        recoveryContents = undefined;
        updateDocumentName(editor, projectName);
      },
      recoverySnapshot: () =>
        (recoveryContents ??= serializeProject(committed, projectName)),
    };
    editors.push(editor);
    root.append(panel);
    activate(editor);
  }

  /** Creates a new blank document from the File menu. */
  function newDocument(): void {
    addDocument();
  }

  // Do not create a blank snapshot until any previous workspace has been read.
  void recovery
    .initialize()
    .then((saved) => {
      if (disposed) return;
      if (saved) {
        saved.projects.forEach((project) => addDocument(project));
        activate(editors[saved.activeIndex]);
      } else newDocument();
      restoring = false;
      recovery.changed();
      recovery.projectsChanged();
    })
    .catch((error: unknown) => {
      if (disposed) return;
      recovery.protectExisting();
      newDocument();
      restoring = false;
      recoveryPrompt.report(
        error instanceof Error
          ? error.message
          : 'Local recovery could not be opened.',
      );
    });

  /** Removes editor listeners, observers, and mounted documents. */
  function dispose(): void {
    if (disposed) return;
    disposed = true;
    recovery.dispose();
    for (const editor of editors) editor.lifetime.abort();
    lifetime.abort();
    root.replaceChildren();
  }
  // Check hidden projects too. A queued or failed recovery write cannot protect them yet.
  window.addEventListener(
    'beforeunload',
    (event) => {
      if (
        recovery.isBackedUp() ||
        !editors.some((editor) => editor.hasUnsavedChanges())
      )
        return;
      event.preventDefault();
      event.returnValue = true;
    },
    { signal: lifetime.signal },
  );
  // Keep the editor alive when the browser puts the page in the back-forward cache.
  window.addEventListener(
    'pagehide',
    (event) => {
      if (!event.persisted) dispose();
    },
    { signal: lifetime.signal },
  );
  return dispose;
}

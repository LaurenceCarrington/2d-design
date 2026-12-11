// Opens and writes JSON projects using browser file handles.

/** The browser file operations needed by an open project. */
export interface ProjectFileHandle {
  readonly name: string;
  getFile(): Promise<File>;
  createWritable(): Promise<{
    write(contents: string): Promise<void>;
    close(): Promise<void>;
    abort(): Promise<void>;
  }>;
  requestPermission?(options: { mode: 'readwrite' }): Promise<PermissionState>;
}

/** Picker methods provided by browsers that support direct file access. */
interface ProjectFilePickers {
  showOpenFilePicker?: (options: {
    types: typeof PROJECT_FILE_TYPES;
    multiple: false;
  }) => Promise<ProjectFileHandle[]>;
  showSaveFilePicker?: (options: {
    types: typeof PROJECT_FILE_TYPES;
    suggestedName: string;
  }) => Promise<ProjectFileHandle>;
}

/** Restricts the picker to JSON project files while retaining the browser's normal options. */
const PROJECT_FILE_TYPES = [
  {
    description: '2D Design JSON project',
    accept: { 'application/json': ['.json'] },
  },
];

/** Reports whether the browser can return a reusable handle when opening a file. */
export function supportsProjectOpenPicker(): boolean {
  return (
    typeof (window as unknown as ProjectFilePickers).showOpenFilePicker ===
    'function'
  );
}

/** Opens the browser's native project picker in response to a user action. */
export async function pickProjectToOpen(): Promise<
  ProjectFileHandle | undefined
> {
  const picker = (window as unknown as ProjectFilePickers).showOpenFilePicker;
  if (!picker) return undefined;
  const files = await picker.call(window, {
    types: PROJECT_FILE_TYPES,
    multiple: false,
  });
  return files[0];
}

/** Asks for the destination of a new project, without starting a download. */
export async function pickProjectToSave(
  name: string,
): Promise<ProjectFileHandle> {
  const picker = (window as unknown as ProjectFilePickers).showSaveFilePicker;
  if (!picker)
    throw new Error(
      'Direct saving is not available in this browser. Use a supported browser such as Chrome or Edge.',
    );
  const safeName =
    name.replace(/[\\/<>:"|?*\u0000-\u001f]/g, '_').trim() || 'Untitled';
  return picker.call(window, {
    types: PROJECT_FILE_TYPES,
    suggestedName: `${safeName}.json`,
  });
}

/** Requests permission before modifying a file previously selected for reading. */
export async function requestProjectWrite(
  handle: ProjectFileHandle,
): Promise<void> {
  if (
    handle.requestPermission &&
    (await handle.requestPermission({ mode: 'readwrite' })) !== 'granted'
  )
    throw new Error('Permission to save changes to this file was not granted.');
}

/** Writes the complete JSON file and aborts an unfinished write on failure. */
export async function writeProjectFile(
  handle: ProjectFileHandle,
  contents: string,
): Promise<void> {
  const writable = await handle.createWritable();
  try {
    await writable.write(contents);
    await writable.close();
  } catch (error) {
    await writable.abort().catch(() => {});
    throw error;
  }
}

/** Distinguishes a dismissed picker from an actual file error. */
export function isPickerCancellation(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

// Supplies deterministic file-picker handles to browser interaction tests.
import { expect, type Page } from '@playwright/test';

/** Observable state of the in-browser file picker and writable handles. */
export interface MockFileState {
  files: Record<string, string>;
  savePickerCalls: number;
  openPickerCalls: number;
  writes: number;
  lastWrittenName: string;
  nextSaveName: string | null;
  nextOpen: { name: string; contents?: string } | null;
  cancelSave: boolean;
  permission: 'granted' | 'denied';
}

/** Installs file picker substitutes before navigation; optionally keeps the native input fallback. */
export async function installMockFileSystem(
  page: Page,
  useOpenPicker = true,
): Promise<void> {
  await page.addInitScript((enableOpenPicker) => {
    const state = {
      files: {} as Record<string, string>,
      savePickerCalls: 0,
      openPickerCalls: 0,
      writes: 0,
      lastWrittenName: '',
      nextSaveName: null as string | null,
      nextOpen: null as { name: string; contents?: string } | null,
      cancelSave: false,
      permission: 'granted' as 'granted' | 'denied',
    };
    Object.defineProperty(window, '__projectTestFiles', { value: state });
    /** Creates a handle whose writes commit only when its stream is closed. */
    function handle(name: string) {
      return {
        name,
        getFile: async () =>
          new File([state.files[name] ?? ''], name, {
            type: 'application/json',
          }),
        requestPermission: async () => state.permission,
        createWritable: async () => {
          let pending = '';
          return {
            write: async (contents: string) => {
              pending = contents;
            },
            close: async () => {
              state.files[name] = pending;
              state.lastWrittenName = name;
              state.writes++;
            },
            abort: async () => {},
          };
        },
      };
    }
    Object.defineProperty(window, 'showSaveFilePicker', {
      configurable: true,
      value: async (options: { suggestedName: string }) => {
        state.savePickerCalls++;
        if (state.cancelSave) {
          state.cancelSave = false;
          throw new DOMException('Cancelled', 'AbortError');
        }
        const name = state.nextSaveName ?? options.suggestedName;
        state.nextSaveName = null;
        return handle(name);
      },
    });
    Object.defineProperty(window, 'showOpenFilePicker', {
      configurable: true,
      value: enableOpenPicker
        ? async () => {
            state.openPickerCalls++;
            const selected = state.nextOpen;
            state.nextOpen = null;
            if (!selected) throw new DOMException('Cancelled', 'AbortError');
            if (selected.contents !== undefined)
              state.files[selected.name] = selected.contents;
            return [handle(selected.name)];
          }
        : undefined,
    });
  }, useOpenPicker);
}

/** Reads the test picker state from the page. */
export async function fileState(page: Page): Promise<MockFileState> {
  return page.evaluate(
    () =>
      (window as unknown as { __projectTestFiles: MockFileState })
        .__projectTestFiles,
  );
}

/** Saves through the real menu and returns the completed file contents. */
export async function saveAndRead(
  page: Page,
): Promise<{ filename: string; contents: string }> {
  const before = (await fileState(page)).writes;
  await page.getByRole('button', { name: 'File' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect
    .poll(async () => (await fileState(page)).writes)
    .toBe(before + 1);
  const state = await fileState(page);
  return {
    filename: state.lastWrittenName,
    contents: state.files[state.lastWrittenName],
  };
}

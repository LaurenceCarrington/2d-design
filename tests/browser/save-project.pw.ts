// Verifies that Save writes versioned JSON through reusable browser file handles.
import { expect, test, type Page } from '@playwright/test';
import { activateSelect } from './select-tool-helper';
import type { ProjectJson } from '../../src/io/project-json';
import { shapeBounds } from '../../src/geometry/shape-geometry';
import {
  fileState,
  installMockFileSystem,
  saveAndRead,
  type MockFileState,
} from './file-system-helper';

/** Saves the active document through the File menu and parses the written JSON. */
async function save(
  page: Page,
): Promise<{ filename: string; project: ProjectJson }> {
  const { filename, contents } = await saveAndRead(page);
  return {
    filename,
    project: JSON.parse(contents) as ProjectJson,
  };
}

test('Save chooses a file once, then updates it with precise document data', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  let downloads = 0;
  page.on('download', () => {
    downloads++;
  });
  await page.getByRole('button', { name: 'Shapes' }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(380, 310);
  await page.mouse.up();
  const id = await page.locator('.artwork rect').getAttribute('data-object-id');
  await activateSelect(page);
  await page.mouse.click(340, 250);
  await page.getByRole('button', { name: 'Properties' }).click();
  const x = page.getByLabel('X', { exact: true });
  await x.fill('12.3456789012345');
  await x.blur();
  const rotation = page.getByLabel('Rotation', { exact: true });
  await rotation.fill('37.125');
  await rotation.blur();
  await page.getByRole('button', { name: 'Layers' }).click();
  await page.getByRole('button', { name: 'Rename Layer 1' }).click();
  await page.getByRole('textbox', { name: 'Layer name' }).fill('Cut lines');
  await page.getByRole('textbox', { name: 'Layer name' }).press('Enter');
  await page.evaluate(() => {
    (
      window as unknown as { __projectTestFiles: MockFileState }
    ).__projectTestFiles.nextSaveName = 'laser-part.json';
  });
  const first = await save(page);
  expect(first.filename).toBe('laser-part.json');
  expect(first.project).toMatchObject({
    format: '2d-design',
    version: 10,
    name: 'laser-part',
    unit: 'mm',
    activeLayerId: 'layer-1',
    layers: [{ id: 'layer-1', name: 'Cut lines', type: 'artwork' }],
    objects: [
      {
        id,
        type: 'rectangle',
        name: 'Rectangle 1',
        layerId: 'layer-1',
        x: 12.3456789012345,
        y: 25,
        width: 8,
        height: 6,
        rotation: 37.125,
      },
    ],
  });
  expect(first.project.objects).toHaveLength(1);
  expect(first.project).not.toHaveProperty('selection');
  await expect(page.locator('.artwork rect')).toHaveCount(1);
  await expect(
    page.getByRole('region', { exact: true, name: 'laser-part' }),
  ).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Properties menu' }),
  ).toBeVisible();
  await page.getByLabel('X', { exact: true }).fill('42.125');
  await page.getByLabel('X', { exact: true }).blur();
  const again = await save(page);
  expect(again.filename).toBe('laser-part.json');
  expect(shapeBounds(again.project.objects[0]).x).toBeCloseTo(42.125, 10);
  expect((await fileState(page)).savePickerCalls).toBe(1);
  expect(downloads).toBe(0);

  await page.getByRole('button', { name: 'File' }).click();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  const second = await save(page);
  expect(second.filename).toBe('Untitled 2.json');
  expect(second.project.name).toBe('Untitled 2');
  expect(second.project.layers).toEqual([
    { id: 'layer-1', name: 'Layer 1', type: 'artwork' },
  ]);
  expect(second.project.objects).toEqual([]);
  expect((await fileState(page)).savePickerCalls).toBe(2);
});

test('opening a project keeps its file association and guards external changes', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  const project: ProjectJson = {
    format: '2d-design',
    version: 1,
    name: 'Part',
    unit: 'mm',
    activeLayerId: 'layer-1',
    layers: [{ id: 'layer-1', name: 'Layer 1' }],
    objects: [
      {
        id: 'one',
        type: 'rectangle',
        layerId: 'layer-1',
        name: 'Rectangle 1',
        x: 30,
        y: 25,
        width: 8,
        height: 6,
        rotation: 0,
      },
    ],
  };
  await page.evaluate((contents) => {
    (
      window as unknown as { __projectTestFiles: MockFileState }
    ).__projectTestFiles.nextOpen = { name: 'part.json', contents };
  }, JSON.stringify(project));
  await page.getByRole('button', { name: 'File' }).click();
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  await expect(
    page.getByRole('region', { exact: true, name: 'Part' }),
  ).toBeVisible();
  await page.mouse.click(320, 250);
  await page.getByRole('button', { name: 'Properties' }).click();
  const x = page
    .getByRole('region', { name: 'Part' })
    .getByLabel('X', { exact: true });
  await x.fill('31.25');
  await x.blur();
  await page.evaluate(() => {
    (
      window as unknown as { __projectTestFiles: MockFileState }
    ).__projectTestFiles.permission = 'denied';
  });
  let permissionMessage = '';
  page.once('dialog', async (dialog) => {
    permissionMessage = dialog.message();
    await dialog.accept();
  });
  await page.getByRole('button', { name: 'File' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => permissionMessage).toContain('Permission');
  expect((await fileState(page)).writes).toBe(0);
  await page.evaluate(() => {
    (
      window as unknown as { __projectTestFiles: MockFileState }
    ).__projectTestFiles.permission = 'granted';
  });
  const saved = await save(page);
  expect(saved.filename).toBe('part.json');
  expect(saved.project.objects[0].x).toBe(31.25);
  expect((await fileState(page)).savePickerCalls).toBe(0);

  await page.evaluate(() => {
    (
      window as unknown as { __projectTestFiles: MockFileState }
    ).__projectTestFiles.files['part.json'] = 'external change';
  });
  let conflictMessage = '';
  page.once('dialog', async (dialog) => {
    conflictMessage = dialog.message();
    await dialog.dismiss();
  });
  await page.getByRole('button', { name: 'File' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => conflictMessage).toContain('changed outside');
  expect((await fileState(page)).files['part.json']).toBe('external change');
  expect((await fileState(page)).writes).toBe(1);
  page.once('dialog', (dialog) => dialog.accept());
  const overwritten = await save(page);
  expect(overwritten.project.objects[0].x).toBe(31.25);
  expect((await fileState(page)).savePickerCalls).toBe(0);
});

test('cancelling the save picker keeps the document available and unsaved', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  await page.evaluate(() => {
    (
      window as unknown as { __projectTestFiles: MockFileState }
    ).__projectTestFiles.cancelSave = true;
  });
  await page.getByRole('button', { name: 'File' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect
    .poll(async () => (await fileState(page)).savePickerCalls)
    .toBe(1);
  expect((await fileState(page)).writes).toBe(0);
  await expect(
    page.getByRole('region', { exact: true, name: 'Untitled 1' }),
  ).toBeVisible();
  const saved = await save(page);
  expect(saved.filename).toBe('Untitled 1.json');
  expect((await fileState(page)).savePickerCalls).toBe(2);
});

test('unsupported browsers explain that direct saving is unavailable', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.addInitScript(() => {
    Object.defineProperty(window, 'showSaveFilePicker', {
      configurable: true,
      value: undefined,
    });
  });
  await page.goto('/');
  let message = '';
  page.once('dialog', async (dialog) => {
    message = dialog.message();
    await dialog.accept();
  });
  await page.getByRole('button', { name: 'File' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => message).toContain('Direct saving is not available');
  expect((await fileState(page)).writes).toBe(0);
});

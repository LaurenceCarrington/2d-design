// Verifies Save As downloads editable projects and matching artwork formats.
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import {
  fileState,
  installMockFileSystem,
  saveAndRead,
} from './file-system-helper';

/** Opens the Save As dialog through the normal File menu. */
async function openSaveAs(page: Page) {
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'Save As', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Save As' });
  await expect(dialog).toBeVisible();
  return dialog;
}

test('shows a matching, accessible Save As dialog', async ({ page }) => {
  await installMockFileSystem(page);
  await page.goto('/');
  const dialog = await openSaveAs(page);
  const name = dialog.getByLabel('File name');
  await expect(name).toHaveValue('Untitled 1');
  await expect(name).toBeFocused();
  const format = dialog.getByRole('button', { name: /^Format:/ });
  await expect(format).toHaveText('2D Design project (.json)');
  await format.click();
  await expect(
    dialog.getByRole('listbox', { name: 'Format options' }).getByRole('option'),
  ).toHaveText(['2D Design project (.json)', 'SVG', 'DXF', 'PDF', 'PNG']);
  await page.keyboard.press('Escape');
  await expect(format).toBeFocused();
  expect((await fileState(page)).savePickerCalls).toBe(0);
  const info = dialog.getByRole('button', { name: 'Save As details' });
  const tooltip = dialog.locator('[role="tooltip"]');
  await expect(tooltip).toBeHidden();
  await info.hover();
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toContainText('editable project');
  await page.mouse.move(0, 0);
  await expect(tooltip).toBeHidden();
  await name.focus();
  await page.keyboard.press('Tab');
  await expect(format).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(name).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(info).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(name).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole('button', { name: 'File', exact: true }),
  ).toBeFocused();
  expect((await fileState(page)).savePickerCalls).toBe(0);
});

test('downloads an editable JSON copy without opening a picker or changing the saved file', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(380, 310);
  await page.mouse.up();
  const original = await saveAndRead(page);
  const dialog = await openSaveAs(page);
  await dialog.getByLabel('File name').fill('Panel copy.json');
  const downloadPromise = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('Panel copy.json');
  const copy = JSON.parse(await readFile(await download.path(), 'utf8'));
  expect(copy.objects).toEqual(JSON.parse(original.contents).objects);
  await expect(dialog).toBeHidden();
  const state = await fileState(page);
  expect(state.savePickerCalls).toBe(1);
  expect(state.files[original.filename]).toBe(original.contents);
  await expect(
    page.getByRole('button', { name: 'Current document: Untitled 1' }),
  ).toBeVisible();
  const next = await saveAndRead(page);
  expect(next.filename).toBe(original.filename);
  expect((await fileState(page)).savePickerCalls).toBe(1);
});

test('downloads without file-system access and cancel leaves the project unchanged', async ({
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
  let dialog = await openSaveAs(page);
  await dialog.getByLabel('File name').fill('Not saved');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  expect((await fileState(page)).savePickerCalls).toBe(0);
  dialog = await openSaveAs(page);
  await dialog.getByLabel('File name').fill('My/project');
  const downloadPromise = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('My_project.json');
  expect(JSON.parse(await readFile(await download.path(), 'utf8')).name).toBe(
    'My_project',
  );
  expect((await fileState(page)).savePickerCalls).toBe(0);
});

test('downloads JSON, SVG, DXF, PDF and PNG with the same artwork rules as Export', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(380, 310);
  await page.mouse.up();
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await page.getByRole('button', { name: 'Add layer' }).click();
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await page.mouse.move(600, 400);
  await page.mouse.down();
  await page.mouse.move(650, 450);
  await page.mouse.up();
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await page.getByRole('button', { name: 'Hide Layer 2' }).click();
  const original = await saveAndRead(page);

  /** Downloads one selected format using Save As. */
  async function download(
    kind: 'json' | 'svg' | 'dxf' | 'pdf' | 'png',
  ): Promise<{ name: string; bytes: Buffer }> {
    const dialog = await openSaveAs(page);
    await dialog.getByLabel('File name').fill('Laser part.json');
    await dialog.getByRole('button', { name: /^Format:/ }).click();
    await dialog
      .getByRole('option', {
        name:
          kind === 'json' ? '2D Design project (.json)' : kind.toUpperCase(),
        exact: true,
      })
      .click();
    const dpi = dialog.getByLabel('Resolution (DPI)');
    if (kind === 'png') {
      await expect(dpi).toBeVisible();
      await expect(dpi).toHaveValue('300');
      await dpi.fill('96');
    } else await expect(dpi).toBeHidden();
    const [file] = await Promise.all([
      page.waitForEvent('download'),
      dialog.getByRole('button', { name: 'Save', exact: true }).click(),
    ]);
    await expect(dialog).toBeHidden();
    return {
      name: file.suggestedFilename(),
      bytes: await readFile(await file.path()),
    };
  }

  const project = await download('json');
  expect(project.name).toBe('Laser part.json');
  const data = JSON.parse(project.bytes.toString('utf8'));
  expect(data.objects).toHaveLength(2);
  expect(
    data.layers.find((layer: { name: string }) => layer.name === 'Layer 2')
      .visible,
  ).toBe(false);
  const svg = await download('svg');
  expect(svg.name).toBe('Laser part.svg');
  expect(svg.bytes.toString('utf8')).toContain('width="9mm" height="7mm"');
  expect(svg.bytes.toString('utf8')).not.toContain('Layer 2');
  const dxf = await download('dxf');
  expect(dxf.name).toBe('Laser part.dxf');
  expect(dxf.bytes.toString('utf8')).toContain('$INSUNITS\n70\n4\n');
  expect(dxf.bytes.toString('utf8')).not.toContain('Layer 2');
  const pdf = await download('pdf');
  expect(pdf.name).toBe('Laser part.pdf');
  const parsedPdf = await PDFDocument.load(pdf.bytes, {
    throwOnInvalidObject: true,
  });
  const pageSize = parsedPdf.getPage(0).getSize();
  expect((pageSize.width * 25.4) / 72).toBeCloseTo(9, 10);
  expect((pageSize.height * 25.4) / 72).toBeCloseTo(7, 10);
  expect(pdf.bytes.toString('ascii').match(/\nS\n/g)).toHaveLength(1);
  const png = await download('png');
  expect(png.name).toBe('Laser part.png');
  expect(png.bytes.subarray(0, 8)).toEqual(
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  );
  expect(png.bytes.readUInt32BE(16)).toBe(Math.ceil((9 * 96) / 25.4));
  expect(png.bytes.readUInt32BE(20)).toBe(Math.ceil((7 * 96) / 25.4));
  expect((await fileState(page)).files[original.filename]).toBe(
    original.contents,
  );
  expect((await saveAndRead(page)).filename).toBe(original.filename);
  expect((await fileState(page)).savePickerCalls).toBe(1);
});

test('can save an empty project and reports empty artwork for export formats', async ({
  page,
}) => {
  await page.goto('/');
  let dialog = await openSaveAs(page);
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    dialog.getByRole('button', { name: 'Save', exact: true }).click(),
  ]);
  expect(JSON.parse(await readFile(await file.path(), 'utf8')).objects).toEqual(
    [],
  );
  dialog = await openSaveAs(page);
  await dialog.getByRole('button', { name: /^Format:/ }).click();
  await dialog.getByRole('option', { name: 'SVG', exact: true }).click();
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog.getByRole('alert')).toHaveText(
    'There is no visible artwork to export.',
  );
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

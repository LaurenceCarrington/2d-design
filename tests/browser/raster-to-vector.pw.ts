// Exercises tracing, selection and undo through the image tool's real dialog.
import { expect, test } from '@playwright/test';
import {
  installMockFileSystem,
  saveAndRead,
  type MockFileState,
} from './file-system-helper';

test('traces a raster into editable paths with undo and redo', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Images', exact: true }).click();
  await page
    .getByRole('button', { name: 'Raster to Vector', exact: true })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Raster to Vector' });
  await expect(dialog).toBeVisible();
  const before = await dialog.boundingBox();
  expect(before?.width).toBeCloseTo(750);
  expect(before?.height).toBeCloseTo(525);
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 80;
    canvas.height = 60;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, 80, 60);
    ctx.fillStyle = 'black';
    ctx.fillRect(10, 10, 45, 35);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await dialog.locator('input[type=file]').setInputFiles({
    name: 'sample.png',
    mimeType: 'image/png',
    buffer: Buffer.from(image, 'base64'),
  });
  await expect(
    dialog.getByRole('button', { name: 'Add to canvas' }),
  ).toBeEnabled();
  await expect(dialog.locator('[data-size]')).toHaveText('20 × 15 mm');
  await page.setViewportSize({ width: 1000, height: 1000 });
  const after = await dialog.boundingBox();
  expect(after?.width).toBeCloseTo(before!.width);
  expect(after!.height).toBeLessThan(750);
  const body = dialog.locator('.trace-body');
  expect(
    await body.evaluate(
      (element) => element.scrollHeight - element.clientHeight,
    ),
  ).toBe(0);
  await page.setViewportSize({ width: 1000, height: 500 });
  await expect(
    dialog.getByRole('button', { name: 'Add to canvas' }),
  ).toBeVisible();
  expect(
    await body.evaluate((element) => element.scrollHeight),
  ).toBeGreaterThan(await body.evaluate((element) => element.clientHeight));
  await page.setViewportSize({ width: 1000, height: 700 });
  await dialog.getByRole('button', { name: 'Add to canvas' }).click();
  await expect(dialog).toBeHidden();
  const paths = page.locator('.artwork [data-object-type="path"]');
  await expect(paths).toHaveCount(1);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(paths).toHaveCount(0);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(paths).toHaveCount(1);
});

test('opens from Search and traces a centre line', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page
    .getByRole('combobox', { name: 'Search tools' })
    .fill('raster to vector');
  await page.getByRole('option', { name: 'Raster to Vector' }).click();
  const dialog = page.getByRole('dialog', { name: 'Raster to Vector' });
  await expect(
    dialog.getByRole('button', { name: /choose an image/i }),
  ).toBeFocused();
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 100;
    canvas.height = 60;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, 100, 60);
    ctx.fillStyle = 'black';
    ctx.fillRect(10, 20, 80, 15);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await dialog.locator('input[type=file]').setInputFiles({
    name: 'line.png',
    mimeType: 'image/png',
    buffer: Buffer.from(image, 'base64'),
  });
  const outline = dialog.getByRole('tab', { name: 'Outline' });
  const centerline = dialog.getByRole('tab', { name: 'Centre line' });
  await expect(outline).toHaveAttribute('aria-selected', 'true');
  await outline.focus();
  await page.keyboard.press('ArrowRight');
  await expect(centerline).toBeFocused();
  await expect(centerline).toHaveAttribute('aria-selected', 'true');
  await expect(
    dialog.getByRole('button', { name: 'Add to canvas' }),
  ).toBeEnabled();
  await expect(dialog.locator('[data-setting="curveFitting"]')).toBeHidden();
  await dialog.getByRole('button', { name: 'Add to canvas' }).click();
  await expect(
    page.locator('.artwork [data-object-type="path"]'),
  ).not.toHaveCount(0);
  await page.getByRole('button', { name: 'Images', exact: true }).click();
  await page
    .getByRole('button', { name: 'Raster to Vector', exact: true })
    .click();
  await page.setViewportSize({ width: 390, height: 740 });
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('accepts dropped images and recovers from an invalid upload', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Images', exact: true }).click();
  await page
    .getByRole('button', { name: 'Raster to Vector', exact: true })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Raster to Vector' });
  const upload = dialog.getByRole('button', { name: 'Choose an image' });
  await expect(upload).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toHaveCount(0);
  await page.mouse.click(2, 2);
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: 'Images', exact: true }).click();
  await page
    .getByRole('button', { name: 'Raster to Vector', exact: true })
    .click();
  await expect(upload).toBeVisible();
  await expect(
    dialog.getByRole('tablist', { name: 'Trace mode' }),
  ).toBeHidden();
  await dialog.locator('input[type=file]').setInputFiles({
    name: 'bad.png',
    mimeType: 'image/png',
    buffer: Buffer.from('invalid'),
  });
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(upload).toBeVisible();
  const images = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 40;
    canvas.height = 40;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, 40, 40);
    ctx.fillStyle = 'black';
    ctx.fillRect(5, 5, 30, 30);
    const first = canvas.toDataURL('image/png').split(',')[1];
    canvas.width = 60;
    canvas.height = 40;
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, 60, 40);
    ctx.fillStyle = 'black';
    ctx.fillRect(5, 5, 50, 30);
    return [first, canvas.toDataURL('image/png').split(',')[1]];
  });
  /** Drops a PNG onto the requested upload surface. */
  async function drop(
    selector: string,
    name: string,
    image: string,
  ): Promise<void> {
    await page.locator(selector).evaluate(
      (element, data) => {
        const bytes = Uint8Array.from(atob(data.image), (character) =>
          character.charCodeAt(0),
        );
        const transfer = new DataTransfer();
        transfer.items.add(new File([bytes], data.name, { type: 'image/png' }));
        element.dispatchEvent(
          new DragEvent('dragover', {
            bubbles: true,
            cancelable: true,
            dataTransfer: transfer,
          }),
        );
        element.dispatchEvent(
          new DragEvent('drop', {
            bubbles: true,
            cancelable: true,
            dataTransfer: transfer,
          }),
        );
      },
      { image, name },
    );
  }
  await drop('[data-upload]', 'first.png', images[0]);
  await expect(
    dialog.getByRole('tablist', { name: 'Trace mode' }),
  ).toBeVisible();
  await expect(dialog.locator('[data-size]')).toHaveText('10 × 10 mm');
  await expect(
    dialog.getByRole('button', { name: 'Add to canvas' }),
  ).toBeEnabled();
  await drop('[data-choose]', 'replacement.png', images[1]);
  await expect(dialog.locator('[data-size]')).toHaveText('15 × 10 mm');
  await expect(
    dialog.getByRole('button', { name: 'Add to canvas' }),
  ).toBeEnabled();
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeVisible();
  await page.mouse.click(2, 2);
  await expect(dialog).toBeHidden();
});

test('keeps multiple traced outlines and holes as distinct editable paths', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Images', exact: true }).click();
  await page
    .getByRole('button', { name: 'Raster to Vector', exact: true })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Raster to Vector' });
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 140;
    canvas.height = 90;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, 140, 90);
    ctx.fillStyle = 'black';
    ctx.fillRect(10, 10, 60, 60);
    ctx.fillRect(90, 15, 35, 50);
    ctx.fillStyle = 'white';
    ctx.fillRect(30, 30, 20, 20);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await dialog.locator('input[type=file]').setInputFiles({
    name: 'multiple.png',
    mimeType: 'image/png',
    buffer: Buffer.from(image, 'base64'),
  });
  const add = dialog.getByRole('button', { name: 'Add to canvas' });
  await expect(add).toBeEnabled();
  await expect(dialog.locator('[data-output] path')).toHaveCount(3);
  await add.click();
  const paths = page.locator('.artwork [data-object-type="path"]');
  await expect(paths).toHaveCount(3);
  const ids = await paths.evaluateAll((elements) =>
    elements.map((element) => element.getAttribute('data-object-id')),
  );
  expect(new Set(ids).size).toBe(3);
  const bounds = await paths.evaluateAll((elements) =>
    elements.map((element) => {
      const box = (element as SVGGraphicsElement).getBBox();
      return { x: box.x, y: box.y, width: box.width, height: box.height };
    }),
  );
  const sorted = bounds.sort((a, b) => b.width - a.width);
  expect(sorted[0].width).toBeCloseTo(15, 4);
  expect(sorted[1].width).toBeCloseTo(8.75, 4);
  expect(sorted[2].width).toBeCloseTo(5, 4);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(paths).toHaveCount(0);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(paths).toHaveCount(3);
  expect(
    new Set(
      await paths.evaluateAll((elements) =>
        elements.map((element) => element.getAttribute('data-object-id')),
      ),
    ).size,
  ).toBe(3);
  const saved = await saveAndRead(page);
  await page.evaluate((file) => {
    (
      window as unknown as { __projectTestFiles: MockFileState }
    ).__projectTestFiles.nextOpen = {
      name: file.filename,
      contents: file.contents,
    };
  }, saved);
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  const reopened = page.locator(
    '.document-editor:not([hidden]) .artwork [data-object-type="path"]',
  );
  await expect(reopened).toHaveCount(3);
  expect(
    new Set(
      await reopened.evaluateAll((elements) =>
        elements.map((element) => element.getAttribute('data-object-id')),
      ),
    ).size,
  ).toBe(3);
});

test('keeps separated centre lines as distinct paths', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Images', exact: true }).click();
  await page
    .getByRole('button', { name: 'Raster to Vector', exact: true })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Raster to Vector' });
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 120;
    canvas.height = 100;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, 120, 100);
    ctx.fillStyle = 'black';
    ctx.fillRect(10, 20, 100, 12);
    ctx.fillRect(10, 65, 100, 12);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await dialog.locator('input[type=file]').setInputFiles({
    name: 'lines.png',
    mimeType: 'image/png',
    buffer: Buffer.from(image, 'base64'),
  });
  await dialog.getByRole('tab', { name: 'Centre line' }).click();
  await expect(
    dialog.getByRole('button', { name: 'Add to canvas' }),
  ).toBeEnabled();
  const count = await dialog.locator('[data-output] path').count();
  expect(count).toBeGreaterThanOrEqual(2);
  await dialog.getByRole('button', { name: 'Add to canvas' }).click();
  const paths = page.locator('.artwork [data-object-type="path"]');
  await expect(paths).toHaveCount(count);
  const ids = await paths.evaluateAll((elements) =>
    elements.map((element) => element.getAttribute('data-object-id')),
  );
  expect(new Set(ids).size).toBe(count);
});

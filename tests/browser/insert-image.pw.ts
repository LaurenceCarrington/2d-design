// Exercises image insertion, transformations, appearance, and project persistence.
import { expect, test } from '@playwright/test';
import {
  installMockFileSystem,
  saveAndRead,
  fileState,
} from './file-system-helper';

test('inserts and edits an image without losing it in a project', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Not now' }).click();
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 120;
    canvas.height = 80;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#f34b20';
    ctx.fillRect(0, 0, 120, 80);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await page.getByRole('button', { name: 'Images', exact: true }).click();
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Insert image', exact: true }).click();
  await (
    await picker
  ).setFiles({
    name: 'photo.png',
    mimeType: 'image/png',
    buffer: Buffer.from(png, 'base64'),
  });
  const image = page.locator('.artwork image');
  await expect(image).toHaveCount(1);
  const rect = (await image.boundingBox())!;
  await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await expect(page.locator('.selection-handle:visible')).toHaveCount(9);
  const xBeforeMove = Number(await image.getAttribute('x'));
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    rect.x + rect.width / 2 + 40,
    rect.y + rect.height / 2 + 20,
  );
  await page.mouse.up();
  expect(Number(await image.getAttribute('x'))).toBeGreaterThan(xBeforeMove);
  const rotate = (await page
    .locator('.selection-handle[data-handle="rotation"]')
    .boundingBox())!;
  await page.mouse.move(
    rotate.x + rotate.width / 2,
    rotate.y + rotate.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    rotate.x + rotate.width / 2 + 40,
    rotate.y + rotate.height / 2 + 20,
  );
  await page.mouse.up();
  expect(await image.getAttribute('transform')).not.toContain('rotate(0 ');
  await page.getByRole('button', { name: 'Properties', exact: true }).click();
  const opacity = page.getByRole('slider', { name: 'Opacity' });
  const colour = page.getByRole('slider', { name: 'Colour' });
  await expect(opacity).toBeVisible();
  await opacity.fill('40');
  await colour.fill('0');
  await expect(image).toHaveAttribute('opacity', '0.4');
  await expect(image).toHaveCSS('filter', 'saturate(0)');
  await page.getByRole('button', { name: 'Close Properties' }).click();
  const handle = (await page
    .locator('.selection-handle[data-handle="4"]')
    .boundingBox())!;
  await page.mouse.move(
    handle.x + handle.width / 2,
    handle.y + handle.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    handle.x + handle.width / 2 + 30,
    handle.y + handle.height / 2 + 20,
  );
  await page.mouse.up();
  expect(Number(await image.getAttribute('width'))).toBeGreaterThan(
    (120 * 25.4) / 96,
  );
  const saved = await saveAndRead(page);
  const project = JSON.parse(saved.contents);
  expect(project.objects[0].image).toMatchObject({
    opacity: 0.4,
    saturation: 0,
  });
  expect(project.objects[0].image.data).toMatch(/^data:image\/png;base64,/);
  await page.evaluate(
    (state: { name: string; contents: string }) => {
      (window as any).__projectTestFiles.nextOpen = state;
    },
    { name: 'image.json', contents: saved.contents },
  );
  await page.getByRole('button', { name: 'File' }).click();
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  await expect
    .poll(async () => (await fileState(page)).openPickerCalls)
    .toBe(1);
  await expect(page.locator('#document-panel-2 .artwork image')).toHaveCount(1);
  await expect(
    page.locator('#document-panel-2 .artwork image'),
  ).toHaveAttribute('opacity', '0.4');
});

test('finds Insert image in Search', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page
    .getByRole('combobox', { name: 'Search tools' })
    .fill('insert image');
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('option', { name: 'Insert image' }).click();
  expect(await picker).toBeTruthy();
});

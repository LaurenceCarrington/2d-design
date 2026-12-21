// Verify that laser bed guides stay in document space and out of the artwork.
import { expect, test, type Page } from '@playwright/test';
import { installMockFileSystem, saveAndRead } from './file-system-helper';

async function guides(page: Page) {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await dialog.getByRole('button', { name: 'Guides', exact: true }).click();
  return dialog;
}

test('fits a custom bed, preserves measurements on zoom and excludes guides from saves', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  const guide = page.locator('.work-area-guide');
  const rect = guide.locator('rect');
  await expect(guide).toBeHidden();
  const dialog = await guides(page);
  await dialog.getByLabel('Width (mm)').fill('1200.5');
  await dialog.getByLabel('Height (mm)').fill('800');
  await dialog.getByLabel('Show work area').check();
  await dialog.getByRole('button', { name: 'Close settings' }).click();
  await expect(rect).toHaveAttribute('width', '1200.5');
  await expect(rect).toHaveAttribute('height', '800');
  await expect(guide.locator('text')).toHaveText('1200.5 × 800 mm');
  await expect(rect).toHaveCSS('pointer-events', 'none');
  const fitted = (await rect.boundingBox())!;
  expect(fitted.x).toBeGreaterThan(50);
  expect(fitted.y).toBeGreaterThan(50);
  expect(fitted.width / fitted.height).toBeCloseTo(1200.5 / 800);
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  expect((await rect.boundingBox())!.width).toBeGreaterThan(fitted.width);
  await page.locator('.workspace').focus();
  await page.keyboard.down('Space');
  await page.mouse.move(450, 300);
  const before = (await rect.boundingBox())!;
  await page.mouse.down();
  await page.mouse.move(480, 325);
  await page.mouse.up();
  await page.keyboard.up('Space');
  expect((await rect.boundingBox())!.x).toBeCloseTo(before.x + 30);
  await guides(page);
  await dialog.getByRole('button', { name: 'Fit work area to view' }).click();
  await expect(dialog).toBeHidden();
  expect((await rect.boundingBox())!.x).toBeCloseTo(fitted.x);
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(320, 260);
  await page.mouse.down();
  await page.mouse.move(420, 350);
  await page.mouse.up();
  const saved = JSON.parse((await saveAndRead(page)).contents);
  expect(saved.objects).toHaveLength(1);
  expect(JSON.stringify(saved)).not.toContain('1200.5');
});

test('retains dimensions across reload and restores hidden defaults on a narrow screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/');
  const dialog = await guides(page);
  const width = dialog.getByLabel('Width (mm)');
  await width.fill('-20');
  await width.blur();
  await expect(width).toHaveValue('600');
  await width.fill('305.25');
  await dialog.getByLabel('Show work area').check();
  await page.reload();
  const rect = page.locator('.work-area-guide rect');
  await expect(rect).toBeVisible();
  await expect(rect).toHaveAttribute('width', '305.25');
  await expect(rect).toBeInViewport({ ratio: 0.99 });
  await guides(page);
  await dialog.getByRole('button', { name: 'Restore defaults' }).click();
  await expect(width).toHaveValue('600');
  await expect(dialog.getByLabel('Show work area')).not.toBeChecked();
  await expect(rect).toBeHidden();
});

test('shares the work area across open projects while keeping each view independent', async ({
  page,
}) => {
  await page.goto('/');
  const settings = await guides(page);
  await settings.getByLabel('Show work area').check();
  await settings.getByRole('button', { name: 'Close settings' }).click();
  const active = page.locator(
    '.document-editor:not([hidden]) .work-area-guide rect',
  );
  await expect(active).toBeInViewport({ ratio: 0.99 });
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await expect(page.locator('.work-area-guide rect')).toHaveCount(2);
  await expect(active).toBeInViewport({ ratio: 0.99 });
  await guides(page);
  await settings.getByLabel('Height (mm)').fill('900');
  await settings.getByRole('button', { name: 'Recovery', exact: true }).click();
  await settings
    .getByRole('button', { name: 'Untitled 1', exact: true })
    .click();
  await expect(active).toHaveAttribute('height', '900');
  await expect(active).toBeInViewport({ ratio: 0.99 });
});

test('limits both grid patterns to the visible work area and restores the full grid when hidden', async ({
  page,
}) => {
  await page.goto('/');
  const dialog = await guides(page);
  await dialog.getByLabel('Show work area').check();
  await dialog.getByRole('button', { name: 'Grid', exact: true }).click();
  await dialog.getByRole('button', { name: /^Appearance:/ }).click();
  await dialog.getByRole('option', { name: 'Lines', exact: true }).click();
  const fills = page.locator('.canvas-grid > rect');
  await expect(fills).toHaveCount(2);
  for (const fill of await fills.all()) {
    await expect(fill).toHaveAttribute('width', '600');
    await expect(fill).toHaveAttribute('height', '400');
  }
  await dialog.getByRole('button', { name: 'Guides', exact: true }).click();
  await dialog.getByLabel('Width (mm)').fill('305.25');
  await dialog.getByLabel('Height (mm)').fill('200');
  await dialog.getByRole('button', { name: 'Close settings' }).click();
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  for (const fill of await fills.all()) {
    // Compare document coordinates without the dashed outline's screen-space stroke.
    const bounds = await fill.evaluate((node) => {
      const { x, y, width, height } = (node as SVGRectElement).getBBox();
      return { x, y, width, height };
    });
    expect(bounds).toEqual({ x: 0, y: 0, width: 305.25, height: 200 });
  }
  await guides(page);
  await dialog.getByLabel('Show work area').uncheck();
  const canvas = await page.locator('.workspace').boundingBox();
  for (const fill of await fills.all()) {
    const bounds = (await fill.boundingBox())!;
    expect(bounds.x).toBeCloseTo(canvas!.x);
    expect(bounds.y).toBeCloseTo(canvas!.y);
    expect(bounds.width).toBeCloseTo(canvas!.width);
    expect(bounds.height).toBeCloseTo(canvas!.height);
  }
});

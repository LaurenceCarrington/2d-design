// Verifies the Artwork default, persistence and compatibility with older Cut layers.
import { expect, test, type Page } from '@playwright/test';
import {
  installMockFileSystem,
  saveAndRead,
  type MockFileState,
} from './file-system-helper';

/** Opens the named layer's properties. */
async function openProperties(page: Page, name: string): Promise<void> {
  const menu = page.getByRole('region', { name: 'Layers menu' });
  if (!(await menu.isVisible()))
    await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await menu.getByRole('button', { name: `Properties for ${name}` }).click();
}

test('new layers default to Artwork and do not fabricate until assigned a process', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(400, 310);
  await page.mouse.up();
  await page.getByRole('button', { name: '3D Visualiser' }).click();
  const preview = page.getByRole('dialog', { name: '3D visualiser' });
  await expect(preview.locator('.preview-3d-message')).toContainText(
    'no visible cut, engraving or score geometry',
  );
  await page.keyboard.press('Escape');
  await openProperties(page, 'Layer 1');
  const dialog = page.getByRole('dialog', { name: 'Layer properties' });
  await expect(
    dialog.getByRole('button', { name: 'Layer type: Artwork' }),
  ).toBeVisible();
  await dialog.getByRole('button', { name: 'Layer type: Artwork' }).click();
  await dialog.getByRole('option', { name: 'Cut' }).click();
  await dialog.getByRole('button', { name: 'Confirm' }).click();
  await page.getByRole('button', { name: '3D Visualiser' }).click();
  await expect(preview.locator('.preview-3d-canvas')).toBeVisible({
    timeout: 20000,
  });
  await page.keyboard.press('Escape');
  await openProperties(page, 'Layer 1');
  await dialog.getByRole('button', { name: 'Layer type: Cut' }).click();
  await dialog.getByRole('option', { name: 'Artwork' }).click();
  await dialog.getByRole('button', { name: 'Confirm' }).click();
  const saved = JSON.parse((await saveAndRead(page)).contents);
  expect(saved.version).toBe(10);
  expect(saved.layers[0]).toMatchObject({ type: 'artwork' });
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await page.getByRole('button', { name: 'Add layer' }).click();
  await page.getByRole('button', { name: 'Properties for Layer 2' }).click();
  await expect(
    dialog.getByRole('button', { name: 'Layer type: Artwork' }),
  ).toBeVisible();
});

test('older projects with omitted layer types still open as Cut', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  const legacy = {
    format: '2d-design',
    version: 1,
    name: 'Legacy',
    unit: 'mm',
    activeLayerId: 'layer-1',
    layers: [{ id: 'layer-1', name: 'Layer 1' }],
    objects: [
      {
        id: 'old-rect',
        type: 'rectangle',
        layerId: 'layer-1',
        name: 'Rectangle 1',
        x: 20,
        y: 20,
        width: 40,
        height: 30,
        rotation: 0,
      },
    ],
  };
  await page.evaluate((contents) => {
    (
      window as unknown as { __projectTestFiles: MockFileState }
    ).__projectTestFiles.nextOpen = { name: 'legacy.json', contents };
  }, JSON.stringify(legacy));
  await page.getByRole('button', { name: 'File' }).click();
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Legacy' })).toBeVisible();
  await openProperties(page, 'Layer 1');
  const dialog = page.getByRole('dialog', { name: 'Layer properties' });
  await expect(
    dialog.getByRole('button', { name: 'Layer type: Cut' }),
  ).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: '3D Visualiser' }).click();
  await expect(
    page
      .getByRole('dialog', { name: '3D visualiser' })
      .locator('.preview-3d-canvas'),
  ).toBeVisible({ timeout: 20000 });
});

// Exercises adding, selecting, and persisting multiple ordered layers.
import { test } from './editor-test';
import { expect, type Page } from '@playwright/test';
import { activateSelect } from './select-tool-helper';
import {
  installMockFileSystem,
  saveAndRead,
  type MockFileState,
} from './file-system-helper';

/** Draws a rectangle in the current active layer. */
async function draw(page: Page, x = 300, y = 250): Promise<void> {
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 80, y + 60);
  await page.mouse.up();
}
/** Opens the layer panel. */
async function layers(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
}

test('adds layers, draws on the chosen layer, and keeps the top layer in front', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  await draw(page);
  const first = await page
    .locator('.artwork rect')
    .first()
    .getAttribute('data-object-id');
  await layers(page);
  await page.getByRole('button', { name: 'Add layer' }).click();
  await expect(
    page.getByRole('button', { name: 'Rename Layer 2' }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(
    page.getByRole('button', { name: 'Select Layer 1' }),
  ).toBeVisible();
  await draw(page);
  const top = await page
    .locator('.artwork rect')
    .last()
    .getAttribute('data-object-id');
  await layers(page);
  await page.getByRole('button', { name: 'Select Layer 1' }).click();
  await expect(
    page.getByRole('button', { name: 'Rename Layer 1' }),
  ).toHaveAttribute('aria-pressed', 'true');
  await draw(page);
  const paintOrder = await page
    .locator('.artwork rect')
    .evaluateAll((items) =>
      items.map((item) => item.getAttribute('data-object-id')),
    );
  expect(paintOrder[0]).toBe(first);
  expect(paintOrder[2]).toBe(top);
  await activateSelect(page);
  await page.mouse.click(320, 250);
  await layers(page);
  await page
    .getByRole('button', { name: 'Toggle objects for Layer 2' })
    .click();
  await expect(
    page.getByRole('button', { name: 'Rectangle 2', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Hide Layer 1' }).click();
  await expect(page.locator('.artwork rect')).toHaveCount(1);
  await page.getByRole('button', { name: 'Lock Layer 2' }).click();
  await expect(
    page.getByRole('button', { name: 'Delete Layer 2' }),
  ).toBeDisabled();
  const { filename, contents } = await saveAndRead(page);
  const project = JSON.parse(contents);
  expect(project.version).toBe(10);
  expect(project.layers.map((item: { name: string }) => item.name)).toEqual([
    'Layer 2',
    'Layer 1',
  ]);
  expect(project.layers[0].locked).toBe(true);
  expect(project.layers[1].visible).toBe(false);
  expect(project.activeLayerId).toBe(project.layers[1].id);
  expect(
    project.objects.filter(
      (item: { layerId: string }) => item.layerId === project.layers[0].id,
    ),
  ).toHaveLength(1);
  expect(
    project.objects.filter(
      (item: { layerId: string }) => item.layerId === project.layers[1].id,
    ),
  ).toHaveLength(2);
  await page.evaluate(
    ({ filename }) => {
      (
        window as unknown as { __projectTestFiles: MockFileState }
      ).__projectTestFiles.nextOpen = { name: filename };
    },
    { filename },
  );
  await page.getByRole('button', { name: 'File' }).click();
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  const opened = page.getByRole('region', { name: 'Untitled 1 (2)' });
  await expect(opened).toBeVisible();
  await expect(opened.locator('.artwork rect')).toHaveCount(1);
  await layers(page);
  await expect(
    page.getByRole('button', { name: 'Show Layer 1' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Unlock Layer 2' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Rename Layer 1' }),
  ).toHaveAttribute('aria-pressed', 'true');
});

test('layer creation and deletion are undoable, with independent names and controls', async ({
  page,
}) => {
  await page.goto('/');
  await layers(page);
  await page.getByRole('button', { name: 'Add layer' }).click();
  await page.getByRole('button', { name: 'Rename Layer 2' }).click();
  await page.getByRole('textbox', { name: 'Layer name' }).fill('Cut lines');
  await page.getByRole('textbox', { name: 'Layer name' }).press('Enter');
  await expect(
    page.getByRole('button', { name: 'Rename Cut lines' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Delete Cut lines' }).click();
  await page
    .getByRole('alertdialog', { name: 'Are you sure?' })
    .getByRole('button', { name: 'Delete', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Rename Layer 1' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await layers(page);
  await expect(
    page.getByRole('button', { name: 'Rename Cut lines' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await layers(page);
  await expect(
    page.getByRole('button', { name: 'Rename Layer 2' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await layers(page);
  await expect(
    page.getByRole('button', { name: 'Rename Layer 2' }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Rename Layer 1' }),
  ).toBeVisible();
});

test('a long layer list remains in the viewport and can scroll', async ({
  page,
}) => {
  await page.setViewportSize({ width: 600, height: 400 });
  await page.goto('/');
  await layers(page);
  for (let i = 0; i < 15; i++)
    await page.getByRole('button', { name: 'Add layer' }).click();
  const menu = page.getByRole('region', { name: 'Layers menu' });
  await expect
    .poll(async () => {
      const box = await menu.boundingBox();
      return box ? box.y + box.height : 999;
    })
    .toBeLessThanOrEqual(389);
  await expect(menu).toHaveCSS('overflow-y', 'auto');
  await expect(
    page.getByRole('button', { name: 'Rename Layer 16' }),
  ).toHaveCount(1);
});

// Checks selection highlighting without changing layer colours or exported artwork.
import { readFile } from 'node:fs/promises';
import { test } from './editor-test';
import { expect, type Page } from '@playwright/test';
import { activateSelect } from './select-tool-helper';

/** Draws a rectangle using screen coordinates. */
async function draw(page: Page, x: number): Promise<void> {
  await page.mouse.move(x, 250);
  await page.mouse.down();
  await page.mouse.move(x + 80, 310);
  await page.mouse.up();
}

test('highlights live and committed selections while preserving layer colours and exports', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await draw(page, 300);
  await draw(page, 500);
  const shapes = page.locator('.artwork rect');
  await expect(shapes).toHaveCount(2);
  await expect(shapes.nth(1)).toHaveCSS('stroke', 'rgb(48, 48, 48)');

  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await page.getByRole('button', { name: 'Properties for Layer 1' }).click();
  const properties = page.getByRole('dialog', { name: 'Layer properties' });
  await properties.getByRole('button', { name: 'Red #ef4444' }).click();
  await properties.getByRole('button', { name: 'Confirm' }).click();
  await expect(shapes.first()).toHaveCSS('stroke', 'rgb(239, 68, 68)');

  await activateSelect(page);
  await page.mouse.move(270, 220);
  await page.mouse.down();
  await page.mouse.move(410, 340, { steps: 5 });
  await expect(shapes.first()).toHaveCSS('stroke', 'rgb(59, 130, 246)');
  await expect(shapes.nth(1)).toHaveCSS('stroke', 'rgb(239, 68, 68)');
  await page.mouse.up();
  await page.keyboard.down('Shift');
  await page.mouse.click(540, 250);
  await page.keyboard.up('Shift');
  await expect(shapes.nth(1)).toHaveCSS('stroke', 'rgb(59, 130, 246)');

  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Export' });
  await dialog.getByRole('button', { name: /^Format:/ }).click();
  await dialog.getByRole('option', { name: 'SVG', exact: true }).click();
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    dialog.getByRole('button', { name: 'Export', exact: true }).click(),
  ]);
  const path = await file.path();
  if (!path) throw new Error('Missing SVG export');
  const svg = await readFile(path, 'utf8');
  expect(svg).not.toContain('is-selected');
  expect(svg).not.toContain('#3b82f6');
  await page.mouse.click(750, 500);
  await expect(shapes.first()).toHaveCSS('stroke', 'rgb(239, 68, 68)');
  await expect(shapes.nth(1)).toHaveCSS('stroke', 'rgb(239, 68, 68)');
});

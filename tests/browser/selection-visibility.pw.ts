// Ensures drawing does not show selection boxes until Select explicitly selects artwork.
import { test } from './editor-test';
import { expect, type Page } from '@playwright/test';
import { activateSelect } from './select-tool-helper';

/** Draws between two screen coordinates. */
async function drag(
  page: Page,
  x: number,
  y: number,
  endX: number,
  endY: number,
): Promise<void> {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(endX, endY, { steps: 5 });
  await page.mouse.up();
}

test('shows bounding boxes only after selecting an outline in Select mode', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await drag(page, 300, 250, 400, 310);
  await expect(page.locator('.artwork rect')).toHaveCount(1);
  await expect(page.locator('.selection-overlay')).toBeHidden();
  await activateSelect(page);
  await expect(page.locator('.selection-overlay')).toBeHidden();
  await page.mouse.click(350, 250);
  await expect(page.locator('.selection-outline:visible')).toHaveCount(1);
  await page.getByRole('button', { name: 'Lines', exact: true }).click();
  await page.getByRole('button', { name: 'Line', exact: true }).click();
  await expect(page.locator('.selection-overlay')).toBeHidden();
  await drag(page, 500, 300, 600, 300);
  await expect(page.locator('.selection-overlay')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(
    page.getByRole('button', { name: 'Select', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.selection-overlay')).toBeHidden();
  await page.mouse.click(550, 300);
  await expect(page.locator('.selection-overlay')).toBeVisible();
  await page.mouse.click(750, 500);
  await expect(page.locator('.selection-overlay')).toBeHidden();
});

test('arc controls and full transform require selection before use', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Arcs', exact: true }).click();
  await page.getByRole('button', { name: 'Centre arc', exact: true }).click();
  await drag(page, 300, 250, 350, 250);
  await expect(page.locator('.selection-overlay')).toBeHidden();
  await activateSelect(page);
  await expect(page.locator('.selection-overlay')).toBeHidden();
  await page.mouse.click(300, 200);
  await expect(page.locator('.arc-control:visible')).toHaveCount(4);
  await page.mouse.dblclick(300, 250);
  await expect(page.locator('.selection-handle:visible')).toHaveCount(9);
});

test('Properties stays empty until artwork is selected in Select mode', async ({
  page,
}) => {
  await page.goto('/');
  const properties = page.getByRole('button', {
    name: 'Properties',
    exact: true,
  });
  const panel = page.getByRole('region', { name: 'Properties menu' });
  const empty = panel.getByText('No object selected');
  await properties.click();
  await expect(empty).toBeVisible();
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await properties.click();
  await expect(empty).toBeVisible();
  await expect(panel.locator('.properties-fields')).toBeHidden();
  await drag(page, 300, 250, 400, 310);
  await properties.click();
  await expect(empty).toBeVisible();
  await activateSelect(page);
  await properties.click();
  await expect(empty).toBeVisible();
  await page.mouse.click(350, 250);
  await properties.click();
  await expect(empty).toBeHidden();
  await expect(panel.getByLabel('Width', { exact: true })).toHaveValue('10');
  await page.mouse.click(600, 500);
  await properties.click();
  await expect(empty).toBeVisible();
  await page.getByRole('button', { name: 'Arcs', exact: true }).click();
  await page.getByRole('button', { name: 'Centre arc', exact: true }).click();
  await drag(page, 500, 250, 550, 250);
  await properties.click();
  await expect(empty).toBeVisible();
  await activateSelect(page);
  await page.mouse.click(500, 200);
  await properties.click();
  await expect(panel.getByLabel('Arc radius (mm)')).toHaveValue('5');
});

// Verifies the selection bar closes multiple open paths as one undoable edit.
import { expect, test } from '@playwright/test';
import { activateSelect } from './select-tool-helper';

test('connects selected open paths and restores them with one undo', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Lines', exact: true }).click();
  await page.getByRole('button', { name: 'Polyline', exact: true }).click();
  for (const x of [300, 500]) {
    await page.mouse.click(x, 250);
    await page.mouse.click(x + 80, 250);
    await page.mouse.click(x + 80, 320);
    await page.keyboard.press('Enter');
  }
  await activateSelect(page);
  await page.mouse.click(340, 250);
  await page.keyboard.down('Shift');
  await page.mouse.click(540, 250);
  await page.keyboard.up('Shift');
  const bar = page.getByRole('group', { name: 'Selection bar' });
  const button = bar.getByRole('button', { name: 'Close path' });
  await expect(button).toBeVisible();
  const barBounds = (await bar.boundingBox())!;
  const buttonBounds = (await button.boundingBox())!;
  expect(barBounds.width).toBe(328);
  expect(
    barBounds.x + barBounds.width - buttonBounds.x - buttonBounds.width,
  ).toBeCloseTo(4, 1);
  expect(buttonBounds.y - barBounds.y).toBeCloseTo(4, 1);
  expect(
    barBounds.y + barBounds.height - buttonBounds.y - buttonBounds.height,
  ).toBeCloseTo(4, 1);
  await button.hover();
  expect(
    await button.evaluate(
      (element) => getComputedStyle(element).backgroundColor,
    ),
  ).not.toBe('rgba(0, 0, 0, 0)');
  await button.click();
  await expect(bar.getByRole('status')).toHaveText('Paths connected');
  const paths = page.locator('.artwork [data-object-type="polyline"]');
  await expect(paths).toHaveCount(4);
  await expect(paths.nth(2)).toHaveAttribute('d', 'M 38 32 L 50 25');
  await expect(paths.nth(3)).toHaveAttribute('d', 'M 30 25 L 58 32');
  await expect(button).toBeVisible();
  await expect(button).toBeDisabled();
  await expect(paths).toHaveCount(4);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(button).toBeEnabled();
  await expect(bar.getByRole('status')).toHaveCount(0);
  await expect(paths).toHaveCount(2);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(paths).toHaveCount(4);
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await page.getByRole('button', { name: 'Properties for Layer 1' }).click();
  const properties = page.getByRole('dialog', { name: 'Layer properties' });
  await properties.getByRole('button', { name: 'Layer type: Artwork' }).click();
  await properties.getByRole('option', { name: 'Cut', exact: true }).click();
  await properties.getByRole('button', { name: 'Confirm' }).click();
  await page
    .getByRole('button', { name: '3D Visualiser', exact: true })
    .click();
  const preview = page.getByRole('dialog', { name: '3D visualiser' });
  await expect(preview.locator('.preview-3d-canvas')).toBeVisible({
    timeout: 20000,
  });
  await expect(preview.getByText(/too small to preview/)).toHaveCount(0);
});

test('closes an arc by adding its exact straight chord', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Arcs', exact: true }).click();
  await page.getByRole('button', { name: 'Centre arc', exact: true }).click();
  await page.mouse.move(400, 300);
  await page.mouse.down();
  await page.mouse.move(500, 300);
  await page.mouse.up();
  await activateSelect(page);
  await page.mouse.click(400, 200);
  const bar = page.getByRole('group', { name: 'Selection bar' });
  await bar.getByRole('button', { name: 'Close path' }).click();
  await expect(bar.getByRole('status')).toHaveText('Path closed');
  const arc = page.locator('.artwork [data-object-type="arc"]');
  await expect(arc).toHaveAttribute('d', / A .* Z$/);
  const button = bar.getByRole('button', { name: 'Close path' });
  await expect(button).toBeVisible();
  await expect(button).toBeDisabled();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(arc).not.toHaveAttribute('d', / Z$/);
  await expect(button).toBeEnabled();
});

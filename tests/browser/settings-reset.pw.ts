// Verifies section-scoped preference resets and persistence without deleting custom themes.
import { expect, test } from '@playwright/test';

test('restores each settings section without changing the others', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  const grid = dialog.getByRole('region', { name: 'Grid settings' });
  await grid.getByRole('button', { name: /^Appearance:/ }).click();
  await dialog.getByRole('option', { name: 'Lines', exact: true }).click();
  await grid.getByLabel('Grid spacing (mm)').fill('2.5');
  await grid.getByLabel('Major interval (grid steps)').fill('5');
  await dialog.getByRole('button', { name: 'Snapping', exact: true }).click();
  const snapping = dialog.getByRole('region', { name: 'Snapping settings' });
  await snapping.getByRole('checkbox', { name: 'Snap to grid' }).uncheck();
  await snapping.getByRole('checkbox', { name: 'Snap to objects' }).check();
  await snapping.getByLabel('Snap radius (px)').fill('15');
  await snapping
    .getByRole('checkbox', { name: 'Endpoint', exact: true })
    .uncheck();
  await dialog.getByRole('button', { name: 'Grid', exact: true }).click();
  await grid.getByRole('button', { name: 'Restore defaults' }).click();
  await expect(
    grid.getByRole('button', { name: 'Appearance: None' }),
  ).toBeVisible();
  await expect(grid.getByLabel('Grid spacing (mm)')).toHaveValue('1');
  await expect(grid.getByLabel('Major interval (grid steps)')).toHaveValue(
    '10',
  );
  await dialog.getByRole('button', { name: 'Snapping', exact: true }).click();
  await expect(
    snapping.getByRole('checkbox', { name: 'Snap to grid' }),
  ).not.toBeChecked();
  await expect(
    snapping.getByRole('checkbox', { name: 'Snap to objects' }),
  ).toBeChecked();
  await snapping.getByRole('button', { name: 'Restore defaults' }).click();
  await expect(
    snapping.getByRole('checkbox', { name: 'Snap to grid' }),
  ).toBeChecked();
  await expect(
    snapping.getByRole('checkbox', { name: 'Snap to objects' }),
  ).not.toBeChecked();
  await expect(snapping.getByLabel('Snap radius (px)')).toHaveValue('8');
  await expect(
    snapping.getByRole('checkbox', { name: 'Endpoint', exact: true }),
  ).toBeChecked();
  await expect(
    snapping.getByRole('checkbox', { name: 'Extension', exact: true }),
  ).not.toBeChecked();
  await dialog.getByRole('button', { name: 'Appearance', exact: true }).click();
  const appearance = dialog.getByRole('region', {
    name: 'Appearance settings',
  });
  await appearance.getByRole('button', { name: 'Create theme' }).click();
  await appearance.getByLabel('Theme name').fill('Keep me');
  await appearance.getByRole('button', { name: 'Save theme' }).click();
  await appearance.getByRole('button', { name: 'Dark', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'custom');
  await appearance.getByRole('button', { name: 'Restore defaults' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(
    appearance.getByRole('button', { name: 'Light', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(
    appearance.getByRole('button', { name: 'Keep me', exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(grid.getByLabel('Grid spacing (mm)')).toHaveValue('1');
  await dialog.getByRole('button', { name: 'Snapping', exact: true }).click();
  await expect(
    snapping.getByRole('checkbox', { name: 'Snap to grid' }),
  ).toBeChecked();
  await expect(snapping.getByLabel('Snap radius (px)')).toHaveValue('8');
  await dialog.getByRole('button', { name: 'Appearance', exact: true }).click();
  await expect(
    appearance.getByRole('button', { name: 'Keep me', exact: true }),
  ).toBeVisible();
});

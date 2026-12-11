// Exercises the sole remaining generator through its menu and Search.
import { test, expect } from '@playwright/test';

test('the generator menu contains only Box Joint', async ({ page }) => {
  await page.goto('/');
  const trigger = page.getByRole('button', { name: 'Generators', exact: true });
  await trigger.click();
  const menu = page.getByRole('region', { name: 'Generators menu' });
  await expect(menu.getByRole('button')).toHaveCount(1);
  await menu.getByRole('button', { name: 'Box Joint', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Box & finger joints' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: /Profile:/ }).click();
  await expect(dialog.getByRole('option')).toHaveText([
    'Closed finger-jointed box · 6 panels',
    'Open finger-jointed box · 5 panels',
  ]);
  await dialog
    .getByRole('option', { name: 'Open finger-jointed box · 5 panels' })
    .click();
  await dialog.getByRole('button', { name: 'Insert paths' }).click();
  await expect(page.locator('.artwork > *')).toHaveCount(5);
});

test('Box Joint is searchable, validates dimensions, inserts six panels and supports undo', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  const input = page.getByRole('combobox', { name: 'Search tools' });
  for (const term of [
    'pinion',
    'living hinge',
    'tab and slot',
    'maze',
    'halftone',
    'colour by numbers',
  ]) {
    await input.fill(term);
    await expect(page.getByText('No tools found')).toBeVisible();
  }
  await input.fill('box joint');
  await page.getByRole('option', { name: 'Box Joint', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Box & finger joints' });
  const width = dialog.getByLabel('Outside width (mm)', { exact: true });
  const insert = dialog.getByRole('button', { name: 'Insert paths' });
  await width.fill('0');
  await expect(insert).toBeDisabled();
  await expect(dialog.getByRole('status')).toContainText(
    'Outside width must be',
  );
  await width.fill('120');
  await expect(insert).toBeEnabled();
  await insert.click();
  await expect(page.locator('.artwork > *')).toHaveCount(6);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.locator('.artwork > *')).toHaveCount(0);
});

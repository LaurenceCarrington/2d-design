// Verifies that removing the picker leaves the File menu usable.
import { expect, test } from '@playwright/test';

test('opens a new document without showing a document picker', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Untitled 1' })).toBeVisible();
  await expect(page.locator('.document-switcher')).toHaveCount(0);
  await expect(
    page.getByRole('region', { name: 'Open documents' }),
  ).toHaveCount(0);

  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Untitled 2' })).toBeVisible();
  await expect(page.locator('.document-switcher')).toHaveCount(0);
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Rectangle', exact: true }),
  ).toBeVisible();
});

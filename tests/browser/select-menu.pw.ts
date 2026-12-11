// Verifies the Select popout does not switch tools until an entry is chosen.
import { expect, test } from '@playwright/test';

test('Select menu opens without activating a tool and switches only on an entry', async ({
  page,
}) => {
  await page.goto('/');
  const select = page
    .locator('.placeholder-buttons > .menu-control')
    .first()
    .locator('button.placeholder-button');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await select.click();
  const menu = page.getByRole('region', { name: 'Select menu' });
  await expect(menu).toBeVisible();
  await expect(page.getByRole('status')).toContainText('Rectangle');
  await expect(select).toHaveAttribute('aria-pressed', 'false');
  await menu.getByRole('button', { name: 'Node Editing', exact: true }).click();
  await expect(menu).toBeHidden();
  await expect(select).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('status')).toContainText('Node Editing');
  await select.click();
  await expect(page.getByRole('status')).toContainText('Node Editing');
  await menu.getByRole('button', { name: 'Select', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Select');
  await expect(menu).toBeHidden();
  await select.click();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(select).toBeFocused();
});

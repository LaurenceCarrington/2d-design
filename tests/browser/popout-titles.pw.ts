// Checks popout titles and title-free field dropdowns without changing their controls.
import { expect, test } from '@playwright/test';

test('keeps titles on panels and search, while other menus have none', async ({
  page,
}) => {
  await page.goto('/');
  for (const name of ['File', 'Shapes', 'Lines', 'Arcs', 'Delete']) {
    await page.getByRole('button', { name, exact: true }).click();
    const menu = page.getByRole('region', { name: `${name} menu` });
    await expect(menu).toHaveCSS('padding', '8px');
    await expect(menu.getByRole('heading')).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
  for (const name of ['Layers', 'Properties']) {
    await page.getByRole('button', { name, exact: true }).click();
    const menu = page.getByRole('region', { name: `${name} menu` });
    await expect(menu).toHaveCSS('padding', '8px');
    const heading = menu.getByRole('heading', {
      name: name === 'Layers' ? '0 objects' : name,
      exact: true,
    });
    await expect(heading).toBeVisible();
    await expect(heading).toHaveCSS('font-size', '12px');
    await page.keyboard.press('Escape');
  }
  await page.getByRole('button', { name: /^Current document:/ }).click();
  await expect(
    page
      .getByRole('region', { name: 'Open documents' })
      .getByRole('heading', { name: 'Documents' }),
  ).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Search results' }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await settings.getByRole('button', { name: /^Appearance:/ }).click();
  const list = settings.getByRole('listbox', { name: 'Appearance options' });
  await expect(list.locator('.menu-heading')).toHaveCount(0);
  await expect(list.getByRole('option', { name: 'Dots' })).toBeVisible();
});

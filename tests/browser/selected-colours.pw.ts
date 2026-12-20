// Verifies selected interface controls stay legible on their dark backgrounds.
import { expect, test } from '@playwright/test';

test('uses dark grey selected surfaces with readable labels and row actions', async ({
  page,
}) => {
  await page.goto('/');
  const file = page.getByRole('button', { name: 'File', exact: true });
  await file.click();
  await expect(file).toHaveCSS(
    'background-color',
    'color(srgb 0.15 0.15 0.15)',
  );
  await expect(file).toHaveCSS('color', 'rgb(255, 255, 255)');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  const name = page.getByRole('button', { name: 'Rename Layer 1' });
  const row = name.locator('..');
  await expect(row).toHaveAttribute('data-active', 'true');
  expect(
    await row.evaluate(
      (element) => getComputedStyle(element, '::before').backgroundColor,
    ),
  ).toBe('color(srgb 0.15 0.15 0.15)');
  await expect(name).toHaveCSS('color', 'rgb(255, 255, 255)');
  const visibility = page.getByRole('button', { name: 'Hide Layer 1' });
  await visibility.hover();
  await expect(visibility).toHaveCSS('color', 'rgb(255, 255, 255)');
  expect(
    await visibility.evaluate(
      (element) => getComputedStyle(element, '::before').backgroundColor,
    ),
  ).toBe('rgb(64, 64, 64)');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const grid = page.getByRole('button', { name: 'Grid', exact: true });
  await expect(grid).toHaveCSS(
    'background-color',
    'color(srgb 0.15 0.15 0.15)',
  );
  await expect(grid).toHaveCSS('color', 'rgb(255, 255, 255)');
  await page.evaluate(() => {
    document.documentElement.dataset.theme = 'dark';
  });
  await expect(grid).toHaveCSS(
    'background-color',
    'color(srgb 0.235294 0.235294 0.235294)',
  );
  await expect(grid).toHaveCSS('color', 'rgb(255, 255, 255)');
});

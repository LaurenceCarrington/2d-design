// Checks that selected tools and confirmation actions share their theme colour.
import { expect, test } from '@playwright/test';

test('selected tools and confirm buttons share colours in light and dark themes', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  const shapes = page.getByRole('button', { name: 'Shapes', exact: true });
  await expect(shapes).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const confirm = page
    .getByRole('dialog', { name: 'Export' })
    .getByRole('button', { name: 'Export', exact: true });
  const colours: string[] = [];
  for (const theme of ['light', 'dark'] as const) {
    await page.locator('html').evaluate((root, value) => {
      root.dataset.theme = value;
      root.dataset.mode = value;
    }, theme);
    const selected = await shapes.evaluate(
      (element) => getComputedStyle(element).backgroundColor,
    );
    await expect(confirm).toHaveCSS('background-color', selected);
    colours.push(selected);
  }
  expect(colours[0]).not.toBe(colours[1]);
});

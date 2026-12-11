// Checks that every tool popout reflects the single active editor tool.
import { expect, test } from '@playwright/test';

test('highlights the active tool across menus and Search', async ({ page }) => {
  await page.goto('/');
  for (const [group, tool] of [
    ['Select', 'Node Editing'],
    ['Shapes', 'Rectangle'],
    ['Lines', 'Line'],
    ['Arcs', 'Centre arc'],
    ['Delete', 'Line Delete'],
  ] as const) {
    await page.getByRole('button', { name: group, exact: true }).click();
    const menu = page.getByRole('region', { name: `${group} menu` });
    const entry = menu.getByRole('button', { name: tool, exact: true });
    await expect(entry).toHaveAttribute('aria-pressed', 'false');
    await entry.click();
    await page.getByRole('button', { name: group, exact: true }).click();
    await expect(entry).toHaveAttribute('aria-pressed', 'true');
    await expect(entry).toHaveCSS('color', 'rgb(255, 255, 255)');
    await page.keyboard.press('Escape');
  }
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  const input = page.getByRole('combobox', { name: 'Search tools' });
  await input.fill('Circle');
  await page.getByRole('option', { name: 'Circle', exact: true }).click();
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  const menu = page.getByRole('region', { name: 'Shapes menu' });
  await expect(
    menu.getByRole('button', { name: 'Circle', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(
    menu.getByRole('button', { name: 'Rectangle', exact: true }),
  ).toHaveAttribute('aria-pressed', 'false');
});

test('highlights Text without highlighting Shapes', async ({ page }) => {
  await page.goto('/');
  const shapes = page.getByRole('button', { name: 'Shapes', exact: true });
  const text = page.getByRole('button', { name: 'Text', exact: true });
  await shapes.click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await expect(shapes).toHaveAttribute('aria-pressed', 'true');
  await text.click();
  await expect(text).toHaveAttribute('aria-pressed', 'true');
  await expect(shapes).toHaveAttribute('aria-pressed', 'false');

  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByRole('combobox', { name: 'Search tools' }).fill('Text');
  await page.getByRole('option', { name: 'Text', exact: true }).click();
  await expect(text).toHaveAttribute('aria-pressed', 'true');
  await expect(shapes).toHaveAttribute('aria-pressed', 'false');
});

// Exercises searchable tool activation and keyboard access in the editor.
import { expect, test, type Page } from '@playwright/test';

/** Opens the composite Search control and returns its focused input. */
async function openSearch(page: Page) {
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  const input = page.getByRole('combobox', { name: 'Search tools' });
  await expect(input).toBeFocused();
  return input;
}

test('lists all implemented tools and activates each matching result', async ({
  page,
}) => {
  await page.goto('/');
  for (const [name, group] of [
    ['Select', 'Select'],
    ['Node Editing', 'Select'],
    ['Rectangle', 'Shapes'],
    ['Ellipse', 'Shapes'],
    ['Circle', 'Shapes'],
    ['Polygon', 'Shapes'],
    ['Star', 'Shapes'],
    ['Line', 'Lines'],
    ['Polyline', 'Lines'],
    ['Spline', 'Lines'],
    ['Free hand', 'Lines'],
    ['Dissect Delete', 'Delete'],
    ['Centre arc', 'Arcs'],
    ['Three-point arc', 'Arcs'],
    ['Start–end arc', 'Arcs'],
    ['Line Delete', 'Delete'],
    ['Delete Fill', 'Delete'],
    ['Text', 'Text'],
    ['Fill colour', 'Fill'],
  ] as const) {
    const input = await openSearch(page);
    await input.fill(name);
    await expect(page.getByRole('option', { name, exact: true })).toBeVisible();
    await page.getByRole('option', { name, exact: true }).click();
    await expect(
      page.getByRole('button', { name: group, exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
    if (name !== 'Fill colour')
      await expect(page.locator('.workspace')).toBeFocused();
    else await page.getByRole('button', { name: 'Close Fill colour' }).click();
    await expect(
      page.getByRole('button', { name: 'Search', exact: true }),
    ).toHaveAttribute('aria-expanded', 'false');
  }
});

test('filters results, supports arrow keys and Enter, and dismisses on Escape or outside click', async ({
  page,
}) => {
  await page.goto('/');
  let input = await openSearch(page);
  await expect(
    page.getByRole('option', { name: 'Spline', exact: true }),
  ).toBeVisible();
  await input.fill('line');
  await expect(
    page.getByRole('option', { name: 'Spline', exact: true }),
  ).toBeVisible();
  await input.press('ArrowDown');
  await input.press('ArrowDown');
  await expect(
    page.getByRole('option', { name: 'Polyline', exact: true }),
  ).toHaveAttribute('aria-selected', 'true');
  await input.press('Enter');
  await expect(
    page.getByRole('button', { name: 'Lines', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.click(300, 250);
  await page.mouse.click(400, 250);
  await page.keyboard.press('Enter');
  await expect(page.locator('.artwork path')).toHaveCount(1);
  input = await openSearch(page);
  await input.fill('not a tool');
  await expect(page.getByText('No tools found')).toBeVisible();
  await input.press('Escape');
  await expect(
    page.getByRole('button', { name: 'Search', exact: true }),
  ).toBeFocused();
  input = await openSearch(page);
  await input.fill('oval');
  await expect(page.getByRole('option', { name: 'Ellipse' })).toBeVisible();
  await page.mouse.click(500, 500);
  await expect(
    page.getByRole('button', { name: 'Search', exact: true }),
  ).toHaveAttribute('aria-expanded', 'false');
});

test('uses unique accessible option IDs across documents', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'File' }).click();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  const input = await openSearch(page);
  await input.fill('rectangle');
  const option = page.getByRole('option', { name: 'Rectangle', exact: true });
  await expect(input).toHaveAttribute(
    'aria-activedescendant',
    (await option.getAttribute('id')) as string,
  );
  await input.press('Enter');
  await expect(page.getByRole('button', { name: 'Shapes' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

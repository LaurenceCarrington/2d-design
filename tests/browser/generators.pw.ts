// Exercises the generators through its menu and Search.
import { test, expect } from '@playwright/test';

test('the generator menu retains both Box Joint profiles', async ({ page }) => {
  await page.goto('/');
  const trigger = page.getByRole('button', { name: 'Generators', exact: true });
  await trigger.click();
  const menu = page.getByRole('region', { name: 'Generators menu' });
  await expect(menu.getByRole('button')).toHaveCount(11);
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

test('opens each new workbench, inserts editable artwork and undoes it', async ({
  page,
}) => {
  await page.goto('/');
  const names = [
    'Living Hinge',
    'Compartment Box',
    'Finger-jointed Sliding Lid Box',
    'Gear',
    'Jigsaw Puzzle',
    'Voronoi',
    'Clock Face',
    'Kerf Test',
    'Material Thickness Test',
    'QR Code',
  ];
  for (const name of names) {
    await page.getByRole('button', { name: 'Generators', exact: true }).click();
    const menu = page.getByRole('region', { name: 'Generators menu' });

    await menu.getByRole('button', { name, exact: true }).click();
    const dialog = page.getByRole('dialog', { name, exact: true });
    await expect(
      dialog.getByRole('button', { name: 'Insert paths' }),
    ).toBeEnabled();
    if (name === 'QR Code') {
      await dialog.getByLabel('Text or URL').fill('https://example.com/test');
      await dialog.getByRole('button', { name: /Profile:/ }).click();
      await dialog
        .getByRole('option', { name: 'High error correction' })
        .click();
      await expect(dialog.getByLabel('Text or URL')).toHaveValue(
        'https://example.com/test',
      );
      await expect(
        dialog.getByRole('button', { name: 'Insert paths' }),
      ).toBeEnabled();
    }

    await dialog.getByRole('button', { name: 'Insert paths' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('.artwork > *').first()).toBeAttached();
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    await expect(page.locator('.artwork > *')).toHaveCount(0);
  }
});
test('finds all generators in Search and resets invalid parameters', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  const input = page.getByRole('combobox', { name: 'Search tools' });
  await input.fill('generators');
  await expect(page.getByRole('option')).toHaveCount(11);
  await input.fill('living hinge');
  await page.getByRole('option', { name: 'Living Hinge', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Living Hinge' });
  const insert = dialog.getByRole('button', { name: 'Insert paths' });
  await dialog.getByLabel('Cut length (mm)').fill('0');
  await expect(insert).toBeDisabled();
  await dialog.getByRole('button', { name: 'Reset parameters' }).click();
  await expect(insert).toBeEnabled();
  await dialog.getByRole('button', { name: /Profile:/ }).click();
  await dialog.getByRole('option', { name: 'Chevron slots' }).click();
  await expect(insert).toBeEnabled();
  await insert.click();
  await expect(dialog).toBeHidden();
});

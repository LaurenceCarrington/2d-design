// Checks the Settings layout, accessible controls, and modal dismissal behaviour.
import { expect, test } from '@playwright/test';

test('shows theme choices and returns to existing settings', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  const appearance = dialog.getByRole('button', {
    name: 'Appearance',
    exact: true,
  });
  await appearance.click();
  await expect(appearance).toHaveAttribute('aria-current', 'page');
  const section = dialog.getByRole('region', { name: 'Appearance settings' });
  await expect(
    section.getByRole('heading', { name: 'Appearance' }),
  ).toBeVisible();
  for (const name of ['Light', 'Dark', 'System']) {
    await expect(
      section.getByRole('button', { name, exact: true }),
    ).toBeEnabled();
  }
  await expect(
    section.getByText('Choose light, dark, or follow your device.'),
  ).toBeVisible();
  await expect(
    section.getByText('Choose the default or an animal colour palette.'),
  ).toBeVisible();
  const mode = section.getByRole('group', { name: 'Mode options' });
  const theme = section.getByRole('group', { name: 'Theme options' });
  await expect(
    mode.getByRole('button', { name: 'System', exact: true }),
  ).toBeVisible();
  await expect(
    mode.getByRole('button', { name: 'Light', exact: true }),
  ).toBeVisible();
  await expect(
    mode.getByRole('button', { name: 'Dark', exact: true }),
  ).toBeVisible();
  await expect(
    theme.getByRole('img', { name: 'Current theme: Default' }),
  ).toBeVisible();
  await expect(
    theme.getByRole('button', { name: 'More themes', exact: true }),
  ).toBeVisible();
  expect((await mode.boundingBox())!.y).toBeLessThan(
    (await theme.boundingBox())!.y,
  );
  await dialog.getByRole('button', { name: 'Grid', exact: true }).click();
  await expect(dialog.getByLabel('Grid spacing (mm)')).toBeVisible();
  await expect(section).toBeHidden();
});

test('keeps a dropdown separate when it must open above its field', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  const trigger = dialog.getByRole('button', { name: /^Appearance:/ });
  // Position the field near the viewport bottom to exercise the upward placement.
  await trigger.evaluate((element) => {
    element.style.position = 'fixed';
    element.style.bottom = '16px';
    element.style.left = '32px';
    element.style.width = '160px';
  });
  await trigger.evaluate((element) => element.click());
  const menu = dialog.getByRole('listbox', { name: 'Appearance options' });
  await expect(menu).toBeVisible();
  await expect(menu).toHaveAttribute('data-placement', 'above');
  const fieldBox = (await trigger.boundingBox())!;
  const menuBox = (await menu.boundingBox())!;
  expect(menuBox.x).toBeCloseTo(fieldBox.x, 1);
  expect(menuBox.width).toBeCloseTo(fieldBox.width, 1);
  expect(fieldBox.y - (menuBox.y + menuBox.height)).toBeCloseTo(8, 1);
  await expect(trigger).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('shows the existing settings in described rows and keeps modal interactions intact', async ({
  page,
}) => {
  await page.goto('/');
  const file = page.getByRole('button', { name: 'File', exact: true });
  await file.click();
  const trigger = page.getByRole('button', { name: 'Settings', exact: true });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await expect(file).toHaveAttribute('aria-expanded', 'false');
  await expect(
    dialog.getByRole('heading', { name: 'Preferences' }),
  ).toBeVisible();
  await expect(
    dialog.getByRole('heading', { name: 'Grid', exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByLabel('Grid spacing (mm)'),
  ).toHaveAccessibleDescription('Set the distance between grid points.');
  expect(
    await dialog.evaluate(
      (element) => getComputedStyle(element, '::backdrop').backgroundColor,
    ),
  ).toBe('rgba(0, 0, 0, 0)');
  const appearance = dialog.getByRole('button', { name: /^Appearance:/ });
  await appearance.click();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await expect(appearance).toBeFocused();
  await dialog.getByRole('button', { name: 'Snapping', exact: true }).click();
  const toggle = dialog.getByRole('checkbox', { name: 'Snap to grid' });
  await expect(
    dialog.getByRole('heading', { name: 'Snapping', exact: true }),
  ).toBeVisible();
  await toggle.check();
  await toggle.focus();
  await page.keyboard.press('Tab');
  await expect(
    dialog.getByRole('checkbox', { name: 'Snap to objects' }),
  ).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(toggle).toBeFocused();
  await page.mouse.click(4, 4);
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await trigger.click();
  await expect(toggle).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('keeps both settings sections evenly inset at wide and narrow sizes', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1800, height: 900 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  for (const width of [1800, 720, 375]) {
    await page.setViewportSize({ width, height: 900 });
    for (const name of ['Grid', 'Snapping']) {
      await dialog.getByRole('button', { name, exact: true }).click();
      const content = (await dialog
        .locator('.settings-content')
        .boundingBox())!;
      const row = (await dialog
        .locator('.grid-settings:visible .grid-setting-field')
        .first()
        .boundingBox())!;
      expect(row.x - content.x).toBeCloseTo(
        content.x + content.width - row.x - row.width,
        1,
      );
    }
  }
});

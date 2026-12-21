// Checks the Settings layout, accessible controls, and modal dismissal behaviour.
import { expect, test } from '@playwright/test';
import { activateSelect } from './select-tool-helper';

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
  const accessibility = dialog.getByRole('button', {
    name: 'Accessibility',
    exact: true,
  });
  await accessibility.press('Enter');
  await expect(accessibility).toHaveAttribute('aria-current', 'page');
  const accessibilitySection = dialog.getByRole('region', {
    name: 'Accessibility settings',
  });
  await expect(accessibilitySection).toBeFocused();
  await expect(accessibilitySection.getByRole('slider')).toHaveCount(3);
  await expect(section).toBeHidden();
  await dialog.getByRole('button', { name: 'Grid', exact: true }).click();
  await expect(dialog.getByLabel('Grid spacing (mm)')).toBeVisible();
  await expect(accessibilitySection).toBeHidden();
});

test('scales text, icons and buttons independently and saves the preferences', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('button', { name: 'Not now', exact: true }).click();
  const settings = page.getByRole('button', { name: 'Settings', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  const accessibility = dialog.getByRole('button', { name: 'Accessibility' });
  const text = dialog.getByRole('slider', { name: 'Text scale' });
  const icons = dialog.getByRole('slider', { name: 'Icon scale' });
  const menus = dialog.getByRole('slider', { name: 'Menu and button scale' });
  const close = dialog.getByRole('button', { name: 'Close settings' });
  const closeIcon = close.locator('svg');
  await settings.click();
  await accessibility.click();
  await expect(dialog.getByText('Preview', { exact: true })).toHaveCount(0);
  await expect(accessibility).toHaveCSS('font-size', '13px');
  await expect(closeIcon).toHaveCSS('width', '18px');
  await expect(close).toHaveCSS('width', '32px');

  await text.press('End');
  await expect(accessibility).toHaveCSS('font-size', '19.5px');
  await expect(closeIcon).toHaveCSS('width', '18px');
  await expect(close).toHaveCSS('width', '32px');
  await icons.press('End');
  await expect(closeIcon).toHaveCSS('width', '27px');
  await expect(close).toHaveCSS('width', '32px');
  await menus.press('End');
  await expect(close).toHaveCSS('width', '48px');
  await expect(close).toHaveCSS('height', '48px');
  await expect(closeIcon).toHaveCSS('width', '27px');

  await page.keyboard.press('Escape');
  const shapes = page.getByRole('button', { name: 'Shapes', exact: true });
  await expect(shapes).toHaveCSS('width', '60px');
  await expect(shapes).toHaveCSS('height', '60px');
  await shapes.click();
  const rectangle = page.getByRole('button', {
    name: 'Rectangle',
    exact: true,
  });
  await expect(rectangle).toHaveCSS('font-size', '18px');
  await expect(rectangle.locator('svg')).toHaveCSS('width', '27px');
  await expect(rectangle).toHaveCSS('min-height', '54px');
  await rectangle.click();
  await page.mouse.move(300, 300);
  await page.mouse.down();
  await page.mouse.move(450, 400);
  await page.mouse.up();
  await activateSelect(page);
  await page.mouse.click(375, 300);
  const flip = page.getByRole('button', { name: 'Flip horizontal' });
  await expect(flip).toHaveCSS('width', '36px');
  await expect(flip).toHaveCSS('height', '36px');

  await page.reload();
  await page.setViewportSize({ width: 375, height: 667 });
  await settings.click();
  await accessibility.click();
  for (const slider of [text, icons, menus])
    await expect(slider).toHaveValue('150');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Generators', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Box Joint' })).toBeVisible();
  await settings.click();
  await dialog.getByRole('button', { name: 'Restore defaults' }).click();
  for (const slider of [text, icons, menus])
    await expect(slider).toHaveValue('100');
  await page.keyboard.press('Escape');
  await expect(shapes).toHaveCSS('width', '40px');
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

test('persists the bold switch and interface font with independent resets', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const settings = page.getByRole('button', { name: 'Settings', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  const accessibility = dialog.getByRole('button', { name: 'Accessibility' });
  const appearance = dialog.getByRole('button', {
    name: 'Appearance',
    exact: true,
  });
  const bold = dialog.getByRole('switch', { name: 'Bold text' });
  const font = dialog.getByRole('button', { name: /^Interface font:/ });

  await settings.click();
  await accessibility.click();
  await expect(bold).not.toBeChecked();
  await bold.press('Space');
  await expect(bold).toBeChecked();
  await appearance.click();
  await expect(font).toHaveAccessibleName('Interface font: System default');
  await font.press('ArrowDown');
  await page.keyboard.press('Shift+Tab');
  await expect(
    dialog.getByRole('button', { name: 'Create theme' }),
  ).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(font).toBeFocused();
  await font.press('ArrowDown');
  await page.keyboard.press('Tab');
  await expect(
    dialog.getByRole('button', { name: 'Restore defaults' }),
  ).toBeFocused();
  await font.press('ArrowDown');
  const list = dialog.getByRole('listbox', { name: 'Interface font options' });
  await expect(
    list.getByRole('option', { name: 'System default' }),
  ).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(font).toHaveAccessibleName('Interface font: Inter');
  await expect(font).toHaveCSS('font-weight', '700');
  await expect(font).toHaveCSS('font-family', /2D Design Inter/);
  expect(
    await page.evaluate(async () => {
      const faces = await document.fonts.load('700 13px "2D Design Inter"');
      return faces.some((face) => face.status === 'loaded');
    }),
  ).toBe(true);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  const rectangle = page.getByRole('button', {
    name: 'Rectangle',
    exact: true,
  });
  await expect(rectangle).toHaveCSS('font-family', /2D Design Inter/);
  await expect(rectangle).toHaveCSS('font-weight', '700');

  await page.reload();
  await settings.click();
  await appearance.click();
  await expect(font).toHaveAccessibleName('Interface font: Inter');
  await dialog.getByRole('button', { name: 'Restore defaults' }).click();
  await expect(font).toHaveAccessibleName('Interface font: System default');
  await expect(font).toHaveCSS('font-weight', '700');
  await accessibility.click();
  await expect(bold).toBeChecked();
  await dialog.getByRole('button', { name: 'Restore defaults' }).click();
  await expect(bold).not.toBeChecked();
  await expect(accessibility).toHaveCSS('font-weight', '400');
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

test('keeps canvas focus when the queued Settings close event arrives', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await dialog
    .getByRole('button', { name: 'Close settings' })
    .evaluate(async (button) => {
      // Move focus in the same turn, before the browser dispatches close.
      const closed = new Promise<void>((resolve) =>
        button.closest('dialog')!.addEventListener('close', () => resolve(), {
          once: true,
        }),
      );
      (button as HTMLButtonElement).click();
      document.querySelector<SVGSVGElement>('.workspace')!.focus();
      await closed;
    });
  const canvas = page.locator('.workspace');
  await expect(canvas).toBeFocused();
  await page.keyboard.down('Space');
  await expect(canvas).toHaveClass(/is-pan-ready/);
  await page.keyboard.up('Space');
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

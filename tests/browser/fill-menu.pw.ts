// Checks the Fill popout and the movable colour panel preview.
import { expect, test } from '@playwright/test';

test('Fill colour opens a movable panel and activates the tool', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  const fill = page.getByRole('button', { name: 'Fill', exact: true });
  const menu = page.getByRole('region', { name: 'Fill menu' });
  await fill.click();
  await expect(menu.getByRole('button')).toHaveText([
    'Fill colour',
    'Fill Pattern',
    'Fill Gradient',
  ]);
  await menu.getByRole('button', { name: 'Fill colour', exact: true }).click();
  await expect(menu).toBeHidden();
  const panel = page.getByRole('region', { name: 'Fill colour', exact: true });
  const handle = page.getByRole('group', { name: 'Move Fill colour panel' });
  await expect(panel).toBeVisible();
  await expect(panel.getByText('Hue & saturation')).toHaveCount(0);
  await expect(panel.getByText('Presets')).toHaveCount(0);
  await expect(panel.locator('.fill-colour-wheel')).toBeVisible();
  await expect(panel.getByLabel('Hex colour')).toHaveValue('#F97316');
  const brightness = panel.getByRole('slider', { name: 'Brightness' });
  const opacity = panel.getByRole('slider', { name: 'Opacity' });
  await expect(brightness).toHaveValue('98');
  await expect(opacity).toHaveValue('100');
  await brightness.fill('65');
  await opacity.fill('40');
  await expect(brightness).toHaveAttribute('aria-valuetext', '65%');
  await expect(opacity).toHaveAttribute('aria-valuetext', '40%');
  await expect(page.locator('.canvas-tool-status')).toContainText(
    'Fill colour',
  );
  const before = (await panel.boundingBox())!;
  const rightControls = (await page.locator('.right-controls').boundingBox())!;
  expect(before.x + before.width).toBeCloseTo(rightControls.x - 8, 0);
  expect(before.y + before.height / 2).toBeCloseTo(350, 0);
  const grip = (await handle.boundingBox())!;
  await page.mouse.move(grip.x + 25, grip.y + 15);
  await page.mouse.down();
  await page.mouse.move(grip.x - 55, grip.y - 35);
  await page.mouse.up();
  const moved = (await panel.boundingBox())!;
  expect(moved.x - before.x).toBeCloseTo(-80, 0);
  expect(moved.y - before.y).toBeCloseTo(-50, 0);
  await handle.press('Shift+ArrowLeft');
  expect((await panel.boundingBox())!.x - moved.x).toBeCloseTo(-10, 0);
  await page.mouse.click(700, 100);
  await expect(panel).toBeVisible();
  await panel.getByRole('button', { name: 'Close Fill colour' }).click();
  await expect(panel).toBeHidden();
  await fill.click();
  await menu.getByRole('button', { name: 'Fill colour' }).click();
  await expect(panel).toBeVisible();
  await expect(handle).toBeFocused();
  await handle.press('Escape');
  await expect(panel).toBeHidden();
  await expect(fill).toBeFocused();
});

test('the colour panel closes when switching documents and fits a resized viewport', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Fill', exact: true }).click();
  await page.getByRole('button', { name: 'Fill colour', exact: true }).click();
  const panel = page.getByRole('region', { name: 'Fill colour', exact: true });
  await page.setViewportSize({ width: 420, height: 400 });
  const bounds = (await panel.boundingBox())!;
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.y).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(420);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(400);
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await expect(panel).toBeHidden();
});

test('chooses a colour, previews a closed shape and applies an undoable fill', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(450, 250);
  await page.mouse.down();
  await page.mouse.move(650, 400);
  await page.mouse.up();
  const shape = page.locator('.artwork rect');
  await page.getByRole('button', { name: 'Fill', exact: true }).click();
  await page.getByRole('button', { name: 'Fill colour', exact: true }).click();
  const panel = page.getByRole('region', { name: 'Fill colour', exact: true });
  const wheel = panel.getByRole('slider', { name: 'Hue and saturation' });
  await wheel.click({ position: { x: 85, y: 5 } });
  await expect(panel.getByLabel('Hex colour')).not.toHaveValue('#F97316');
  const hex = panel.getByLabel('Hex colour');
  await hex.fill('#3366CC');
  await hex.press('Enter');
  await panel.getByRole('slider', { name: 'Opacity' }).fill('40');
  await panel.getByRole('button', { name: 'Close Fill colour' }).click();
  await expect(
    page.getByRole('button', { name: 'Fill', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.workspace')).toHaveClass(/is-fill-colour/);
  await page.mouse.move(550, 325);
  await expect(page.locator('.grid-snap-indicator')).toBeHidden();
  const preview = page.locator('.fill-colour-preview');
  await expect(preview.locator('path')).toHaveCount(1);
  await expect(shape).not.toHaveAttribute('data-has-fill');
  await page.mouse.click(550, 325);
  const fill = page.locator('.artwork [data-object-type="fill-region"]');
  await expect(fill).toHaveCSS('fill', 'rgb(51, 102, 204)');
  await expect(fill).toHaveCSS('fill-opacity', '0.4');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(fill).toHaveCount(0);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(fill).toHaveCSS('fill', 'rgb(51, 102, 204)');
  await page.mouse.move(700, 450);
  await expect(preview.locator('path')).toHaveCount(0);
});

test('suppresses grid and object snap feedback only while Fill colour is active', async ({
  page,
}) => {
  await page.goto('/');
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await settings.getByRole('button', { name: 'Snapping', exact: true }).click();
  await settings.getByRole('checkbox', { name: 'Snap to grid' }).uncheck();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(303, 253);
  await page.mouse.down();
  await page.mouse.move(403, 353);
  await page.mouse.up();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await settings.getByRole('button', { name: 'Snapping', exact: true }).click();
  await settings.getByRole('checkbox', { name: 'Snap to grid' }).check();
  await settings.getByRole('checkbox', { name: 'Snap to objects' }).check();
  await settings
    .getByRole('checkbox', { name: 'Nearest', exact: true })
    .uncheck();
  await page.keyboard.press('Escape');
  const marker = page.locator('.grid-snap-indicator');
  const label = page.locator('.snap-indicator-label');
  await page.mouse.move(405, 355);
  await expect(marker).toBeVisible();
  await expect(label).toHaveText('Endpoint');

  await page.getByRole('button', { name: 'Fill', exact: true }).click();
  await page.getByRole('button', { name: 'Fill colour', exact: true }).click();
  await page.mouse.move(405, 355);
  await expect(marker).toBeHidden();
  await expect(label).toBeHidden();
  await page.mouse.move(550, 400);
  await expect(marker).toBeHidden();
  await expect(label).toBeHidden();

  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(405, 355);
  await expect(marker).toBeVisible();
  await expect(label).toHaveText('Endpoint');
  await page.mouse.move(550, 400);
  await expect(marker).toBeVisible();
  await expect(label).toHaveText('Grid');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await settings.getByRole('button', { name: 'Snapping', exact: true }).click();
  await expect(
    settings.getByRole('checkbox', { name: 'Snap to grid' }),
  ).toBeChecked();
  await expect(
    settings.getByRole('checkbox', { name: 'Snap to objects' }),
  ).toBeChecked();
});

test('shows the panel move focus only for keyboard use', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Fill', exact: true }).click();
  await page.getByRole('button', { name: 'Fill colour', exact: true }).click();
  const handle = page.getByRole('group', { name: 'Move Fill colour panel' });
  const panel = page.getByRole('region', { name: 'Fill colour', exact: true });
  await expect(handle).toBeFocused();
  await expect(handle).toHaveCSS('outline-style', 'none');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(handle).toBeFocused();
  await expect(handle).toHaveCSS('outline-style', 'solid');
  await expect(handle).toHaveCSS('outline-width', '2px');
  const before = (await panel.boundingBox())!;
  const bounds = (await handle.boundingBox())!;
  await page.mouse.move(bounds.x + 20, bounds.y + 15);
  await page.mouse.down();
  await expect(handle).toHaveCSS('outline-style', 'none');
  await page.mouse.move(bounds.x - 40, bounds.y + 15);
  await page.mouse.up();
  expect((await panel.boundingBox())!.x).toBeCloseTo(before.x - 60, 0);
  await expect(handle).toHaveCSS('outline-style', 'none');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(handle).toHaveCSS('outline-style', 'solid');
});

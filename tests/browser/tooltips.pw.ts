// Checks the shared tooltip presentation and keyboard dismissal.
import { expect, test } from '@playwright/test';

test('shows titled controls on hover and keyboard focus without trapping Escape', async ({
  page,
}) => {
  await page.goto('/');
  const select = page.getByRole('button', { name: 'Select', exact: true });
  const tooltip = page.locator('#editor-tooltip');

  await select.hover();
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toHaveText('Select');
  // CSS colour serialization varies for color-mix; compare rendered sRGB bytes.
  expect(await tooltip.evaluate(el => {
    const context = document.createElement('canvas').getContext('2d')!;
    context.fillStyle = getComputedStyle(el).backgroundColor;
    context.fillRect(0, 0, 1, 1);
    return Array.from(context.getImageData(0, 0, 1, 1).data);
  })).toEqual([38, 38, 38, 255]);
  await page.mouse.move(500, 100);
  await expect(tooltip).toHaveCount(0);
  await expect(select).toHaveAttribute('title', 'Select');

  await page.keyboard.press('Tab');
  await select.focus();
  await expect(tooltip).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(tooltip).toHaveCount(0);
});

test('keeps tooltips visible above a modal and allows Escape to close it', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  const close = dialog.getByRole('button', { name: 'Close settings' });
  await close.hover();
  await expect(dialog.locator('#editor-tooltip')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('uses dark surfaces for button and export information tooltips in dark mode', async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem('2d-design-theme-v1', 'dark'),
  );
  await page.goto('/');
  await page.getByRole('button', { name: 'Text', exact: true }).hover();
  const buttonTooltip = page.locator('#editor-tooltip');
  await expect(buttonTooltip).toBeVisible();
  await expect(buttonTooltip).toHaveCSS('background-color', 'rgb(56, 56, 56)');
  await expect(buttonTooltip).toHaveCSS('color', 'rgb(250, 250, 250)');

  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Export' });
  await dialog.getByRole('button', { name: 'Export details' }).hover();
  const infoTooltip = dialog.locator('.export-info-tooltip');
  await expect(infoTooltip).toBeVisible();
  await expect(infoTooltip).toHaveCSS('background-color', 'rgb(56, 56, 56)');
  await expect(infoTooltip).toHaveCSS('color', 'rgb(250, 250, 250)');
});

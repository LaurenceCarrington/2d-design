// Checks the reference's sans and monospace typography roles across the editor.
import { expect, test } from '@playwright/test';
import { openPreview } from './preview-3d-helper';
import { activateSelect } from './select-tool-helper';

test('uses system sans for interface text and monospace for numeric values and hints', async ({
  page,
}) => {
  await page.goto('/');
  const body = page.locator('body');
  await expect(body).toHaveCSS('font-family', /ui-sans-serif/);
  await expect(body).toHaveCSS('font-weight', '300');
  const project = page
    .getByRole('region', { name: 'Untitled 1' })
    .locator('.recovery-project-row button:first-child');
  await expect(project).toHaveCSS('font-size', '13px');
  await expect(project).toHaveCSS('font-weight', '400');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  const option = page.getByRole('button', { name: 'Rectangle', exact: true });
  await expect(option).toHaveCSS('font-family', /ui-sans-serif/);
  await expect(option).toHaveCSS('font-size', '12px');
  await expect(option).toHaveCSS('font-weight', '400');
  await option.click();
  const hint = page.locator('.canvas-tool-hint');
  await expect(hint).toHaveCSS('font-size', '11px');
  await expect(hint).toHaveCSS('font-family', /ui-monospace/);
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(380, 310);
  await page.mouse.up();
  await activateSelect(page);
  await page.mouse.click(340, 250);
  await page.getByRole('button', { name: 'Properties', exact: true }).click();
  const value = page.getByLabel('X', { exact: true });
  await expect(value).toHaveCSS('font-family', /ui-monospace/);
  await expect(value).toHaveCSS('font-size', '12px');
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '32px';
  });
  await expect(value).toHaveCSS('font-size', '24px');
  const numericFit = await value.evaluate((element) => ({
    height: element.clientHeight,
    lineHeight: parseFloat(getComputedStyle(element).lineHeight),
  }));
  expect(numericFit.height).toBeGreaterThanOrEqual(numericFit.lineHeight);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '';
  });
  await openPreview(page, 'empty');
  const materials = page.getByRole('region', { name: 'Preview materials' });
  await expect(materials).toBeVisible();
  const materialSettings = page.getByRole('region', {
    name: 'Material settings',
  });
  await expect(
    materialSettings.getByText('Roughness', { exact: true }),
  ).toHaveCSS('font-family', /ui-sans-serif/);
  await expect(
    materialSettings.getByText('Roughness', { exact: true }),
  ).toHaveCSS('font-size', '13px');
  const output = materialSettings
    .locator('.preview-material-slider output')
    .first();
  await expect(output).toHaveCSS('font-family', /ui-monospace/);
  await expect(output).toHaveCSS('font-size', '12px');
});

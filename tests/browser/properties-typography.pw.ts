// Checks that Properties fields share menu typography and highlight sizing.
import { expect, test } from '@playwright/test';
import { activateSelect } from './select-tool-helper';

test('properties fields use menu tokens and vertically centre their contents', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  const menuOption = page.getByRole('button', {
    name: 'Rectangle',
    exact: true,
  });
  await expect(menuOption).toHaveCSS('font-size', '12px');
  await expect(menuOption).toHaveCSS('line-height', '18px');
  await menuOption.hover();
  const shapeHighlight = await menuOption.evaluate(
    (element) => getComputedStyle(element, '::before').height,
  );
  await menuOption.click();
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(380, 310);
  await page.mouse.up();
  await activateSelect(page);
  await page.mouse.click(340, 250);
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const fileOption = page.getByRole('button', { name: 'New', exact: true });
  await fileOption.hover();
  const fileHighlight = await fileOption.evaluate(
    (element) => getComputedStyle(element, '::before').height,
  );
  expect(shapeHighlight).toBe('32px');
  expect(fileHighlight).toBe(shapeHighlight);
  await page.getByRole('button', { name: 'Properties', exact: true }).click();
  const menu = page.getByRole('region', { name: 'Properties menu' });
  const input = menu.getByLabel('X', { exact: true });
  const field = input.locator('..');
  const label = menu.locator('label').filter({ hasText: /^X$/ });
  await expect(label).toHaveCSS('font-size', '12px');
  await expect(label).toHaveCSS('line-height', '16px');
  await expect(input).toHaveCSS('font-size', '12px');
  await expect(input).toHaveCSS('line-height', '18px');
  await expect(field).toHaveCSS('box-sizing', 'border-box');
  await expect(field).toHaveCSS('height', shapeHighlight);
  await expect(input).toHaveCSS('height', shapeHighlight);

  // Exercise placeholders and a possible unit suffix without adding either to the UI.
  const appearance = await input.evaluate((element) => {
    element.placeholder = 'Value';
    element.value = '';
    const suffix = document.createElement('span');
    suffix.textContent = 'mm';
    element.parentElement!.append(suffix);
    const box = element.parentElement!.getBoundingClientRect();
    const value = element.getBoundingClientRect();
    const unit = suffix.getBoundingClientRect();
    // Chromium reports a placeholder's line-height as normal even with an explicit rule.
    const placeholder = getComputedStyle(element, '::placeholder');
    const unitStyle = getComputedStyle(suffix);
    return {
      placeholderSize: placeholder.fontSize,
      unitSize: unitStyle.fontSize,
      unitLineHeight: unitStyle.lineHeight,
      inputCentreOffset: value.y + value.height / 2 - (box.y + box.height / 2),
      unitCentreOffset: unit.y + unit.height / 2 - (box.y + box.height / 2),
    };
  });
  expect(appearance).toEqual({
    placeholderSize: '12px',
    unitSize: '12px',
    unitLineHeight: '16px',
    inputCentreOffset: 0,
    unitCentreOffset: 0,
  });

  // Labels and numeric values keep independent typography roles.
  await page.evaluate(() => {
    const style = document.documentElement.style;
    style.setProperty('--type-compact', '0.875rem');
    style.setProperty('--leading-compact', '1rem');
    style.setProperty('--menu-row-height', '32px');
    style.setProperty('--menu-highlight-height', '28px');
  });
  await expect(label).toHaveCSS('font-size', '14px');
  await expect(input).toHaveCSS('font-size', '12px');
  await expect(input).toHaveCSS('line-height', '18px');
  await expect(field).toHaveCSS('height', '28px');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await fileOption.hover();
  expect(
    await fileOption.evaluate(
      (element) => getComputedStyle(element, '::before').height,
    ),
  ).toBe('28px');
});

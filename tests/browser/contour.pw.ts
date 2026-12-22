import { expect, test } from '@playwright/test';
import { activateSelect } from './select-tool-helper';

test('preview a contour, reject a collapsed inset and undo a rounded outline', async ({
  page,
}) => {
  await page.goto('/');
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  await button('Shapes').click();
  await button('Rectangle').click();
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(400, 310, { steps: 5 });
  await page.mouse.up();
  await activateSelect(page);
  await page.mouse.click(350, 250);
  await button('Contour').click();
  const dialog = page.getByRole('dialog', { name: 'Contour' });
  await expect(dialog.locator('figcaption')).toHaveText('14 × 10 mm');
  await dialog.getByLabel('Inside').check();
  await expect(dialog.locator('figcaption')).toHaveText('6 × 2 mm');
  await dialog.getByLabel('Offset (mm)').fill('3');
  await expect(button('Create contour')).toBeDisabled();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.locator('.artwork rect')).toHaveCount(1);
  await button('Contour').click();
  await dialog.getByLabel('Round').check();
  await expect(dialog.locator('svg path')).toHaveCount(1);
  await button('Create contour').click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.artwork rect')).toHaveCount(1);
  await expect(page.locator('.artwork path')).toHaveCount(1);
  await button('Undo').click();
  await expect(page.locator('.artwork path')).toHaveCount(0);
  await expect(page.locator('.artwork rect')).toHaveCount(1);
});

test('offset multiple shapes independently and undo the batch together', async ({
  page,
}) => {
  await page.goto('/');
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  await button('Shapes').click();
  await button('Rectangle').click();
  for (const [x, h] of [
    [300, 100],
    [500, 60],
  ]) {
    await page.mouse.move(x, 250);
    await page.mouse.down();
    await page.mouse.move(x + 100, 250 + h, { steps: 5 });
    await page.mouse.up();
  }
  await activateSelect(page);
  await page.mouse.click(350, 250);
  await page.keyboard.down('Shift');
  await page.mouse.click(550, 250);
  await page.keyboard.up('Shift');
  await button('Contour').click();
  const dialog = page.getByRole('dialog', { name: 'Contour' });
  await expect(dialog.locator('svg .contour-original')).toHaveCount(2);
  await expect(dialog.locator('figcaption')).toHaveText('34 × 14 mm');
  await dialog.getByLabel('Inside').check();
  await dialog.getByLabel('Offset (mm)').fill('3');
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(button('Create contours')).toBeDisabled();
  await expect(dialog.locator('svg rect')).toHaveCount(2);
  await dialog.getByLabel('Offset (mm)').fill('1');
  await expect(dialog.locator('figcaption')).toHaveText('28 × 8 mm');
  await button('Create contours').click();
  const rects = page.locator('.artwork rect');
  await expect(rects).toHaveCount(4);
  await expect(page.locator('.selection-object-outline:visible')).toHaveCount(
    2,
  );
  await button('Undo').click();
  await expect(rects).toHaveCount(2);
  await button('Redo').click();
  await expect(rects).toHaveCount(4);
});

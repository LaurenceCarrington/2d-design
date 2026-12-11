// Checks the live spline, cancellation and the committed editable artwork.
import { expect, test } from '@playwright/test';

test('clicks through a smooth preview, commits it, and cancels the next spline', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Lines', exact: true }).click();
  await page.getByRole('button', { name: 'Spline', exact: true }).click();
  await page.mouse.click(300, 250);
  await page.mouse.click(350, 200);
  await page.mouse.move(410, 300);
  const preview = page.locator('.polyline-preview');
  await expect(preview).toHaveAttribute('d', / C /);
  const curve = await preview.getAttribute('d');
  await page.mouse.click(410, 300);
  await page.keyboard.press('Enter');
  await expect(page.locator('.artwork path')).toHaveAttribute('d', curve!);
  await page.mouse.click(430, 300);
  await page.mouse.click(450, 330);
  await page.keyboard.press('Escape');
  await expect(preview).toBeHidden();
  await expect(page.locator('.artwork path')).toHaveCount(1);
  await page.mouse.click(350, 420);
  await page.mouse.click(420, 360);
  await page.mouse.dblclick(490, 440);
  await expect(page.locator('.artwork path')).toHaveCount(2);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.locator('.artwork path')).toHaveCount(1);
});

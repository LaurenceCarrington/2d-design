// Verifies live, reversible marquee feedback in the browser.
import { expect, test } from '@playwright/test';
import { activateSelect } from './select-tool-helper';

test('previews enclosed objects and Shift additions before committing', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  for (const x of [250, 450]) {
    await page.mouse.move(x, 250);
    await page.mouse.down();
    await page.mouse.move(x + 80, 310);
    await page.mouse.up();
  }
  const ids = await page
    .locator('.artwork rect')
    .evaluateAll((items) =>
      items.map((item) => item.getAttribute('data-object-id')),
    );
  await activateSelect(page);
  await page.mouse.move(200, 200);
  await page.mouse.down();
  await page.mouse.move(360, 340);
  const preview = page.locator(
    '.selection-overlay.is-marquee-preview .selection-object-outline',
  );
  await expect(preview).toHaveCount(1);
  await expect(preview.first()).toHaveAttribute('data-object-id', ids[0]!);
  await expect(page.locator('.selection-handle:visible')).toHaveCount(0);
  await page.mouse.move(560, 340);
  await expect(preview).toHaveCount(2);
  await page.mouse.move(360, 340);
  await expect(preview).toHaveCount(1);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(preview).toHaveCount(0);
  await expect(page.locator('.selection-overlay')).toBeHidden();
  await page.mouse.click(280, 250);
  await page.mouse.move(400, 200);
  await page.mouse.down();
  await page.mouse.move(560, 340);
  await expect(preview).toHaveCount(1);
  await expect(preview.first()).toHaveAttribute('data-object-id', ids[1]!);
  await page.keyboard.down('Shift');
  await expect(preview).toHaveCount(2);
  await page.keyboard.up('Shift');
  await expect(preview).toHaveCount(1);
  await page.keyboard.down('Shift');
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await expect(page.locator('.selection-object-outline')).toHaveCount(2);
  await expect(page.locator('.selection-handle:visible')).not.toHaveCount(0);
});

// Verifies Undo and Redo shortcuts while the Layers menu remains open.
import { expect, test } from '@playwright/test';

test('undoes and redoes a layer transfer without closing the menu', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(380, 310);
  await page.mouse.up();
  const layers = page.getByRole('button', { name: 'Layers', exact: true });
  await layers.click();
  await page.getByRole('button', { name: 'Add layer' }).click();
  await page
    .getByRole('button', { name: 'Toggle objects for Layer 1' })
    .click();
  const source = page
    .locator('.layer-group')
    .filter({
      has: page.getByRole('button', { name: 'Toggle objects for Layer 1' }),
    });
  const destination = page
    .locator('.layer-group')
    .filter({
      has: page.getByRole('button', { name: 'Toggle objects for Layer 2' }),
    });
  await source
    .getByRole('button', { name: 'Rectangle 1', exact: true })
    .dragTo(destination.locator('.layer-row'));
  await expect(
    destination.getByRole('button', { name: 'Rectangle 1', exact: true }),
  ).toBeVisible();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(
    source.getByRole('button', { name: 'Rectangle 1', exact: true }),
  ).toBeVisible();
  await expect(layers).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect(
    destination.getByRole('button', { name: 'Rectangle 1', exact: true }),
  ).toBeVisible();
  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('ControlOrMeta+y');
  await expect(
    destination.getByRole('button', { name: 'Rectangle 1', exact: true }),
  ).toBeVisible();
  await expect(layers).toHaveAttribute('aria-expanded', 'true');
});

test('keeps undo in the layer-name text field native', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await page.getByRole('button', { name: 'Add layer' }).click();
  await page.getByRole('button', { name: 'Rename Layer 2' }).click();
  const input = page.getByRole('textbox', { name: 'Layer name' });
  await input.fill('Cut');
  await input.pressSequentially(' lines');
  await input.press('ControlOrMeta+z');
  await expect(input).toBeFocused();
  await expect(page.locator('.layer-group')).toHaveCount(2);
  await expect(input).not.toHaveValue('Cut lines');
});

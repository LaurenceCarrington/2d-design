// Checks the Delete menu's layout, dismissal and tool activation.
import { expect, test } from '@playwright/test';

test('Delete opens the shared popout and activates its Dissect tool', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(400, 310);
  await page.mouse.up();
  const shape = page.locator('.artwork rect');
  const before = await shape.getAttribute('transform');
  const deleteButton = page.getByRole('button', {
    name: 'Delete',
    exact: true,
  });
  const menu = page.getByRole('region', { name: 'Delete menu' });
  await deleteButton.click();
  await expect(deleteButton).toHaveAttribute('aria-expanded', 'true');
  const triggerBox = await deleteButton.boundingBox(),
    menuBox = await menu.boundingBox();
  expect(menuBox!.x - triggerBox!.x - triggerBox!.width).toBeCloseTo(8, 2);
  expect(menuBox!.y).toBeCloseTo(triggerBox!.y, 2);
  const entries = menu.getByRole('button');
  await expect(entries).toHaveText([
    'Dissect Delete',
    'Line Delete',
    'Delete Fill',
  ]);
  await entries.first().click();
  await expect(menu).toBeHidden();
  await expect(shape).toHaveCount(1);
  await expect(shape).toHaveAttribute('transform', before!);
  await expect(deleteButton).toHaveAttribute('aria-pressed', 'true');
  await expect(
    page.getByRole('button', { name: 'Shapes', exact: true }),
  ).toHaveAttribute('aria-pressed', 'false');
  await deleteButton.click();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(deleteButton).toBeFocused();
  await deleteButton.click();
  await page.mouse.click(600, 100);
  await expect(menu).toBeHidden();
  await deleteButton.click();
  await page.getByRole('button', { name: 'Lines', exact: true }).click();
  await expect(menu).toBeHidden();
  await expect(page.getByRole('region', { name: 'Lines menu' })).toBeVisible();
});

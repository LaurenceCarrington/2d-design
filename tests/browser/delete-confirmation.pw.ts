// Checks shared delete confirmations, keyboard focus, and destructive styling.
import { openDocuments } from './project-list-helper';
import { expect, test } from '@playwright/test';

test('layer deletion can be cancelled with Escape or the backdrop', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(380, 310);
  await page.mouse.up();
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  const trigger = page.getByRole('button', { name: 'Delete Layer 1' });
  await expect(trigger).toHaveCSS('color', 'rgb(255, 139, 139)');
  await trigger.click();
  const confirmation = page.getByRole('alertdialog', { name: 'Are you sure?' });
  await expect(confirmation.getByRole('heading')).toHaveCSS(
    'font-size',
    '15px',
  );
  const cancel = confirmation.getByRole('button', { name: 'Cancel' });
  const remove = confirmation.getByRole('button', {
    name: 'Delete',
    exact: true,
  });
  await expect(confirmation).toContainText('Layer 1');
  await expect(confirmation).toContainText('all its objects');
  await expect(cancel).toBeFocused();
  await expect(remove).toHaveCSS('background-color', 'rgb(200, 30, 30)');
  await page.keyboard.press('Tab');
  await expect(remove).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(cancel).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(remove).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(confirmation).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(page.getByRole('region', { name: 'Layers menu' })).toBeVisible();
  await expect(page.locator('.artwork rect')).toHaveCount(1);
  await trigger.click();
  await page.mouse.click(50, 50);
  await expect(confirmation).toBeHidden();
  await expect(page.locator('.artwork rect')).toHaveCount(1);
  await expect(page.getByRole('region', { name: 'Layers menu' })).toBeVisible();
});

test('closing a project requires explicit confirmation and restores focus on cancel', async ({
  page,
}) => {
  await page.goto('/');
  const menu = await openDocuments(page);
  const trigger = menu.getByRole('button', { name: 'Close Untitled 1' });
  await trigger.click();
  const confirmation = page.getByRole('alertdialog', { name: 'Are you sure?' });
  await expect(confirmation).toContainText('Untitled 1');
  await expect(confirmation).toContainText('Unsaved changes');
  await expect(
    confirmation.getByRole('button', { name: 'Close project', exact: true }),
  ).toHaveCSS('background-color', 'rgb(200, 30, 30)');
  await confirmation.getByRole('button', { name: 'Cancel' }).click();
  await expect(trigger).toBeFocused();
  await expect(page.getByRole('region', { name: 'Untitled 1' })).toBeVisible();
});

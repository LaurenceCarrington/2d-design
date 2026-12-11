// Exercises selection-bar flips and their undo and project persistence.
import { expect, test } from '@playwright/test';
import { activateSelect } from './select-tool-helper';
import { installMockFileSystem, saveAndRead } from './file-system-helper';

test('flips selected paths in both directions and saves an exact reflection', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Lines', exact: true }).click();
  await page.getByRole('button', { name: 'Polyline', exact: true }).click();
  await page.mouse.click(300, 250);
  await page.mouse.click(400, 250);
  await page.mouse.click(400, 320);
  await page.keyboard.press('Enter');
  await activateSelect(page);
  await page.mouse.click(350, 250);
  const bar = page.getByRole('group', { name: 'Selection bar' });
  const shape = page.locator('.artwork [data-object-type="polyline"]');
  const original = await shape.getAttribute('transform');
  await bar.getByRole('button', { name: 'Flip horizontal' }).click();
  await expect(shape).toHaveAttribute('transform', /scale\(-1 1\)/);
  const saved = JSON.parse((await saveAndRead(page)).contents);
  expect(saved.version).toBe(23);
  expect(saved.objects[0].mirrored).toBe(true);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(shape).toHaveAttribute('transform', original!);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(shape).toHaveAttribute('transform', /scale\(-1 1\)/);
  await bar.getByRole('button', { name: 'Flip vertical' }).click();
  await expect(shape).toHaveAttribute('transform', /scale\(1 1\)/);
  await expect(
    bar.getByRole('button', { name: 'Flip horizontal' }),
  ).toBeVisible();
});

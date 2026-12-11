// Exercises selecting, moving and copying independent fill objects.
import { expect, test } from '@playwright/test';
import { activateSelect } from './select-tool-helper';
import { installMockFileSystem, saveAndRead } from './file-system-helper';

test('creates an independent fill that can be selected, moved and copied', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await installMockFileSystem(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  for (const [x1, y1, x2, y2] of [
    [200, 150, 500, 450],
    [350, 250, 650, 550],
  ]) {
    await page.mouse.move(x1, y1);
    await page.mouse.down();
    await page.mouse.move(x2, y2);
    await page.mouse.up();
  }
  await page.getByRole('button', { name: 'Fill', exact: true }).click();
  await page.getByRole('button', { name: 'Fill colour', exact: true }).click();
  await page.getByRole('button', { name: 'Close Fill colour' }).click();
  await page.mouse.click(420, 350);
  const regions = page.locator('.artwork [data-object-type="fill-region"]');
  await expect(regions).toHaveCount(1);
  await expect(regions).toHaveCSS('fill', 'rgb(249, 115, 22)');
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await page
    .getByRole('button', { name: 'Toggle objects for Layer 1' })
    .click();
  await expect(
    page.getByRole('button', { name: 'Fill 1', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Close Layers' }).click();
  await activateSelect(page);
  await page.mouse.click(420, 350);
  await page.getByRole('button', { name: 'Properties', exact: true }).click();
  await expect(
    page.getByRole('region', { name: 'Properties menu' }).getByRole('heading'),
  ).toHaveText('Fill 1');
  await page.getByRole('button', { name: 'Close Properties' }).click();
  const initial = await regions.first().getAttribute('transform');
  await page.mouse.move(420, 350);
  await page.mouse.down();
  await page.mouse.move(520, 350);
  await page.mouse.up();
  await expect(regions.first()).not.toHaveAttribute('transform', initial!);
  await page.keyboard.press('ControlOrMeta+c');
  await page.keyboard.press('ControlOrMeta+v');
  await expect(regions).toHaveCount(2);
  await expect(regions.nth(1)).toHaveCSS('fill', 'rgb(249, 115, 22)');
  const saved = JSON.parse((await saveAndRead(page)).contents);
  expect(
    saved.objects.filter(
      (object: { type: string }) => object.type === 'fill-region',
    ),
  ).toHaveLength(2);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(regions).toHaveCount(1);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(regions).toHaveCount(2);
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  const destination = page.getByRole('region', { name: 'Untitled 2' });
  await page.keyboard.press('ControlOrMeta+v');
  await expect(
    destination.locator('.artwork [data-object-type="fill-region"]'),
  ).toHaveCount(1);
  await expect(
    destination.locator('.artwork [data-object-type="fill-region"]'),
  ).toHaveCSS('fill', 'rgb(249, 115, 22)');
});

// Exercises document line styles from the selection bar through save and zoom.
import { expect, test } from '@playwright/test';
import { activateSelect } from './select-tool-helper';
import { installMockFileSystem, saveAndRead } from './file-system-helper';

test('edits and saves visual line weight and pattern independently of zoom', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(250, 250);
  await page.mouse.down();
  await page.mouse.move(380, 330);
  await page.mouse.up();
  await activateSelect(page);
  await page.mouse.click(300, 250);
  const bar = page.getByRole('group', { name: 'Selection bar' });
  const shape = page.locator('.artwork [data-object-type="rectangle"]');
  const weight = bar.getByRole('spinbutton', { name: 'Line weight (mm)' });
  await expect(weight).toHaveValue('');
  await expect(weight).toHaveAttribute('placeholder', 'Auto');
  await weight.fill('0.4');
  await weight.press('Enter');
  await bar.getByRole('button', { name: 'Line style: Solid' }).click();
  await page.getByRole('option', { name: 'Dashed', exact: true }).click();
  await expect(shape).toHaveAttribute('data-stroke-pattern', 'dashed');
  await expect(shape).toHaveCSS('stroke-width', '4px');
  await expect(shape).toHaveCSS('stroke-dasharray', '16px, 8px');
  const geometry = await shape.evaluate((el) =>
    ['x', 'y', 'width', 'height'].map((name) => el.getAttribute(name)),
  );
  await page.mouse.move(600, 400);
  await page.mouse.wheel(0, -120);
  await expect
    .poll(async () =>
      parseFloat(
        await shape.evaluate((el) => getComputedStyle(el).strokeWidth),
      ),
    )
    .toBeGreaterThan(4);
  expect(
    await shape.evaluate((el) =>
      ['x', 'y', 'width', 'height'].map((name) => el.getAttribute(name)),
    ),
  ).toEqual(geometry);
  const project = JSON.parse((await saveAndRead(page)).contents);
  expect(project.version).toBe(24);
  expect(project.objects[0].stroke).toEqual({ width: 0.4, pattern: 'dashed' });
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(shape).toHaveAttribute('data-stroke-pattern', 'solid');
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(shape).toHaveAttribute('data-stroke-pattern', 'dashed');
});

test('shows mixed values and applies one style to multiple selected shapes', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  for (const x of [250, 500]) {
    await page.mouse.move(x, 250);
    await page.mouse.down();
    await page.mouse.move(x + 100, 320);
    await page.mouse.up();
  }
  await activateSelect(page);
  await page.mouse.click(300, 250);
  const bar = page.getByRole('group', { name: 'Selection bar' });
  const weight = bar.getByRole('spinbutton', { name: 'Line weight (mm)' });
  await weight.fill('0.3');
  await weight.press('Enter');
  await bar.getByRole('button', { name: 'Line style: Solid' }).click();
  await page.getByRole('option', { name: 'Dotted', exact: true }).click();
  await page.keyboard.down('Shift');
  await page.mouse.click(550, 250);
  await page.keyboard.up('Shift');
  await expect(weight).toHaveValue('');
  await expect(weight).toHaveAttribute('placeholder', 'Mixed');
  await bar.getByRole('button', { name: 'Line style: Mixed' }).click();
  await page.getByRole('option', { name: 'Dashed', exact: true }).click();
  const project = JSON.parse((await saveAndRead(page)).contents);
  expect(
    project.objects.map(
      (object: { stroke: { width: number; pattern: string } }) => object.stroke,
    ),
  ).toEqual([
    { width: 0.3, pattern: 'dashed' },
    { width: 0.1, pattern: 'dashed' },
  ]);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(
    bar.getByRole('button', { name: 'Line style: Mixed' }),
  ).toBeVisible();
});

// Checks that the Properties heading reflects the current selection.
import { expect, test } from '@playwright/test';
import { activateSelect } from './select-tool-helper';

test('shows the selected object name using the Layers heading style', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  for (const x of [300, 450]) {
    await page.mouse.move(x, 200);
    await page.mouse.down();
    await page.mouse.move(x + 80, 260);
    await page.mouse.up();
  }
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  const layers = page.getByRole('region', { name: 'Layers menu' });
  const layerHeading = layers.getByRole('heading', { name: '2 objects' });
  await expect(layerHeading).toBeVisible();
  const style = await layerHeading.evaluate((element) => {
    const style = getComputedStyle(element);
    return { color: style.color, font: style.font, fontSize: style.fontSize };
  });
  await layers.getByRole('button', { name: 'Close Layers' }).click();
  await activateSelect(page);
  await page.mouse.click(340, 200);
  await page.getByRole('button', { name: 'Properties', exact: true }).click();
  const properties = page.getByRole('region', { name: 'Properties menu' });
  const heading = properties.getByRole('heading');
  await expect(heading).toHaveText('Rectangle 1');
  expect(
    await heading.evaluate((element) => {
      const style = getComputedStyle(element);
      return { color: style.color, font: style.font, fontSize: style.fontSize };
    }),
  ).toEqual(style);
  await page.mouse.click(490, 200);
  await expect(heading).toHaveText('Rectangle 2');
  await page.keyboard.down('Shift');
  await page.mouse.click(340, 200);
  await page.keyboard.up('Shift');
  await expect(heading).toHaveText('2 objects selected');
  await page.mouse.click(700, 100);
  await expect(heading).toHaveText('Properties');
  await expect(properties.getByText('No object selected')).toBeVisible();
});

// Checks that layer and total counts follow document edits and history.
import { expect, test } from '@playwright/test';

test('updates counts for edits, transfers, hidden layers and undo', async ({
  page,
}) => {
  await page.goto('/');
  const layersButton = page.getByRole('button', {
    name: 'Layers',
    exact: true,
  });
  await layersButton.click();
  const menu = page.getByRole('region', { name: 'Layers menu' });
  const total = menu.locator('.layers-total');
  const layer1 = menu.locator('.layer-group').filter({
    has: page.getByRole('button', { name: 'Toggle objects for Layer 1' }),
  });
  await expect(total).toHaveText('0 objects');
  await expect(menu.getByRole('heading', { name: '0 objects' })).toBeVisible();
  await expect(
    menu.getByRole('heading', { name: 'Layers', exact: true }),
  ).toHaveCount(0);
  await expect(layer1.locator('.layer-object-count')).toHaveText('0');
  await expect(
    layer1.getByRole('button', { name: 'Rename Layer 1' }),
  ).toHaveAttribute('aria-description', '0 objects');
  await layersButton.click();
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  for (const x of [300, 450]) {
    await page.mouse.move(x, 250);
    await page.mouse.down();
    await page.mouse.move(x + 80, 310);
    await page.mouse.up();
  }
  await layersButton.click();
  await expect(total).toHaveText('2 objects');
  await expect(menu.getByRole('heading', { name: '2 objects' })).toBeVisible();
  await expect(layer1.locator('.layer-object-count')).toHaveText('2');
  await page.getByRole('button', { name: 'Add layer' }).click();
  const layer2 = menu.locator('.layer-group').filter({
    has: page.getByRole('button', { name: 'Toggle objects for Layer 2' }),
  });
  await expect(layer2.locator('.layer-object-count')).toHaveText('0');
  await layer1
    .getByRole('button', { name: 'Toggle objects for Layer 1' })
    .click();
  await layer1
    .getByRole('button', { name: 'Rectangle 1', exact: true })
    .dragTo(layer2.locator('.layer-row'));
  await expect(layer1.locator('.layer-object-count')).toHaveText('1');
  await expect(layer2.locator('.layer-object-count')).toHaveText('1');
  await expect(total).toHaveText('2 objects');
  await layer1.getByRole('button', { name: 'Hide Layer 1' }).click();
  await expect(layer1.locator('.layer-object-count')).toHaveText('1');
  await expect(total).toHaveText('2 objects');
  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(layer1.locator('.layer-object-count')).toHaveText('2');
  await expect(layer2.locator('.layer-object-count')).toHaveText('0');
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await layer2.getByRole('button', { name: 'Delete Layer 2' }).click();
  await page
    .getByRole('alertdialog', { name: 'Are you sure?' })
    .getByRole('button', { name: 'Delete', exact: true })
    .click();
  await expect(total).toHaveText('1 object');
  await expect(layer1.locator('.layer-object-count')).toHaveText('1');
});

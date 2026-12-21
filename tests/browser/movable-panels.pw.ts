// Exercises persistent, movable Layers and Properties panels.
import { test } from './editor-test';
import { expect, type Locator, type Page } from '@playwright/test';

/** Drags a panel header by the requested screen-pixel offset. */
async function dragHeader(
  page: Page,
  header: Locator,
  dx: number,
  dy: number,
): Promise<void> {
  const bounds = (await header.boundingBox())!;
  await page.mouse.move(bounds.x + 30, bounds.y + bounds.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 30 + dx, bounds.y + bounds.height / 2 + dy, {
    steps: 5,
  });
  await page.mouse.up();
}

test('both panels can move independently and stay open while using the editor', async ({
  page,
}) => {
  await page.goto('/');
  const layersButton = page.getByRole('button', {
    name: 'Layers',
    exact: true,
  });
  const propertiesButton = page.getByRole('button', {
    name: 'Properties',
    exact: true,
  });
  const layers = page.getByRole('region', { name: 'Layers menu' });
  const properties = page.getByRole('region', { name: 'Properties menu' });
  await layersButton.click();
  await expect(
    layers.getByRole('button', { name: 'Close Layers' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pin Layers' })).toHaveCount(0);
  const layerStart = (await layers.boundingBox())!;
  await dragHeader(
    page,
    layers.getByRole('group', { name: 'Move Layers panel' }),
    -240,
    -100,
  );
  const movedLayer = (await layers.boundingBox())!;
  expect(movedLayer.x - layerStart.x).toBeCloseTo(-240, 0);
  expect(movedLayer.y - layerStart.y).toBeCloseTo(-100, 0);
  await propertiesButton.click();
  await expect(
    properties.getByRole('button', { name: 'Close Properties' }),
  ).toBeVisible();
  await expect(layers).toBeVisible();
  const propertyStart = (await properties.boundingBox())!;
  await dragHeader(
    page,
    properties.getByRole('group', { name: 'Move Properties panel' }),
    -80,
    -50,
  );
  const movedProperty = (await properties.boundingBox())!;
  expect(movedProperty.x - propertyStart.x).toBeCloseTo(-80, 0);
  expect(movedProperty.y - propertyStart.y).toBeCloseTo(-50, 0);
  await page.mouse.click(300, 150);
  await expect(layers).toBeVisible();
  await expect(properties).toBeVisible();
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await expect(page.getByRole('region', { name: 'File menu' })).toBeVisible();
  await expect(layers).toBeVisible();
  await expect(properties).toBeVisible();
  await page.keyboard.press('Escape');
  await properties.getByRole('button', { name: 'Close Properties' }).click();
  await expect(properties).toBeHidden();
  await expect(propertiesButton).toBeFocused();
  await layers.getByRole('button', { name: 'Close Layers' }).click();
  await expect(layers).toBeHidden();
  await expect(layersButton).toBeFocused();
  await layersButton.click();
  const reopened = (await layers.boundingBox())!;
  expect(reopened.x).toBeCloseTo(movedLayer.x, 0);
  expect(reopened.y).toBeCloseTo(movedLayer.y, 0);
});

test('supports keyboard movement, viewport resizing and document switching', async ({
  page,
}) => {
  await page.goto('/');
  const trigger = page.getByRole('button', { name: 'Layers', exact: true });
  await trigger.click();
  const panel = page.getByRole('region', { name: 'Layers menu' });
  const handle = panel.getByRole('group', { name: 'Move Layers panel' });
  await handle.focus();
  const before = (await panel.boundingBox())!;
  await handle.press('Shift+ArrowLeft');
  expect((await panel.boundingBox())!.x).toBeCloseTo(before.x - 10, 0);
  await page.setViewportSize({ width: 420, height: 300 });
  await expect
    .poll(async () => {
      const box = (await panel.boundingBox())!;
      return (
        box.x >= 0 &&
        box.y >= 0 &&
        box.x + box.width <= 420 &&
        box.y + box.height <= 300
      );
    })
    .toBe(true);
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Layers menu' })).toBeHidden();
});

test('the panel header stays reachable when a long layer list scrolls', async ({
  page,
}) => {
  await page.setViewportSize({ width: 600, height: 400 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  const panel = page.getByRole('region', { name: 'Layers menu' });
  for (let i = 0; i < 14; i++)
    await panel.getByRole('button', { name: 'Add layer' }).click();
  await panel.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  const header = panel.getByRole('group', { name: 'Move Layers panel' });
  await expect(header).toBeVisible();
  const panelBox = (await panel.boundingBox())!,
    headerBox = (await header.boundingBox())!;
  expect(headerBox.y).toBeGreaterThanOrEqual(panelBox.y - 1);
  expect(headerBox.y + headerBox.height).toBeLessThanOrEqual(
    panelBox.y + panelBox.height,
  );
  await panel.getByRole('button', { name: 'Close Layers' }).click();
  await expect(panel).toBeHidden();
});

test('raises overlapping panels and preserves property editing', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(300, 200);
  await page.mouse.down();
  await page.mouse.move(400, 280);
  await page.mouse.up();
  await page.getByRole('button', { name: 'Select', exact: true }).click();
  await page
    .getByRole('region', { name: 'Select menu' })
    .getByRole('button', { name: 'Select', exact: true })
    .click();
  await page.mouse.click(350, 200);
  const layersButton = page.getByRole('button', {
    name: 'Layers',
    exact: true,
  });
  const propertiesButton = page.getByRole('button', {
    name: 'Properties',
    exact: true,
  });
  await layersButton.click();
  await propertiesButton.click();
  const layers = page.getByRole('region', { name: 'Layers menu' });
  const properties = page.getByRole('region', { name: 'Properties menu' });
  const width = properties.getByLabel('Width', { exact: true });
  await expect(width).toHaveValue('10');
  const first = (await layers.boundingBox())!,
    second = (await properties.boundingBox())!;
  const point = {
    x: Math.max(first.x, second.x) + 20,
    y: Math.max(first.y, second.y) + 20,
  };
  /** Reads which popover occupies the shared screen point. */
  const front = () =>
    page.evaluate(
      ({ x, y }) =>
        document
          .elementFromPoint(x, y)
          ?.closest('.floating-menu')
          ?.getAttribute('aria-label'),
      point,
    );
  expect(await front()).toBe('Properties menu');
  await layersButton.click();
  expect(await front()).toBe('Layers menu');
  await propertiesButton.click();
  expect(await front()).toBe('Properties menu');
  await dragHeader(
    page,
    properties.getByRole('group', { name: 'Move Properties panel' }),
    -300,
    -100,
  );
  await width.fill('15');
  await width.blur();
  await expect(page.locator('.artwork rect')).toHaveAttribute('width', '15');
  await page.mouse.click(500, 100);
  await expect(properties).toBeVisible();
  await expect(layers).toBeVisible();
});

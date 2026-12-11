// Exercises persistent object snapping, competing grid targets and viewport changes.
import { expect, test, type Page } from '@playwright/test';
import { activateSelect } from './select-tool-helper';

/** Converts document coordinates to CSS pixels from the canvas viewBox. */
async function screenPoint(
  page: Page,
  x: number,
  y: number,
): Promise<{ x: number; y: number }> {
  return page.locator('svg.workspace').evaluate(
    (svg, point) => {
      const bounds = svg.getBoundingClientRect();
      const view = (svg as SVGSVGElement).viewBox.baseVal;
      return {
        x: bounds.left + ((point.x - view.x) * bounds.width) / view.width,
        y: bounds.top + ((point.y - view.y) * bounds.height) / view.height,
      };
    },
    { x, y },
  );
}

test('snaps to a nearer object endpoint than the grid and keeps alignment after navigation', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await dialog.getByRole('button', { name: 'Snapping', exact: true }).click();
  await dialog.getByRole('checkbox', { name: 'Snap to grid' }).uncheck();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(303, 253);
  await page.mouse.down();
  await page.mouse.move(403, 353);
  await page.mouse.up();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await dialog.getByRole('button', { name: 'Snapping', exact: true }).click();
  await dialog.getByRole('checkbox', { name: 'Snap to objects' }).check();
  await dialog.getByRole('checkbox', { name: 'Snap to grid' }).check();
  await dialog
    .getByRole('checkbox', { name: 'Nearest', exact: true })
    .uncheck();
  await page.keyboard.press('Escape');
  const canvas = page.locator('svg.workspace');
  const label = canvas.locator('.snap-indicator-label');
  await page.mouse.move(405, 355);
  await expect(label).toHaveText('Endpoint');
  const marker = canvas.locator('.grid-snap-indicator');
  expect(Number(await marker.getAttribute('cx'))).toBeCloseTo(40.3);
  expect(Number(await marker.getAttribute('cy'))).toBeCloseTo(35.3);
  await page.mouse.down();
  await page.mouse.move(480, 430);
  await page.mouse.up();
  const artwork = canvas.locator('.artwork [data-object-type="rectangle"]');
  await expect(artwork).toHaveCount(2);
  expect(Number(await artwork.nth(1).getAttribute('x'))).toBeCloseTo(40.3);
  expect(Number(await artwork.nth(1).getAttribute('y'))).toBeCloseTo(35.3);
  await page.mouse.move(600, 400);
  await page.keyboard.down('Space');
  await page.mouse.down();
  await page.mouse.move(650, 440);
  await page.mouse.up();
  await page.keyboard.up('Space');
  await page.mouse.move(600, 400);
  await page.mouse.wheel(0, -200);
  const target = await screenPoint(page, 40.3, 35.3);
  await page.mouse.move(target.x + 2, target.y + 2);
  await expect(label).toHaveText('Endpoint');
  expect(Number(await marker.getAttribute('cx'))).toBeCloseTo(40.3);
  expect(Number(await marker.getAttribute('cy'))).toBeCloseTo(35.3);
  await page.reload();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await dialog.getByRole('button', { name: 'Snapping', exact: true }).click();
  await expect(
    dialog.getByRole('checkbox', { name: 'Snap to objects' }),
  ).toBeChecked();
  await expect(dialog.getByLabel('Snap radius (px)')).toHaveValue('8');
});

test('moves and resizes against another object without snapping to itself', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await dialog.getByRole('button', { name: 'Snapping', exact: true }).click();
  await dialog.getByRole('checkbox', { name: 'Snap to grid' }).uncheck();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  for (const [x, y, w, h] of [
    [300, 400, 100, 100],
    [200, 200, 50, 50],
  ]) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + w, y + h);
    await page.mouse.up();
  }
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await dialog.getByRole('button', { name: 'Snapping', exact: true }).click();
  await dialog.getByRole('checkbox', { name: 'Snap to objects' }).check();
  await dialog
    .getByRole('checkbox', { name: 'Nearest', exact: true })
    .uncheck();
  await page.keyboard.press('Escape');
  await activateSelect(page);
  const shape = page.locator('.artwork rect').nth(1);
  const marker = page.locator('.grid-snap-indicator');
  await page.mouse.move(225, 200);
  await page.mouse.down();
  await page.mouse.move(323, 398);
  await expect(marker).toHaveAttribute('cx', '30');
  await expect(marker).toHaveAttribute('cy', '40');
  await page.mouse.up();
  await expect(shape).toHaveAttribute('x', '30');
  await expect(shape).toHaveAttribute('y', '40');
  await page.mouse.move(350, 450);
  await page.mouse.down();
  await page.mouse.move(398, 498);
  await expect(marker).toHaveAttribute('cx', '40');
  await expect(marker).toHaveAttribute('cy', '50');
  await page.mouse.up();
  await expect(shape).toHaveAttribute('width', '10');
  await expect(shape).toHaveAttribute('height', '10');
});

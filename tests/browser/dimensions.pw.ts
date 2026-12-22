// Check screen-to-document conversion, gesture handling and temporary measurements.
import { expect, test, type Page } from '@playwright/test';

async function choose(page: Page, name: string) {
  const button = page.getByRole('button', {
    name: 'Dimension Tools',
    exact: true,
  });
  await button.click();
  const menu = page.getByRole('region', { name: 'Dimension Tools menu' });
  await expect(menu.getByRole('button')).toHaveCount(8);
  await menu.getByRole('button', { name, exact: true }).click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect(menu).toBeHidden();
}

test('measures spans, circular dimensions and area without drawing', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Not now', exact: true }).click();
  const result = page.locator('.measurement-overlay text');
  for (const [name, value] of [
    ['Distance', '50 mm'],
    ['Horizontal', '40 mm'],
    ['Vertical', '30 mm'],
    ['Radius', 'R 50 mm'],
    ['Diameter', 'Ø 50 mm'],
    ['Rectangular area', '1200 mm²'],
  ]) {
    await choose(page, name);
    await page.mouse.click(250, 200);
    await page.mouse.move(650, 500);
    await expect(result).toHaveText(value);
    await page.mouse.click(650, 500);
    await page.mouse.move(350, 400);
    await expect(result).toHaveText(value);
    await expect(page.locator('.artwork > *')).toHaveCount(0);
  }
  await expect(
    page.getByRole('button', { name: 'Undo', exact: true }),
  ).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(result).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.locator('.canvas-tool-name')).toHaveText('Select');
});

test('measures angles at the second point, clears on tool change and supports a drag', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Not now', exact: true }).click();
  const result = page.locator('.measurement-overlay text');
  await choose(page, 'Angle');
  await page.mouse.click(400, 200);
  await page.mouse.click(400, 400);
  await page.mouse.click(650, 400);
  await expect(result).toHaveText('90°');
  await page
    .getByRole('button', { name: 'Dimension Tools', exact: true })
    .click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await expect(result).toHaveText('90°');
  await choose(page, 'Distance');
  await expect(result).toBeHidden();
  await page.mouse.move(250, 225);
  await page.mouse.down();
  await page.mouse.move(500, 225, { steps: 5 });
  await page.mouse.up();
  await page.mouse.move(510, 300);
  await expect(result).toHaveText('20 mm');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await expect(result).toBeHidden();
});

test('finds the measurement tools in Search and respects grid snapping', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByRole('combobox', { name: 'Search tools' }).fill('dimensions');
  await expect(page.getByRole('option')).toHaveCount(8);
  await page.getByRole('option', { name: 'Distance', exact: true }).click();
  await page.mouse.click(301, 302);
  await page.mouse.click(343, 331);
  await expect(page.locator('.measurement-overlay text')).toHaveText('5 mm');
});

test('uses snapped object endpoints and leaves the measured shape unchanged', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(300, 200);
  await page.mouse.down();
  await page.mouse.move(600, 400);
  await page.mouse.up();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await dialog.getByRole('button', { name: 'Snapping', exact: true }).click();
  await dialog.getByLabel('Snap to grid').uncheck();
  await dialog.getByLabel('Snap to objects').check();
  await dialog.getByLabel('Nearest', { exact: true }).uncheck();
  await page.keyboard.press('Escape');
  await choose(page, 'Horizontal');
  const shape = page.locator('.artwork rect');
  const original = await shape.evaluate((el) => el.outerHTML);
  await page.mouse.click(303, 203);
  await page.mouse.click(598, 397);
  await expect(page.locator('.measurement-overlay text')).toHaveText('30 mm');
  expect(await shape.evaluate((el) => el.outerHTML)).toBe(original);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(shape).toHaveCount(0);
  await expect(page.locator('.measurement-overlay')).toBeHidden();
});

test('Hover Measure tracks edges, closed areas and circles without a click or edit', async ({
  page,
}) => {
  await page.goto('/');
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  await button('Not now').click();
  await button('Shapes').click();
  await button('Rectangle').click();
  await page.mouse.move(250, 170);
  await page.mouse.down();
  await page.mouse.move(550, 370, { steps: 5 });
  await page.mouse.up();
  await button('Shapes').click();
  await button('Circle').click();
  await page.mouse.move(700, 300);
  await page.mouse.down();
  await page.mouse.move(750, 300, { steps: 5 });
  await page.mouse.up();
  const before = await page.locator('.artwork').innerHTML();
  await choose(page, 'Hover Measure');
  const card = page.locator('.hover-measure-card');
  const overlay = page.locator('.hover-measure-highlight');
  await page.mouse.move(400, 171);
  await expect(card).toContainText('Length30 mm');
  await expect(overlay.locator('polyline')).toHaveAttribute(
    'stroke',
    '#1677ff',
  );
  await page.mouse.move(400, 270);
  await expect(card).toContainText('Width30 mm');
  await expect(card).toContainText('Height20 mm');
  await expect(card).toContainText('Area600 mm²');
  await expect(card).toContainText('Perimeter100 mm');
  await expect(overlay.locator('text')).toHaveText([
    '90°',
    '90°',
    '90°',
    '90°',
  ]);
  expect((await card.boundingBox())!.x).toBeGreaterThan(550);
  await page.mouse.move(700, 300);
  await expect(card).toContainText('Diameter10 mm');
  await expect(card).toContainText('Radius5 mm');
  await expect(card).toContainText('Area78.54 mm²');
  await page.mouse.move(150, 400);
  await expect(card).toBeHidden();
  await expect(overlay.locator('*')).toHaveCount(0);
  await page.mouse.click(400, 270);
  await page.keyboard.press('Escape');
  await expect(card).toBeHidden();
  await expect(page.locator('.canvas-tool-name')).toHaveText('Select');
  expect(await page.locator('.artwork').innerHTML()).toEqual(before);
  await button('Undo').click();
  await expect(page.locator('.artwork ellipse')).toHaveCount(0);
});

test('Hover Measure reads a diagonal line at the pointer through zoom and clears on tool change', async ({
  page,
}) => {
  await page.goto('/');
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  await button('Not now').click();
  await button('Lines').click();
  await button('Line').click();
  await page.mouse.move(250, 200);
  await page.mouse.down();
  await page.mouse.move(650, 500);
  await page.mouse.up();
  await choose(page, 'Hover Measure');
  await page.mouse.move(450, 350);
  const card = page.locator('.hover-measure-card');
  await expect(card).toContainText('Length50 mm');
  await expect(card).toContainText('Horizontal40 mm');
  await expect(card).toContainText('Vertical30 mm');
  await expect(card).toContainText('Angle36.87°');
  await page.mouse.wheel(0, -120);
  await expect(card).toContainText('Length50 mm');
  await choose(page, 'Distance');
  await expect(card).toBeHidden();
});

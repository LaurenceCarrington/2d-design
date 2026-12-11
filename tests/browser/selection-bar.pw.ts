// Checks selection-bar placement and screen-space pointer and keyboard movement.
import { expect, test, type Page } from '@playwright/test';
import { activateSelect } from './select-tool-helper';

/** Creates one rectangle and selects its outline. */
async function selectRectangle(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(400, 310, { steps: 5 });
  await page.mouse.up();
  await activateSelect(page);
  await page.mouse.click(350, 250);
}

test('starts at the top centre, remains in place when moved, and clamps to the viewport', async ({
  page,
}) => {
  await page.goto('/');
  const bar = page.getByRole('group', { name: 'Selection bar' });
  await expect(bar).toHaveCount(0);
  await selectRectangle(page);
  await expect(bar).toBeVisible();
  await expect(bar.locator('.selection-bar-grip svg')).toBeVisible();
  await expect(bar.getByRole('button', { name: 'Close path' })).toBeDisabled();
  // The intrinsic width must include the same space on both ends in every engine.
  const spacing = await bar.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    const grip = element
      .querySelector('.selection-bar-grip')!
      .getBoundingClientRect();
    const action = element
      .querySelector('.selection-bar-action[aria-label="Close path"]')!
      .getBoundingClientRect();
    return {
      left: grip.left - bounds.left,
      right: bounds.right - action.right,
      gap:
        element
          .querySelector('.selection-bar-stroke-width')!
          .getBoundingClientRect().left - grip.right,
      height: bounds.height,
    };
  });
  expect(spacing.left).toBeCloseTo(4);
  expect(spacing.right).toBeCloseTo(4);
  expect(spacing.gap).toBeCloseTo(4);
  expect(spacing.height).toBeCloseTo(32);
  await expect(
    bar.getByRole('button', { name: 'More node options' }),
  ).toHaveCount(0);
  const button = page.getByRole('button', { name: 'Shapes', exact: true });
  for (const property of [
    'boxShadow',
    'borderRadius',
    'borderWidth',
    'backgroundColor',
  ] as const) {
    const expected = await button.evaluate(
      (element, name) => getComputedStyle(element)[name],
      property,
    );
    expect(
      await bar.evaluate(
        (element, name) => getComputedStyle(element)[name],
        property,
      ),
    ).toBe(expected);
  }
  let bounds = (await bar.boundingBox())!;
  expect(bounds.width).toBe(328);
  expect(bounds.height).toBe(32);
  expect(bounds.x + bounds.width / 2).toBeCloseTo(500, 1);
  expect(bounds.y).toBeCloseTo(12, 1);
  const canvas = page.locator('.workspace');
  const beforeZoom = bounds;
  await page.mouse.move(600, 350);
  await page.mouse.wheel(0, -120);
  await expect
    .poll(async () => (await bar.boundingBox())!.x)
    .toBeCloseTo(beforeZoom.x, 1);
  bounds = (await bar.boundingBox())!;
  const rectangle = page.locator('.artwork rect').first();
  const geometry = await rectangle.evaluate((el) =>
    ['x', 'y', 'width', 'height'].map((name) => el.getAttribute(name)),
  );
  await canvas.focus();
  await page.keyboard.down('Space');
  const viewBox = await canvas.getAttribute('viewBox');
  await page.mouse.move(bounds.x + 12, bounds.y + 16);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 92, bounds.y + 76, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up('Space');
  const moved = (await bar.boundingBox())!;
  expect(moved.x).toBeCloseTo(bounds.x + 80, 0);
  expect(moved.y).toBeCloseTo(bounds.y + 60, 0);
  await expect(canvas).toHaveAttribute('viewBox', viewBox!);
  expect(
    await rectangle.evaluate((el) =>
      ['x', 'y', 'width', 'height'].map((name) => el.getAttribute(name)),
    ),
  ).toEqual(geometry);
  await page.mouse.move(700, 400);
  await page.mouse.wheel(0, 120);
  await expect
    .poll(async () => (await bar.boundingBox())!.x)
    .toBeCloseTo(moved.x, 0);
  await page.setViewportSize({ width: 360, height: 300 });
  await expect
    .poll(async () => {
      const box = (await bar.boundingBox())!;
      return box.x + box.width;
    })
    .toBeLessThanOrEqual(360);
  bounds = (await bar.boundingBox())!;
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.y).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(360);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(300);
  await page.setViewportSize({ width: 1000, height: 700 });
  await expect
    .poll(async () => (await bar.boundingBox())!.x)
    .toBeCloseTo(moved.x, 0);
  await expect
    .poll(async () => (await bar.boundingBox())!.y)
    .toBeCloseTo(moved.y, 0);
  await page.reload();
  await selectRectangle(page);
  await expect
    .poll(async () => (await bar.boundingBox())!.x)
    .toBeCloseTo(moved.x, 0);
  await expect
    .poll(async () => (await bar.boundingBox())!.y)
    .toBeCloseTo(moved.y, 0);
});

test('keyboard moves can be cancelled without clearing selection', async ({
  page,
}) => {
  await page.goto('/');
  await selectRectangle(page);
  const bar = page.getByRole('group', { name: 'Selection bar' });
  const start = (await bar.boundingBox())!;
  await bar.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  let moved = (await bar.boundingBox())!;
  expect(moved.x).toBeCloseTo(start.x + 8, 0);
  expect(moved.y).toBeCloseTo(start.y + 8, 0);
  await page.keyboard.press('Escape');
  moved = (await bar.boundingBox())!;
  expect(moved.x).toBeCloseTo(start.x, 0);
  expect(moved.y).toBeCloseTo(start.y, 0);
  await expect(bar).toBeFocused();
  await expect(page.locator('.selection-overlay')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(bar).toHaveCount(0);
  await page.mouse.click(350, 250);
  await expect(bar).toBeVisible();
});

test('stays at the top centre for multiple selections and below open menus', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  for (const x of [300, 500]) {
    await page.mouse.move(x, 250);
    await page.mouse.down();
    await page.mouse.move(x + 100, 310);
    await page.mouse.up();
  }
  await activateSelect(page);
  await page.mouse.click(350, 250);
  await page.keyboard.down('Shift');
  await page.mouse.click(550, 250);
  await page.keyboard.up('Shift');
  await expect(page.locator('.selection-object-outline:visible')).toHaveCount(
    2,
  );
  const bar = page.getByRole('group', { name: 'Selection bar' });
  const bounds = (await bar.boundingBox())!;
  expect(bounds.x + bounds.width / 2).toBeCloseTo(500, 0);
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Shapes menu' })).toBeVisible();
  expect(
    await bar.evaluate((element) => Number(getComputedStyle(element).zIndex)),
  ).toBeLessThan(
    await page
      .getByRole('region', { name: 'Shapes menu' })
      .evaluate((element) => Number(getComputedStyle(element).zIndex)),
  );
});

test('appears only for selected objects in Select or Node Editing', async ({
  page,
}) => {
  await page.goto('/');
  const bar = page.getByRole('group', { name: 'Selection bar' });
  await selectRectangle(page);
  await expect(bar).toBeVisible();
  await page.getByRole('button', { name: 'Select', exact: true }).click();
  await page.getByRole('button', { name: 'Node Editing', exact: true }).click();
  await expect(bar).toHaveCount(0);
  await page.mouse.click(350, 250);
  await expect(bar).toBeVisible();
  await expect(bar.getByRole('button', { name: 'Close path' })).toHaveCount(0);
  await expect(
    bar.getByRole('button', { name: 'Select all nodes' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await expect(bar).toHaveCount(0);
  await page.mouse.move(500, 250);
  await page.mouse.down();
  await page.mouse.move(600, 310);
  await page.mouse.up();
  await expect(bar).toHaveCount(0);
  await activateSelect(page);
  await expect(bar).toHaveCount(0);
  await page.mouse.click(550, 250);
  await expect(bar).toBeVisible();
});

test('creates a rectangular array through the Select bar as one edit', async ({
  page,
}) => {
  await page.goto('/');
  await selectRectangle(page);
  const button = page.getByRole('button', { name: 'Array', exact: true });
  await button.click();
  const dialog = page.getByRole('dialog', { name: 'Array' });
  await dialog.getByLabel('Columns', { exact: true }).fill('1');
  await dialog.getByRole('button', { name: 'Create array' }).click();
  await expect(dialog.getByRole('alert')).toContainText('two cells');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.locator('.artwork rect')).toHaveCount(1);
  await button.click();
  await dialog.getByLabel('Columns', { exact: true }).fill('3');
  await dialog.getByLabel('Rows', { exact: true }).fill('2');
  await dialog.getByRole('button', { name: 'Create array' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.artwork rect')).toHaveCount(6);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.locator('.artwork rect')).toHaveCount(1);
});

test('switches array patterns and applies only the displayed fields', async ({
  page,
}) => {
  await page.goto('/');
  await selectRectangle(page);
  await page.getByRole('button', { name: 'Array', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Array' });
  await dialog.getByRole('button', { name: 'Pattern: Rectangular' }).click();
  await dialog.getByRole('option', { name: 'Staggered rows' }).click();
  await expect(dialog.getByLabel('Rows', { exact: true })).toHaveValue('2');
  await dialog.getByLabel('Rows', { exact: true }).fill('');
  await dialog.getByRole('button', { name: 'Pattern: Staggered rows' }).click();
  await dialog.getByRole('option', { name: 'Circular' }).click();
  await expect(dialog.getByLabel('Rows', { exact: true })).toBeHidden();
  await dialog.getByLabel('Positions', { exact: true }).fill('4');
  await dialog.getByRole('button', { name: 'Create array' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.artwork rect')).toHaveCount(4);
});

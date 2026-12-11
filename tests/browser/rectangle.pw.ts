// Exercises rectangle drawing and selection with real browser pointer and keyboard input.
import { expect, test, type Page } from '@playwright/test';
import { activateSelect } from './select-tool-helper';

/** Opens the existing rectangle tool using its visible menu. */
async function activateRectangle(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Shapes' }).click();
  await page.getByRole('button', { name: 'Rectangle' }).click();
}

/** Returns the geometry of an SVG rectangle without reading its visual bounds. */
async function geometry(page: Page, selector: string): Promise<number[]> {
  return page
    .locator(selector)
    .evaluate((rect) =>
      ['x', 'y', 'width', 'height'].map((key) =>
        Number(rect.getAttribute(key)),
      ),
    );
}

test('Shift updates a captured drawing preview without moving its starting corner', async ({
  page,
}) => {
  await page.goto('/');
  await activateRectangle(page);
  const preview = page.locator('.rectangle-preview').last();
  await page.mouse.move(300.4, 250.6);
  await page.mouse.down();
  await page.mouse.move(360.7, 280.8);
  await expect(preview).toBeVisible();
  const original = await geometry(page, '.rectangle-preview:visible');
  await page.keyboard.down('Alt');
  expect(await geometry(page, '.rectangle-preview:visible')).toEqual(original);
  await page.keyboard.up('Alt');
  expect(await geometry(page, '.rectangle-preview:visible')).toEqual(original);
  await page.keyboard.down('Shift');
  const square = await geometry(page, '.rectangle-preview:visible');
  expect(square[0]).toBe(original[0]);
  expect(square[1]).toBe(original[1]);
  expect(square[2]).toBeCloseTo(square[3], 10);
  await page.keyboard.up('Shift');
  expect(await geometry(page, '.rectangle-preview:visible')).toEqual(original);
  await page.keyboard.down('Shift');
  await page.mouse.up();
  await page.keyboard.up('Shift');
  expect(await geometry(page, '.artwork rect')).toEqual(square);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.artwork rect')).toHaveCount(0);
  await page.getByRole('button', { name: 'Redo' }).click();
  expect(await geometry(page, '.artwork rect')).toEqual(square);
});

test('captured gestures cancel on Escape and outside-canvas releases still commit', async ({
  page,
}) => {
  await page.goto('/');
  await activateRectangle(page);
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(350, 300);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(page.locator('.artwork rect')).toHaveCount(0);
  await activateRectangle(page);
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(1100, 400);
  await page.mouse.up();
  await expect(page.locator('.artwork rect')).toHaveCount(1);
  const rect = await geometry(page, '.artwork rect');
  expect(rect[2]).toBeGreaterThan(60);
});

test('click jitter does not move artwork and selection follows pan and zoom', async ({
  page,
}) => {
  await page.goto('/');
  await activateRectangle(page);
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(450, 350);
  await page.mouse.up();
  const original = await geometry(page, '.artwork rect');
  await activateSelect(page);
  await page.mouse.move(330, 250);
  await page.mouse.down();
  await page.mouse.move(331, 251);
  await page.mouse.up();
  expect(await geometry(page, '.artwork rect')).toEqual(original);
  await expect(page.locator('.selection-overlay')).toBeVisible();
  await page.keyboard.down('Space');
  await page.mouse.move(600, 400);
  await page.mouse.down();
  await page.mouse.move(650, 430);
  await page.mouse.up();
  await page.keyboard.up('Space');
  const viewAfterPan = await page.locator('.workspace').getAttribute('viewBox');
  expect(Number(viewAfterPan?.split(' ')[0])).not.toBe(0);
  await page.mouse.move(550, 400);
  await page.mouse.wheel(0, -150);
  await expect
    .poll(() => page.locator('.workspace').getAttribute('viewBox'))
    .not.toBe(viewAfterPan);
  expect(await geometry(page, '.artwork rect')).toEqual(original);
  const box = await geometry(page, '.selection-overlay .selection-outline');
  box.forEach((value, index) => expect(value).toBeCloseTo(original[index], 8));
  const size = await page
    .locator('.selection-handle')
    .first()
    .evaluate((handle) => {
      const svg = handle.ownerSVGElement!;
      const scale =
        svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
      return Number(handle.getAttribute('width')) * scale;
    });
  // SVG viewBox values are exposed as float32 in Chromium.
  expect(size).toBeCloseTo(8, 5);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.artwork rect')).toHaveCount(0);
});

test('keyboard activation and text entry keep focus and shortcuts separate', async ({
  page,
}) => {
  await page.goto('/');
  const search = page.getByRole('button', { name: 'Search' });
  await search.focus();
  await page.keyboard.press('Enter');
  const input = page.getByRole('combobox', { name: 'Search tools' });
  await expect(input).toBeFocused();
  const original = await page.locator('.workspace').getAttribute('viewBox');
  await input.pressSequentially('two words');
  await expect(input).toHaveValue('two words');
  await expect(page.locator('.workspace')).toHaveAttribute(
    'viewBox',
    original!,
  );
  await page.keyboard.press('Escape');
  await expect(search).toBeFocused();
  await expect(page.locator('#search-input')).toBeDisabled();
});

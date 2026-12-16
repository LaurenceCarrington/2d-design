// Exercises native clipboard shortcuts and document isolation in the browser.
import { expect, test, type Page } from '@playwright/test';
import { activateSelect } from './select-tool-helper';

/** Draws a rectangle in screen coordinates. */
async function rectangle(page: Page, x: number): Promise<void> {
  await page.mouse.move(x, 250);
  await page.mouse.down();
  await page.mouse.move(x + 80, 310);
  await page.mouse.up();
}

test('copies multiple shapes, pastes atomically and supports another document', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await rectangle(page, 250);
  await rectangle(page, 450);
  await activateSelect(page);
  await page.mouse.move(200, 200);
  await page.mouse.down();
  await page.mouse.move(600, 350);
  await page.mouse.up();
  const source = page.locator('#document-panel-1');
  await expect(source.locator('.selection-object-outline')).toHaveCount(2);
  await page.keyboard.press('ControlOrMeta+c');
  await page.keyboard.press('ControlOrMeta+v');
  await expect(source.locator('.artwork rect')).toHaveCount(4);
  await expect(source.locator('.selection-object-outline')).toHaveCount(2);
  const positions = await source
    .locator('.artwork rect')
    .evaluateAll((elements) =>
      elements.map((element) => ({
        x: Number(element.getAttribute('x')),
        y: Number(element.getAttribute('y')),
        id: element.getAttribute('data-object-id'),
      })),
    );
  expect(positions[2].x - positions[0].x).toBe(5);
  expect(positions[2].y - positions[0].y).toBe(5);
  expect(new Set(positions.map((position) => position.id)).size).toBe(4);
  await page.keyboard.press('ControlOrMeta+v');
  await expect(source.locator('.artwork rect')).toHaveCount(6);
  expect(
    Number(await source.locator('.artwork rect').nth(4).getAttribute('x')) -
      positions[0].x,
  ).toBe(10);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(source.locator('.artwork rect')).toHaveCount(4);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(source.locator('.artwork rect')).toHaveCount(2);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect(source.locator('.artwork rect')).toHaveCount(4);
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  const target = page.getByRole('region', { name: 'Untitled 2' });
  await page.keyboard.press('ControlOrMeta+v');
  await expect(target.locator('.artwork rect')).toHaveCount(2);
  await expect(target.locator('.selection-object-outline')).toHaveCount(2);
  await expect(source.locator('.artwork rect')).toHaveCount(4);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(target.locator('.artwork rect')).toHaveCount(0);
});

test('leaves normal copy and paste in text inputs to the browser', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  const input = page.getByPlaceholder('Search tools…');
  await input.fill('hello');
  await input.selectText();
  await page.evaluate(() => {
    window.addEventListener(
      'copy',
      (event) => {
        document.documentElement.dataset.textCopyPrevented = String(
          event.defaultPrevented,
        );
      },
      { once: true },
    );
  });
  await input.press('ControlOrMeta+c');
  await expect(page.locator('html')).toHaveAttribute(
    'data-text-copy-prevented',
    'false',
  );
  // Headless Chrome's native text copy is platform-dependent; seed the OS clipboard for paste.
  await page.evaluate(() => navigator.clipboard.writeText('hello'));
  await input.evaluate((element: HTMLInputElement) =>
    element.setSelectionRange(element.value.length, element.value.length),
  );
  await input.press('ControlOrMeta+v');
  await expect(input).toHaveValue('hellohello');
});

test('copies a mixed selection after a shape has been flipped twice', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await rectangle(page, 450);
  await page.getByRole('button', { name: 'Lines', exact: true }).click();
  await page.getByRole('button', { name: 'Polyline', exact: true }).click();
  await page.mouse.click(250, 250);
  await page.mouse.click(330, 250);
  await page.mouse.click(330, 310);
  await page.keyboard.press('Enter');
  await activateSelect(page);
  await page.mouse.click(290, 250);
  const bar = page.getByRole('group', { name: 'Selection bar' });
  const flip = bar.getByRole('button', { name: 'Flip horizontal' });
  await flip.click();
  const source = page.locator('#document-panel-1');
  const polylines = source.locator('.artwork [data-object-type="polyline"]');
  await expect(polylines).toHaveAttribute('transform', /scale\(-1 1\)/);
  await flip.click();
  await expect(polylines).toHaveAttribute('transform', /scale\(1 1\)/);
  await page.mouse.move(200, 200);
  await page.mouse.down();
  await page.mouse.move(600, 350);
  await page.mouse.up();
  await expect(source.locator('.selection-object-outline')).toHaveCount(2);
  await page.keyboard.press('ControlOrMeta+c');
  await page.keyboard.press('ControlOrMeta+v');
  await expect(polylines).toHaveCount(2);
  await expect(source.locator('.artwork rect')).toHaveCount(2);
  await expect(polylines.nth(1)).toHaveAttribute('transform', /scale\(1 1\)/);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(polylines).toHaveCount(1);
  await expect(source.locator('.artwork rect')).toHaveCount(1);
});

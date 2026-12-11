// Exercises the tool hint and document-specific zoom controls in a browser.
import { expect, test, type Page } from '@playwright/test';
import { activateSelect } from './select-tool-helper';

/** Reads the visible world rectangle from the canvas viewBox. */
async function visibleWorld(page: Page): Promise<number[]> {
  const viewBox = await page
    .locator('.document-editor:not([hidden]) .workspace')
    .getAttribute('viewBox');
  if (!viewBox) throw new Error('Missing canvas viewBox');
  return viewBox.split(/\s+/).map(Number);
}

test('zoom controls track wheel zoom and preserve the canvas centre', async ({
  page,
}) => {
  await page.goto('/');
  const zoom = page.getByRole('group', { name: 'Canvas zoom' });
  const value = zoom.locator('.canvas-zoom-value');
  const out = zoom.getByRole('button', { name: 'Zoom out' });
  const into = zoom.getByRole('button', { name: 'Zoom in' });
  await expect(value).toHaveText('100%');
  await expect(out).toHaveText('−');
  await expect(into).toHaveText('+');
  await expect(zoom.locator('svg')).toHaveCount(0);
  expect((await out.boundingBox())!.width).toBeLessThan(24);
  expect((await into.boundingBox())!.height).toBeLessThan(24);
  const placement = await zoom.boundingBox();
  expect(placement!.x + placement!.width / 2).toBeCloseTo(500, 1);
  expect(placement!.y + placement!.height).toBeCloseTo(688, 1);
  const valuePlacement = await value.boundingBox();
  expect(valuePlacement!.y + valuePlacement!.height).toBeCloseTo(688, 1);
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(380, 310);
  await page.mouse.up();
  const original = await page
    .locator('.artwork rect')
    .evaluate((shape) => shape.outerHTML);
  const before = await visibleWorld(page);
  await into.focus();
  await page.keyboard.press('Enter');
  await expect(value).toHaveText('125%');
  const after = await visibleWorld(page);
  expect(after[0] + after[2] / 2).toBeCloseTo(before[0] + before[2] / 2, 8);
  expect(after[1] + after[3] / 2).toBeCloseTo(before[1] + before[3] / 2, 8);
  await expect(page.locator('.artwork rect')).toHaveCount(1);
  expect(
    await page.locator('.artwork rect').evaluate((shape) => shape.outerHTML),
  ).toBe(original);
  await out.click();
  await expect(value).toHaveText('100%');
  await page.mouse.move(700, 400);
  await page.mouse.wheel(0, -100);
  await expect(value).toHaveText('122%');
  const beforeReset = await visibleWorld(page);
  await value.click();
  await expect(value).toHaveText('122%');
  await value.dblclick();
  await expect(value).toHaveText('100%');
  const afterReset = await visibleWorld(page);
  expect(afterReset[0] + afterReset[2] / 2).toBeCloseTo(
    beforeReset[0] + beforeReset[2] / 2,
    8,
  );
  expect(afterReset[1] + afterReset[3] / 2).toBeCloseTo(
    beforeReset[1] + beforeReset[3] / 2,
    8,
  );
  expect(
    await page.locator('.artwork rect').evaluate((shape) => shape.outerHTML),
  ).toBe(original);
  await into.click();
  await value.focus();
  await page.keyboard.press('Space');
  await expect(value).toHaveText('100%');
  await page.mouse.move(700, 400);
  await page.mouse.wheel(0, 1000);
  await page.mouse.wheel(0, 1000);
  await expect(value).toHaveText('10%');
  await expect(out).toBeDisabled();
  for (let i = 0; i < 3; i++) await page.mouse.wheel(0, -1000);
  await expect(value).toHaveText('2000%');
  await expect(into).toBeDisabled();
});

test('shows the current tool and restores status per document', async ({
  page,
}) => {
  await page.goto('/');
  let status = page.locator(
    '.document-editor:not([hidden]) .canvas-tool-status',
  );
  let zoom = page.getByRole('group', { name: 'Canvas zoom' });
  await expect(status).toHaveText('No tool selected');
  const statusPlacement = await status.boundingBox();
  expect(statusPlacement!.y + statusPlacement!.height).toBeCloseTo(688, 1);
  await activateSelect(page);
  await expect(status).toContainText('Select');
  await expect(status).toContainText('Click an outline');
  await expect(status.locator('svg')).toHaveCount(1);
  const activePlacement = await status.boundingBox();
  expect(activePlacement!.y + activePlacement!.height).toBeCloseTo(688, 1);
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await expect(status).toContainText('Rectangle');
  await expect(status).toContainText('Drag to draw');
  await zoom.getByRole('button', { name: 'Zoom in' }).click();
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  status = page.locator('.document-editor:not([hidden]) .canvas-tool-status');
  zoom = page.getByRole('group', { name: 'Canvas zoom' });
  await expect(status).toHaveText('No tool selected');
  await expect(zoom.locator('.canvas-zoom-value')).toHaveText('100%');
  await page
    .getByRole('button', { name: 'Current document: Untitled 2' })
    .click();
  await page
    .getByRole('region', { name: 'Open documents' })
    .getByRole('button', { name: 'Untitled 1', exact: true })
    .click();
  await expect(status).toContainText('Rectangle');
  await expect(zoom.locator('.canvas-zoom-value')).toHaveText('125%');
});

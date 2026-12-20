// Verifies same-window documents retain independent geometry and history.
import { expect, test, type Page } from '@playwright/test';
import { openDocuments } from './project-list-helper';
import { activateSelect } from './select-tool-helper';

/** Draws one rectangle through the active editor controls. */
async function drawRectangle(page: Page, x: number, y: number): Promise<void> {
  await page.getByRole('button', { name: 'Shapes' }).click();
  await page.getByRole('button', { name: 'Rectangle' }).click();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 80, y + 60);
  await page.mouse.up();
}

test('File New opens an independent document in the same window', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await drawRectangle(page, 300, 250);
  const original = page.getByRole('region', { name: 'Untitled 1' });
  const originalId = await original
    .locator('.artwork rect')
    .getAttribute('data-object-id');
  await page.mouse.move(500, 400);
  await page.mouse.wheel(0, -150);
  await expect
    .poll(() => original.locator('.workspace').getAttribute('viewBox'))
    .not.toBe('0 0 100 70');
  const originalView = await original
    .locator('.workspace')
    .getAttribute('viewBox');
  await page.getByRole('button', { name: 'Layers' }).click();
  await page.getByRole('button', { name: 'Rename Layer 1' }).click();
  await page
    .getByRole('textbox', { name: 'Layer name' })
    .fill('Original layer');
  await page.getByRole('textbox', { name: 'Layer name' }).press('Enter');
  await page.getByRole('button', { name: 'File' }).click();
  await page.getByRole('button', { name: 'New', exact: true }).click();

  expect(context.pages()).toHaveLength(1);
  await expect(
    page.getByRole('region', { name: 'Untitled 2', exact: true }),
  ).toBeVisible();
  const current = page.getByRole('region', { name: 'Untitled 2' });
  await expect(current.locator('.artwork rect')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Redo' })).toBeDisabled();
  await expect(current.locator('.workspace')).toHaveAttribute(
    'viewBox',
    '0 0 100 70',
  );
  await drawRectangle(page, 350, 300);
  await expect(current.locator('.artwork rect')).toHaveCount(1);
  const ids = await page
    .locator('[id]')
    .evaluateAll((elements) => elements.map((element) => element.id));
  expect(new Set(ids).size).toBe(ids.length);
  await activateSelect(page);
  await page.mouse.click(390, 300);
  await page.getByRole('button', { name: 'Properties' }).click();
  await expect(current.getByLabel('Width', { exact: true })).toHaveValue('8');
  await page.keyboard.press('Escape');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(current.locator('.artwork rect')).toHaveCount(0);

  const menu = await openDocuments(page);
  await expect(
    menu.getByRole('button', { name: 'Untitled 2', exact: true }),
  ).toHaveAttribute('aria-current', 'true');
  await menu.getByRole('button', { name: 'Untitled 1', exact: true }).click();
  await expect(original.locator('.artwork rect')).toHaveAttribute(
    'data-object-id',
    originalId!,
  );
  await expect(original.locator('.workspace')).toHaveAttribute(
    'viewBox',
    originalView!,
  );
  await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled();
  await page.getByRole('button', { name: 'Layers' }).click();
  await expect(
    page.getByRole('button', { name: 'Rename Original layer' }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await openDocuments(page);
  await menu.getByRole('button', { name: 'Untitled 2', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('region', { name: 'Untitled 2', exact: true }),
  ).toBeVisible();
  await expect(current.locator('.artwork rect')).toHaveCount(0);
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect(current.locator('.artwork rect')).toHaveCount(1);
});

test('Settings lists the active project and dismisses without switching', async ({
  page,
}) => {
  await page.goto('/');
  const menu = await openDocuments(page);
  await expect(
    menu.getByRole('button', { name: 'Untitled 1', exact: true }),
  ).toHaveAttribute('aria-current', 'true');
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  for (let n = 0; n < 2; n++) {
    await page.getByRole('button', { name: 'File', exact: true }).click();
    await page.getByRole('button', { name: 'New', exact: true }).click();
  }
  await page.setViewportSize({ width: 480, height: 600 });
  await openDocuments(page);
  await expect(menu.locator('.recovery-project-row')).toHaveCount(3);
  await expect(
    menu.getByRole('button', { name: /^Close Untitled/ }),
  ).toHaveCount(3);
  await expect(menu.locator('[aria-current=true]')).toHaveText('Untitled 3');
  await menu.scrollIntoViewIfNeeded();
  const bounds = (await menu.boundingBox())!;
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(480);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('region', { name: 'Untitled 3' })).toBeVisible();
});

test('closing projects releases the editor, preserves its neighbours and leaves one open', async ({
  page,
}) => {
  await page.goto('/');
  await drawRectangle(page, 300, 250);
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await drawRectangle(page, 400, 300);
  const current = page.getByRole('region', { name: 'Untitled 2' });
  const id = await current
    .locator('.artwork rect')
    .getAttribute('data-object-id');
  const menu = await openDocuments(page);
  const confirm = page.getByRole('alertdialog', { name: 'Are you sure?' });
  await menu.getByRole('button', { name: 'Close Untitled 1' }).click();
  await expect(confirm).toContainText('Untitled 1');
  await expect(confirm.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('#document-panel-1 .artwork rect')).toHaveCount(1);
  await expect(menu.locator('.recovery-project-row')).toHaveCount(2);
  await menu.getByRole('button', { name: 'Close Untitled 1' }).click();
  await confirm.getByRole('button', { name: 'Close project' }).click();
  await expect(page.locator('#document-panel-1')).toHaveCount(0);
  await expect(current.locator('.artwork rect')).toHaveAttribute(
    'data-object-id',
    id!,
  );
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  for (const n of [3, 2]) {
    await openDocuments(page);
    await menu.getByRole('button', { name: 'Close Untitled ' + n }).click();
    await confirm.getByRole('button', { name: 'Close project' }).click();
    await expect(page.locator('#document-panel-' + n)).toHaveCount(0);
    if (n === 3)
      await expect(current.locator('.artwork rect')).toHaveAttribute(
        'data-object-id',
        id!,
      );
  }
  await expect(page.getByRole('region', { name: 'Untitled 4' })).toBeVisible();
  await expect(page.locator('.document-editor')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
});

test('long document names truncate within the document row highlight', async ({
  page,
}) => {
  await page.goto('/');
  await openDocuments(page);
  await page.getByRole('button', { name: 'Rename Untitled 1' }).click();
  const name = 'the quick brown fox jumps over the lazy dog '.repeat(3).trim();
  const input = page.getByRole('textbox', { name: 'Document name' });
  await input.fill(name);
  await input.press('Enter');
  const option = page.getByRole('button', { name, exact: true });
  await expect(option).toBeVisible();
  for (const width of [1000, 400]) {
    await page.setViewportSize({ width, height: 700 });
    const metrics = await option.evaluate((element) => {
      const style = getComputedStyle(element);

      return {
        display: style.display,
        overflow: style.overflowX,
        ellipsis: style.textOverflow,
        clipped: element.scrollWidth > element.clientWidth,
        padding: Number.parseFloat(style.paddingRight),
      };
    });
    expect(metrics).toMatchObject({
      display: 'block',
      overflow: 'hidden',
      ellipsis: 'ellipsis',
      clipped: true,
    });
    expect(metrics.padding).toBeGreaterThan(0);
    await expect(
      page.getByRole('button', { name: `Rename ${name}` }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: `Close ${name}` }),
    ).toBeVisible();
  }
});

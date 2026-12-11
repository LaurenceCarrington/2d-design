// Verifies same-window documents retain independent geometry and history.
import { expect, test, type Page } from '@playwright/test';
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
    page.getByRole('button', { name: 'Current document: Untitled 2' }),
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

  await page
    .getByRole('button', { name: 'Current document: Untitled 2' })
    .click();
  const menu = page.getByRole('region', { name: 'Open documents' });
  await expect(
    menu.getByRole('button', { name: 'Untitled 2', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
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
  const switcher = page.getByRole('button', {
    name: 'Current document: Untitled 1',
  });
  await switcher.focus();
  await page.keyboard.press('Enter');
  await expect(switcher).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(switcher).toBeFocused();
  await expect(switcher).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press('Enter');
  await menu.getByRole('button', { name: 'Untitled 2', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('button', { name: 'Current document: Untitled 2' }),
  ).toBeFocused();
  await expect(current.locator('.artwork rect')).toHaveCount(0);
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect(current.locator('.artwork rect')).toHaveCount(1);
});

test('the document dropdown lists open documents and dismisses with other menus', async ({
  page,
}) => {
  await page.goto('/');
  const initial = page.getByRole('button', {
    name: 'Current document: Untitled 1',
  });
  await expect(page.locator('.document-switcher-button')).toHaveCount(1);
  await initial.click();
  const menu = page.getByRole('region', { name: 'Open documents' });
  expect((await initial.boundingBox())?.width).toBe(200);
  expect((await menu.boundingBox())?.width).toBe(200);
  await expect(
    menu.getByRole('button', { name: 'Untitled 1', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(
    menu.locator(
      '.document-row[data-active="true"] .document-selected-indicator',
    ),
  ).toBeVisible();
  await page.getByRole('button', { name: 'File' }).click();
  await expect(initial).toHaveAttribute('aria-expanded', 'false');
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await page.getByRole('button', { name: 'File' }).click();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await page.setViewportSize({ width: 480, height: 600 });
  const current = page.getByRole('button', {
    name: 'Current document: Untitled 3',
  });
  await current.click();
  await expect(menu.locator('.document-option')).toHaveCount(3);
  await expect(menu.locator('.document-delete')).toHaveCount(3);
  await expect(
    menu.getByRole('button', { name: 'Untitled 1', exact: true }).locator('..'),
  ).toHaveAttribute('data-active', 'false');
  await expect(
    menu.getByRole('button', { name: 'Untitled 3', exact: true }).locator('..'),
  ).toHaveAttribute('data-active', 'true');
  const bounds = await menu.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(480);
  expect(bounds!.width).toBe((await current.boundingBox())!.width);
  await page.setViewportSize({ width: 160, height: 600 });
  await expect.poll(async () => (await menu.boundingBox())?.width).toBe(136);
  expect((await current.boundingBox())?.width).toBe(136);
  await page.mouse.click(150, 300);
  await expect(current).toHaveAttribute('aria-expanded', 'false');
});

test('document deletion is confirmed, preserves other documents, and keeps an editor open', async ({
  page,
}) => {
  await page.goto('/');
  await drawRectangle(page, 300, 250);
  const originalId = await page
    .locator('.artwork rect')
    .getAttribute('data-object-id');
  await page.getByRole('button', { name: 'File' }).click();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await drawRectangle(page, 400, 300);
  const currentId = await page
    .getByRole('region', { name: 'Untitled 2' })
    .locator('.artwork rect')
    .getAttribute('data-object-id');

  await page
    .getByRole('button', { name: 'Current document: Untitled 2' })
    .click();
  const menu = page.getByRole('region', { name: 'Open documents' });
  await menu.getByRole('button', { name: 'Delete Untitled 1' }).click();
  const confirm = page.getByRole('alertdialog', { name: 'Are you sure?' });
  await expect(confirm).toContainText('Untitled 1');
  await expect(confirm.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('#document-panel-1 .artwork rect')).toHaveAttribute(
    'data-object-id',
    originalId!,
  );
  await expect(menu.locator('.document-option')).toHaveCount(2);

  await menu.getByRole('button', { name: 'Delete Untitled 1' }).click();
  await confirm.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.locator('#document-panel-1')).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Current document: Untitled 2' }),
  ).toBeFocused();
  await expect(
    page.getByRole('region', { name: 'Untitled 2' }).locator('.artwork rect'),
  ).toHaveAttribute('data-object-id', currentId!);

  await page.getByRole('button', { name: 'File' }).click();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await page
    .getByRole('button', { name: 'Current document: Untitled 3' })
    .click();
  await menu.getByRole('button', { name: 'Delete Untitled 3' }).click();
  await confirm.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Current document: Untitled 2' }),
  ).toBeFocused();
  await expect(
    page.getByRole('region', { name: 'Untitled 2' }).locator('.artwork rect'),
  ).toHaveAttribute('data-object-id', currentId!);

  await page
    .getByRole('button', { name: 'Current document: Untitled 2' })
    .click();
  await menu.getByRole('button', { name: 'Delete Untitled 2' }).click();
  await confirm.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Current document: Untitled 4' }),
  ).toBeFocused();
  await expect(
    page.getByRole('region', { name: 'Untitled 4' }).locator('.artwork rect'),
  ).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
});

test('long document names truncate within the document row highlight', async ({
  page,
}) => {
  await page.goto('/');
  await page
    .getByRole('button', { name: 'Current document: Untitled 1' })
    .click();
  await page.getByRole('button', { name: 'Rename Untitled 1' }).click();
  const name = 'the quick brown fox jumps over the lazy dog';
  const input = page.getByRole('textbox', { name: 'Document name' });
  await input.fill(name);
  await input.press('Enter');
  const option = page.getByRole('button', { name, exact: true });
  await expect(option).toBeVisible();
  for (const width of [1000, 400]) {
    await page.setViewportSize({ width, height: 700 });
    const metrics = await option.evaluate((element) => {
      const style = getComputedStyle(element);
      const highlight = getComputedStyle(element, '::before');
      return {
        display: style.display,
        overflow: style.overflowX,
        ellipsis: style.textOverflow,
        clipped: element.scrollWidth > element.clientWidth,
        padding: Number.parseFloat(style.paddingRight),
        highlightInset: Number.parseFloat(highlight.right),
      };
    });
    expect(metrics).toMatchObject({
      display: 'block',
      overflow: 'hidden',
      ellipsis: 'ellipsis',
      clipped: true,
    });
    expect(metrics.padding).toBeGreaterThan(metrics.highlightInset);
    await expect(
      page.getByRole('button', { name: `Rename ${name}` }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: `Delete ${name}` }),
    ).toBeVisible();
  }
});

// Exercises layer properties, canvas colours, undo and project persistence.
import { expect, test, type Page } from '@playwright/test';
import {
  installMockFileSystem,
  saveAndRead,
  type MockFileState,
} from './file-system-helper';

/** Opens the layer panel and the requested layer's properties dialog. */
async function openLayerProperties(page: Page, layer: string): Promise<void> {
  const menu = page.getByRole('region', { name: 'Layers menu' });
  if (!(await menu.isVisible()))
    await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await menu
    .getByRole('button', { name: `Properties for ${layer}`, exact: true })
    .click();
}

test('layer properties cancel, commit, undo, and survive saving and reopening', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.addInitScript(() => {
    HTMLInputElement.prototype.showPicker = function () {
      this.dataset.pickerOpened = 'true';
    };
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(400, 310);
  await page.mouse.up();
  const shape = page.locator('.artwork rect');
  await openLayerProperties(page, 'Layer 1');
  const dialog = page.getByRole('dialog', { name: 'Layer properties' });
  await expect(
    dialog.getByRole('heading', { name: 'Layer properties' }),
  ).toHaveCSS('font-size', '15px');
  const name = dialog.getByLabel('Layer name');
  const type = dialog.getByRole('button', { name: /^Layer type:/ });
  const caret = dialog.locator('.editor-dropdown svg');
  const typeBox = await type.boundingBox();
  const caretBox = await caret.boundingBox();
  expect(caretBox!.width).toBe(16);
  expect(caretBox!.height).toBe(16);
  expect(caretBox!.y + caretBox!.height / 2).toBeCloseTo(
    typeBox!.y + typeBox!.height / 2,
    2,
  );
  expect(typeBox!.x + typeBox!.width - caretBox!.x - caretBox!.width).toBe(8);
  await expect(caret).toHaveCSS('pointer-events', 'none');
  const color = dialog.locator('input[type="color"]');
  const custom = dialog.getByRole('button', { name: /^Custom colour/ });
  const red = dialog.getByRole('button', { name: 'Red #ef4444' });
  const charcoal = dialog.getByRole('button', { name: 'Charcoal #303030' });
  const swatches = dialog.getByRole('group', { name: 'Colour' });
  const buttons = swatches.getByRole('button');
  await expect(buttons).toHaveCount(9);
  expect(await buttons.first().getAttribute('aria-label')).toMatch(
    /^Custom colour/,
  );
  const dimensions = await buttons.evaluateAll((items) =>
    items.map((item) => {
      const rect = item.getBoundingClientRect();
      return [rect.width, rect.height, getComputedStyle(item).borderRadius];
    }),
  );
  expect(
    dimensions.every((size) => size.join(',') === dimensions[0].join(',')),
  ).toBe(true);
  const positions = await buttons.evaluateAll((items) =>
    items.map((item) => {
      const rect = item.getBoundingClientRect();
      return { x: rect.x, y: rect.y };
    }),
  );
  const secondRow = positions.find((position) => position.y > positions[0].y);
  expect(secondRow).toBeDefined();
  expect(secondRow!.x).toBeCloseTo(positions[0].x, 2);
  await expect(name).toHaveValue('Layer 1');
  await expect(type).toHaveText('Artwork');
  await expect(color).toHaveValue('#303030');
  await expect(charcoal).toHaveAttribute('aria-pressed', 'true');
  await name.fill('Discard me');
  await type.click();
  await dialog.getByRole('option', { name: 'Score' }).click();
  await red.click();
  await expect(red).toHaveAttribute('aria-pressed', 'true');
  await expect(color).toHaveValue('#ef4444');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(
    page.getByRole('button', { name: 'Properties for Layer 1' }),
  ).toBeFocused();
  await openLayerProperties(page, 'Layer 1');
  await expect(name).toHaveValue('Layer 1');
  await expect(type).toHaveText('Artwork');
  await expect(color).toHaveValue('#303030');
  await name.fill('Engraving');
  await type.click();
  await dialog.getByRole('option', { name: 'Engrave' }).click();
  await custom.click();
  await expect(color).toHaveAttribute('data-picker-opened', 'true');
  await color.fill('#3366cc');
  await expect(custom).toHaveAttribute('aria-pressed', 'true');
  await expect(red).toHaveAttribute('aria-pressed', 'false');
  await dialog.getByRole('button', { name: 'Confirm' }).click();
  await expect(
    page.getByRole('button', { name: 'Properties for Engraving' }),
  ).toBeFocused();
  await expect(shape).toHaveCSS('stroke', 'rgb(51, 102, 204)');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(shape).toHaveCSS('stroke', 'rgb(48, 48, 48)');
  await expect(
    page.getByRole('button', { name: 'Properties for Layer 1' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(shape).toHaveCSS('stroke', 'rgb(51, 102, 204)');
  const { filename, contents } = await saveAndRead(page);
  const project = JSON.parse(contents);
  expect(project.version).toBe(9);
  expect(project.layers[0]).toMatchObject({
    name: 'Engraving',
    type: 'engrave',
    color: '#3366cc',
  });
  await page.evaluate(
    ({ filename }) => {
      (
        window as unknown as { __projectTestFiles: MockFileState }
      ).__projectTestFiles.nextOpen = { name: filename };
    },
    { filename },
  );
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  const opened = page.getByRole('region', { name: 'Untitled 1 (2)' });
  await expect(opened.locator('.artwork rect')).toHaveCSS(
    'stroke',
    'rgb(51, 102, 204)',
  );
  await openLayerProperties(page, 'Engraving');
  await expect(
    dialog.getByRole('button', { name: 'Layer type: Engrave' }),
  ).toHaveText('Engrave');
  await expect(dialog.locator('input[type="color"]')).toHaveValue('#3366cc');
  await expect(
    dialog.getByRole('button', { name: /^Custom colour/ }),
  ).toHaveAttribute('aria-pressed', 'true');
  await dialog.getByLabel('Layer name').press('Escape');
  await expect(dialog).toBeHidden();
});

test('colour swatch rows stay aligned in the compact dialog', async ({
  page,
}) => {
  await page.goto('/');
  await openLayerProperties(page, 'Layer 1');
  const dialog = page.getByRole('dialog', { name: 'Layer properties' });
  const swatches = dialog.getByRole('group', { name: 'Colour' });
  for (const width of [1000, 270]) {
    await page.setViewportSize({ width, height: 700 });
    const bounds = await dialog.boundingBox();
    expect(bounds!.width).toBe(Math.min(320, width - 32));
    const rows = await swatches.evaluate((group) => {
      const rect = group.getBoundingClientRect();
      const result = new Map<number, { left: number; right: number }>();
      group.querySelectorAll('button').forEach((button) => {
        const box = button.getBoundingClientRect();
        const row = result.get(box.top) ?? { left: box.left, right: box.right };
        row.left = Math.min(row.left, box.left);
        row.right = Math.max(row.right, box.right);
        result.set(box.top, row);
      });
      return [...result.values()].map((row) => ({
        left: row.left - rect.left,
        right: rect.right - row.right,
      }));
    });
    rows.forEach((row) => {
      expect(row.left).toBeCloseTo(rows[0].left, 1);
      expect(row.left).toBeGreaterThanOrEqual(4);
      expect(row.right).toBeGreaterThanOrEqual(4);
    });
  }
});

test('layer type options open below the field and support keyboard dismissal', async ({
  page,
}) => {
  await page.goto('/');
  await openLayerProperties(page, 'Layer 1');
  const dialog = page.getByRole('dialog', { name: 'Layer properties' });
  const trigger = dialog.getByRole('button', { name: /^Layer type:/ });
  await trigger.click();
  const menu = dialog.getByRole('listbox', { name: 'Layer type options' });
  await expect(menu).toBeVisible();
  const fieldBox = await trigger.boundingBox(),
    menuBox = await menu.boundingBox();
  expect(menuBox!.x).toBeCloseTo(fieldBox!.x, 2);
  expect(menuBox!.width).toBeCloseTo(fieldBox!.width, 2);
  expect(menuBox!.y - (fieldBox!.y + fieldBox!.height)).toBeCloseTo(8, 2);
  await expect(trigger).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await page.setViewportSize({ width: 620, height: 500 });
  await expect
    .poll(async () => {
      const field = await trigger.boundingBox(),
        popup = await menu.boundingBox();
      return (
        Math.abs(popup!.x - field!.x) +
        Math.abs(popup!.width - field!.width) +
        Math.abs(popup!.y - field!.y - field!.height - 8)
      );
    })
    .toBeLessThan(0.1);
  await expect(dialog.getByRole('option', { name: 'Artwork' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(dialog.getByRole('option', { name: 'Cut' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(dialog.getByRole('option', { name: 'Engrave' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(menu).toBeHidden();
  await expect(trigger).toHaveText('Engrave');
  await expect(trigger).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(dialog).toBeVisible();
  await expect(trigger).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Tab');
  await expect(menu).toBeHidden();
  await expect(
    dialog.getByRole('button', { name: /^Custom colour/ }),
  ).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

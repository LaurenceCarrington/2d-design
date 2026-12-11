// Verifies line deletion, hover feedback, navigation and editable project round-trips.
import { expect, test, type Page } from '@playwright/test';
import { activateSelect } from './select-tool-helper';
import {
  installMockFileSystem,
  saveAndRead,
  type MockFileState,
} from './file-system-helper';

/** Draws a rectangle between two CSS-pixel positions. */
async function drawRectangle(page: Page, x: number, y: number): Promise<void> {
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 100, y + 60);
  await page.mouse.up();
}
/** Activates the implemented Delete tool through its menu. */
async function activateLineDelete(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Line Delete', exact: true }).click();
}

test('highlights and removes one edge, supports undo and keeps the saved paths editable', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  await drawRectangle(page, 300, 250);
  const originalId = await page
    .locator('.artwork rect')
    .getAttribute('data-object-id');
  await activateLineDelete(page);
  await expect(
    page.getByRole('button', { name: 'Delete', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(
    page.getByRole('button', { name: 'Shapes', exact: true }),
  ).toHaveAttribute('aria-pressed', 'false');
  await page.mouse.move(350, 250);
  const highlight = page.locator('.line-delete-preview line');
  await expect(highlight).toHaveCount(1);
  await expect(highlight).toHaveCSS('stroke', 'rgb(200, 30, 30)');
  await expect(highlight).toHaveAttribute('x1', '30');
  await expect(highlight).toHaveAttribute('y1', '25');
  await expect(highlight).toHaveAttribute('x2', '40');
  await page.mouse.down();
  await page.mouse.move(360, 250);
  await page.mouse.up();
  await expect(page.locator('.artwork rect')).toHaveCount(1);
  await page.mouse.click(350, 250);
  const path = page.locator('.artwork path');
  await expect(page.locator('.artwork rect')).toHaveCount(0);
  await expect(path).toHaveCount(1);
  await expect(path).toHaveAttribute('data-object-id', originalId!);
  await expect(path).toHaveAttribute('d', 'M 40 25 L 40 31 L 30 31 L 30 25');
  await page.mouse.move(350, 310);
  await expect(highlight).toHaveCount(1);
  await page.mouse.click(350, 310);
  await expect(page.locator('.artwork path')).toHaveCount(2);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(path).toHaveCount(1);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.locator('.artwork rect')).toHaveCount(1);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(path).toHaveCount(1);
  const { filename, contents } = await saveAndRead(page);
  const project = JSON.parse(contents);
  expect(project.objects[0]).toMatchObject({
    id: originalId,
    type: 'polyline',
    vertices: [
      { x: 40, y: 25 },
      { x: 40, y: 31 },
      { x: 30, y: 31 },
      { x: 30, y: 25 },
    ],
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
  await expect(opened.locator('.artwork path')).toHaveCount(1);
  await activateLineDelete(page);
  await page.mouse.click(350, 310);
  await expect(opened.locator('.artwork path')).toHaveCount(2);
  const remaining = opened.locator('.artwork path').first();
  const beforeMove = await remaining.getAttribute('transform');
  await activateSelect(page);
  await page.mouse.move(400, 280);
  await page.mouse.down();
  await page.mouse.move(420, 280);
  await page.mouse.up();
  await expect(remaining).not.toHaveAttribute('transform', beforeMove!);
});

test('search activates Line Delete, honours navigation and locked layers', async ({
  page,
}) => {
  await page.goto('/');
  await drawRectangle(page, 300, 250);
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page
    .getByRole('combobox', { name: 'Search tools' })
    .fill('line delete');
  await page.getByRole('option', { name: 'Line Delete' }).click();
  await expect(
    page.getByRole('button', { name: 'Delete', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.move(350, 250);
  await expect(page.locator('.line-delete-preview line')).toHaveCount(1);
  await page.mouse.wheel(0, -50);
  await expect(page.locator('.line-delete-preview line')).toHaveCount(1);
  await page.keyboard.down('Space');
  await page.mouse.down();
  await page.mouse.move(390, 280);
  await page.mouse.up();
  await page.keyboard.up('Space');
  await expect(page.locator('.artwork rect')).toHaveCount(1);
  await page.mouse.move(390, 280);
  await page.mouse.wheel(0, -200);
  const point = await page
    .locator('.artwork rect')
    .evaluate((element: SVGRectElement) => {
      const matrix = element.getScreenCTM()!;
      const point = new DOMPoint(
        element.x.baseVal.value + element.width.baseVal.value / 2,
        element.y.baseVal.value,
      ).matrixTransform(matrix);
      return { x: point.x, y: point.y };
    });
  await page.mouse.move(point.x, point.y);
  await expect(page.locator('.line-delete-preview line')).toHaveCount(1);
  await expect(page.locator('.line-delete-preview line')).toHaveCSS(
    'vector-effect',
    'non-scaling-stroke',
  );
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await page.getByRole('button', { name: 'Lock Layer 1' }).click();
  await page.mouse.move(point.x, point.y);
  await expect(page.locator('.line-delete-preview line')).toHaveCount(0);
  await page.mouse.click(point.x, point.y);
  await expect(page.locator('.artwork rect')).toHaveCount(1);
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await page.getByRole('button', { name: 'Unlock Layer 1' }).click();
  await page.mouse.move(point.x, point.y);
  await expect(page.locator('.line-delete-preview line')).toHaveCount(1);
  await page.mouse.click(point.x, point.y);
  await expect(page.locator('.artwork path')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(
    page.getByRole('button', { name: 'Select', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
});

test('deletes the topmost edge when rectangles overlap', async ({ page }) => {
  await page.goto('/');
  await drawRectangle(page, 300, 250);
  await drawRectangle(page, 300, 250);
  const rectangles = page.locator('.artwork rect');
  const lower = await rectangles.first().getAttribute('data-object-id');
  const upper = await rectangles.last().getAttribute('data-object-id');
  await activateLineDelete(page);
  await page.mouse.click(350, 250);
  await expect(rectangles).toHaveCount(1);
  await expect(rectangles).toHaveAttribute('data-object-id', lower!);
  await expect(page.locator('.artwork path')).toHaveAttribute(
    'data-object-id',
    upper!,
  );
});

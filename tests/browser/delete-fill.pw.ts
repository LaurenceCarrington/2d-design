// Exercises deleting fills without deleting or altering their outlines.
import { expect, test, type Page } from '@playwright/test';
import {
  installMockFileSystem,
  saveAndRead,
  type MockFileState,
} from './file-system-helper';

/** Activates Delete Fill from the toolbar menu. */
async function activateDeleteFill(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page
    .getByRole('region', { name: 'Delete menu' })
    .getByRole('button', { name: 'Delete Fill', exact: true })
    .click();
}

test('removes a fill by clicking the shape and supports undo, redo and search', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(400, 200);
  await page.mouse.down();
  await page.mouse.move(600, 400);
  await page.mouse.up();
  const shape = page.locator('.artwork rect');
  const geometry = await shape.evaluate((element) =>
    ['x', 'y', 'width', 'height', 'transform'].map((key) =>
      element.getAttribute(key),
    ),
  );
  await page.getByRole('button', { name: 'Fill', exact: true }).click();
  await page.getByRole('button', { name: 'Fill colour', exact: true }).click();
  await page.getByRole('button', { name: 'Close Fill colour' }).click();
  await page.mouse.click(500, 300);
  const fill = page.locator('.artwork [data-object-type="fill-region"]');
  await expect(fill).toHaveCount(1);
  await activateDeleteFill(page);
  await expect(
    page.getByRole('button', { name: 'Delete', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.workspace')).toHaveClass(/is-delete-fill/);
  await page.mouse.move(500, 300);
  await expect(
    page.locator('.fill-colour-preview.is-delete-fill path'),
  ).toBeVisible();
  await expect(page.locator('.grid-snap-indicator')).toBeHidden();
  await page.mouse.click(500, 300);
  await expect(fill).toHaveCount(0);
  await expect(page.locator('.fill-colour-preview path')).toHaveCount(0);
  expect(
    await shape.evaluate((element) =>
      ['x', 'y', 'width', 'height', 'transform'].map((key) =>
        element.getAttribute(key),
      ),
    ),
  ).toEqual(geometry);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(fill).toHaveCount(1);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(fill).toHaveCount(0);
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page
    .getByRole('combobox', { name: 'Search tools' })
    .fill('delete fill');
  await page.getByRole('option', { name: 'Delete Fill', exact: true }).click();
  await expect(page.locator('.workspace')).toHaveClass(/is-delete-fill/);
  await page.mouse.click(500, 300);
  await expect(shape).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(
    page.getByRole('button', { name: 'Select', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
});

test('removes a text glyph fill and saves the unfilled outline', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  const project = {
    format: '2d-design',
    version: 12,
    name: 'Text fill',
    unit: 'mm',
    activeLayerId: 'layer-1',
    layers: [{ id: 'layer-1', name: 'Layer 1', type: 'artwork' }],
    objects: [
      {
        id: 'glyph',
        layerId: 'layer-1',
        name: 'Text 1',
        type: 'text',
        text: 'O',
        fontSize: 10,
        x: 40,
        y: 20,
        width: 20,
        height: 20,
        rotation: 0,
        basis: { x: 40, y: 20, width: 20, height: 20 },
        contours: [
          [
            { x: 40, y: 20 },
            { x: 60, y: 20 },
            { x: 60, y: 40 },
            { x: 40, y: 40 },
          ],
          [
            { x: 45, y: 25 },
            { x: 55, y: 25 },
            { x: 55, y: 35 },
            { x: 45, y: 35 },
          ],
        ],
      },
    ],
  };
  await page.evaluate((contents) => {
    (
      window as unknown as { __projectTestFiles: MockFileState }
    ).__projectTestFiles.nextOpen = { name: 'text.json', contents };
  }, JSON.stringify(project));
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  const glyph = page.locator('.artwork [data-object-id="glyph"]:visible');
  await expect(glyph).toHaveCSS('fill', 'rgb(48, 48, 48)');
  await activateDeleteFill(page);
  await page.mouse.move(420, 220);
  await expect(
    page.locator('.fill-colour-preview.is-delete-fill path'),
  ).toBeVisible();
  await page.mouse.click(420, 220);
  await expect(glyph).toHaveAttribute('data-unfilled-text', '');
  await expect(glyph).toHaveCSS('fill', 'none');
  await expect(glyph).toHaveCSS('stroke', 'rgb(48, 48, 48)');
  const { contents } = await saveAndRead(page);
  const saved = JSON.parse(contents);
  expect(saved.version).toBe(16);
  expect(saved.objects[0].fill).toBeNull();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(glyph).toHaveCSS('fill', 'rgb(48, 48, 48)');
});

test('targets the topmost editable fill while ignoring empty and locked shapes', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  const fill = { color: '#3366cc', opacity: 1 };
  const project = {
    format: '2d-design',
    version: 15,
    name: 'Overlapping fills',
    unit: 'mm',
    activeLayerId: 'editable',
    layers: [
      { id: 'locked', name: 'Locked', type: 'artwork', locked: true },
      { id: 'editable', name: 'Editable', type: 'artwork' },
    ],
    objects: [
      {
        id: 'back',
        layerId: 'editable',
        name: 'Back',
        type: 'rectangle',
        x: 30,
        y: 20,
        width: 20,
        height: 20,
        rotation: 0,
        fill,
      },
      {
        id: 'front',
        layerId: 'editable',
        name: 'Front',
        type: 'rectangle',
        x: 35,
        y: 25,
        width: 20,
        height: 20,
        rotation: 0,
        fill,
      },
      {
        id: 'empty',
        layerId: 'editable',
        name: 'Empty',
        type: 'rectangle',
        x: 35,
        y: 25,
        width: 20,
        height: 20,
        rotation: 0,
      },
      {
        id: 'protected',
        layerId: 'locked',
        name: 'Protected',
        type: 'rectangle',
        x: 65,
        y: 20,
        width: 20,
        height: 20,
        rotation: 0,
        fill,
      },
    ],
  };
  await page.evaluate((contents) => {
    (
      window as unknown as { __projectTestFiles: MockFileState }
    ).__projectTestFiles.nextOpen = { name: 'overlap.json', contents };
  }, JSON.stringify(project));
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  const region = page.getByRole('region', { name: 'Overlapping fills' });
  await expect(region).toBeVisible();
  const fills = region.locator('.artwork [data-object-type="fill-region"]');
  await expect(fills).toHaveCount(3);
  const ids = await fills.evaluateAll((elements) =>
    Object.fromEntries(
      elements.map((element) => [
        String((element as SVGGraphicsElement).getBBox().x),
        element.getAttribute('data-object-id'),
      ]),
    ),
  );
  await activateDeleteFill(page);
  await page.mouse.move(400, 300);
  await expect(region.locator('.fill-colour-preview')).toHaveAttribute(
    'data-object-id',
    ids['35']!,
  );
  await page.mouse.click(400, 300);
  await expect(
    region.locator(`.artwork [data-object-id="${ids['35']}"]`),
  ).toHaveCount(0);
  await expect(
    region.locator(`.artwork [data-object-id="${ids['30']}"]`),
  ).toHaveCount(1);
  await page.mouse.move(750, 300);
  await expect(region.locator('.fill-colour-preview > *')).toHaveCount(0);
  await page.mouse.click(750, 300);
  await expect(
    region.locator(`.artwork [data-object-id="${ids['65']}"]`),
  ).toHaveCount(1);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(
    region.locator(`.artwork [data-object-id="${ids['35']}"]`),
  ).toHaveCount(1);
});

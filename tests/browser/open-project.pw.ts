// Exercises real JSON save/open round trips and invalid-file handling.
import { expect, test, type Page } from '@playwright/test';
import { activateSelect } from './select-tool-helper';
import { rectangleHandles } from '../../src/geometry/rectangle-transform';
import { installMockFileSystem, saveAndRead } from './file-system-helper';

/** Selects JSON through the same file chooser used by File → Open. */
async function chooseProject(page: Page, contents: string): Promise<void> {
  await page.getByRole('button', { name: 'File' }).click();
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Open', exact: true }).click(),
  ]);
  await chooser.setFiles({
    name: 'project.json',
    mimeType: 'application/json',
    buffer: Buffer.from(contents),
  });
}

test('opens a saved project as a separate editable document with independent history', async ({
  page,
}) => {
  await installMockFileSystem(page, false);
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes' }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(380, 310);
  await page.mouse.up();
  const original = page.getByRole('region', { name: 'Untitled 1' });
  const id = await original
    .locator('.artwork rect')
    .getAttribute('data-object-id');
  await activateSelect(page);
  await page.mouse.click(340, 250);
  await page.getByRole('button', { name: 'Properties' }).click();
  await page.getByLabel('X', { exact: true }).fill('12.3456789012345');
  await page.getByLabel('X', { exact: true }).blur();
  await page.getByLabel('Rotation', { exact: true }).fill('37.125');
  await page.getByLabel('Rotation', { exact: true }).blur();
  await page.getByRole('button', { name: 'Layers' }).click();
  await page.getByRole('button', { name: 'Rename Layer 1' }).click();
  await page.getByRole('textbox', { name: 'Layer name' }).fill('Cut lines');
  await page.getByRole('textbox', { name: 'Layer name' }).press('Enter');
  const { contents } = await saveAndRead(page);
  await chooseProject(page, contents);
  const opened = page.getByRole('region', { name: 'Untitled 1 (2)' });
  await expect(opened).toBeVisible();
  await expect(opened.locator('.artwork rect')).toHaveAttribute(
    'data-object-id',
    id!,
  );
  await expect(opened.locator('.artwork rect')).toHaveAttribute(
    'x',
    '12.3456789012345',
  );
  await expect(opened.locator('.artwork rect')).toHaveAttribute(
    'transform',
    /rotate\(37\.125\)/,
  );
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
  await page.getByRole('button', { name: 'Layers' }).click();
  await expect(
    page.getByRole('button', { name: 'Rename Cut lines' }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Toggle objects for Cut lines' })
    .click();
  await expect(
    page.getByRole('button', { name: 'Rectangle 1', exact: true }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Shapes' }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(500, 350);
  await page.mouse.down();
  await page.mouse.move(560, 400);
  await page.mouse.up();
  await expect(opened.locator('.artwork rect')).toHaveCount(2);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(opened.locator('.artwork rect')).toHaveCount(1);
  await page
    .getByRole('button', { name: 'Current document: Untitled 1 (2)' })
    .click();
  await page
    .getByRole('region', { name: 'Open documents' })
    .getByRole('button', { name: 'Untitled 1', exact: true })
    .click();
  await expect(original.locator('.artwork rect')).toHaveCount(1);
  await expect(original.locator('.artwork rect')).toHaveAttribute(
    'data-object-id',
    id!,
  );
  await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled();
});

test('rejects invalid or unsupported files without altering the open document', async ({
  page,
}) => {
  await installMockFileSystem(page, false);
  await page.goto('/');
  for (const contents of [
    '{',
    '{"format":"2d-design","version":2}',
    '{"format":"2d-design","version":1,"name":"Bad","unit":"mm","activeLayerId":"layer-1","layers":[{"id":"layer-1","name":"Layer 1"}],"objects":[{"id":"one","type":"rectangle","layerId":"layer-1","name":"Broken","x":1,"y":2,"width":0,"height":3,"rotation":0}]}',
  ]) {
    let message = '';
    page.once('dialog', async (dialog) => {
      message = dialog.message();
      await dialog.accept();
    });
    await chooseProject(page, contents);
    await expect.poll(() => message).not.toBe('');
    await expect(
      page.getByRole('button', { name: 'Current document: Untitled 1' }),
    ).toBeVisible();
    await expect(
      page.getByRole('region', { name: 'Untitled 1' }).locator('.artwork rect'),
    ).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
  }
  await page
    .getByRole('button', { name: 'Current document: Untitled 1' })
    .click();
  await expect(
    page
      .getByRole('region', { name: 'Open documents' })
      .locator('.document-option'),
  ).toHaveCount(1);
});

test('opening and resaving preserves layer names and affine rectangle data', async ({
  page,
}) => {
  await installMockFileSystem(page, false);
  await page.goto('/');
  const project = {
    format: '2d-design',
    version: 1,
    name: 'Imported part',
    unit: 'mm',
    activeLayerId: 'layer-1',
    layers: [{ id: 'layer-1', name: '  Cut lines  ' }],
    objects: [
      {
        id: 'stable-id',
        type: 'rectangle',
        layerId: 'layer-1',
        name: 'Rectangle 8',
        x: 0.12345678901234566,
        y: -4.000000000000001,
        width: 25.98765432109876,
        height: 8.25,
        rotation: 37.125,
        shear: -0.175,
      },
    ],
  };
  await chooseProject(page, JSON.stringify(project));
  await expect(
    page.getByRole('button', { name: 'Current document: Imported part' }),
  ).toBeVisible();
  const { contents } = await saveAndRead(page);
  expect(JSON.parse(contents)).toEqual(project);
});

test('a reopened rectangle can be selected, transformed, and edited immediately', async ({
  page,
}) => {
  await installMockFileSystem(page, false);
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes' }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(380, 310);
  await page.mouse.up();
  const { contents } = await saveAndRead(page);
  await chooseProject(page, contents);
  const opened = page.getByRole('region', { name: 'Untitled 1 (2)' });
  await expect(opened).toBeVisible();
  await expect(page.getByRole('button', { name: 'Select' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const rectangle = opened.locator('.artwork rect');
  await page.mouse.click(320, 250);
  await expect(opened.locator('.selection-overlay')).toBeVisible();
  await page.mouse.move(320, 250);
  await page.mouse.down();
  await page.mouse.move(340, 265);
  await page.mouse.up();
  await expect(rectangle).toHaveAttribute('x', '32');
  await expect(rectangle).toHaveAttribute('y', '26.5');
  await page.mouse.move(400, 325);
  await page.mouse.down();
  await page.mouse.move(420, 335);
  await page.mouse.up();
  await expect(rectangle).toHaveAttribute('width', '10');
  await expect(rectangle).toHaveAttribute('height', '7');
  await page.mouse.move(370, 237);
  await page.mouse.down();
  await page.mouse.move(433, 300);
  await page.mouse.up();
  await expect(rectangle).toHaveAttribute('transform', /rotate\(90\)/);
  await page.getByRole('button', { name: 'Properties' }).click();
  const x = opened.getByLabel('X', { exact: true });
  await x.fill('33.125');
  await x.blur();
  await expect(opened.locator('.selection-outline')).toHaveAttribute(
    'x',
    '33.125',
  );
  await expect(rectangle).toHaveAttribute('x', '31.625');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(rectangle).toHaveAttribute('x', '32');
  await expect(page.locator('#document-panel-1 .artwork rect')).toHaveAttribute(
    'x',
    '30',
  );
});

test('a reopened rotated and sheared rectangle remains selectable and movable', async ({
  page,
}) => {
  await installMockFileSystem(page, false);
  await page.goto('/');
  const shape = {
    id: 'affine-rectangle',
    type: 'rectangle',
    layerId: 'layer-1',
    name: 'Rectangle 1',
    x: 30,
    y: 25,
    width: 8,
    height: 6,
    rotation: 30,
    shear: 0.3,
  };
  await chooseProject(
    page,
    JSON.stringify({
      format: '2d-design',
      version: 1,
      name: 'Affine part',
      unit: 'mm',
      activeLayerId: 'layer-1',
      layers: [{ id: 'layer-1', name: 'Layer 1' }],
      objects: [shape],
    }),
  );
  const opened = page.getByRole('region', { name: 'Affine part' });
  await expect(opened).toBeVisible();
  const corners = rectangleHandles(shape, 1);
  const start = {
    x: (corners[0].x * 0.75 + corners[2].x * 0.25) * 10,
    y: (corners[0].y * 0.75 + corners[2].y * 0.25) * 10,
  };
  await page.mouse.click(start.x, start.y);
  await expect(opened.locator('.selection-overlay')).toBeVisible();
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 15, start.y + 10);
  await page.mouse.up();
  const rect = opened.locator('.artwork rect');
  expect(Number(await rect.getAttribute('x'))).toBeCloseTo(31.5, 4);
  expect(Number(await rect.getAttribute('y'))).toBeCloseTo(26, 4);
  await expect(rect).toHaveAttribute(
    'transform',
    /rotate\(30\) matrix\(1 0 0\.3 1 0 0\)/,
  );
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(rect).toHaveAttribute('x', '30');
  await expect(rect).toHaveAttribute('y', '25');
});

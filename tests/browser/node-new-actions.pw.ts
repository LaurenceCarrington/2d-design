// Exercises the requested node menu actions and their exact, undoable edits.
import {
  installMockFileSystem,
  saveAndRead,
  type MockFileState,
} from './file-system-helper';
import { expect, test, type Page } from '@playwright/test';

/** Draws a rectangle and selects its first node. */
async function selectCorner(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(400, 350);
  await page.mouse.up();
  await page.getByRole('button', { name: 'Select', exact: true }).click();
  await page.getByRole('button', { name: 'Node Editing', exact: true }).click();
  await page.mouse.click(350, 250);
  await page.mouse.click(300, 250);
}

/** Finds the contextual bar for the current node selection. */
function nodeBar(page: Page) {
  return page.getByRole('group', { name: 'Selection bar' });
}

test('chamfers a node using an entered millimetre distance and can undo', async ({
  page,
}) => {
  await selectCorner(page);
  const menu = nodeBar(page);
  for (const name of [
    'Chamfer',
    'Make nodes corner',
    'Make nodes smooth',
    'Split path',
    'Delete node',
  ])
    await expect(menu.getByRole('button', { name }).locator('svg')).toHaveCount(
      1,
    );
  await menu.getByRole('button', { name: 'Chamfer' }).click();
  const dialog = page.getByRole('dialog', { name: 'Chamfer' });
  await dialog.getByLabel('Distance (mm)').fill('20');
  await dialog.getByRole('button', { name: 'Apply' }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(page.locator('.artwork rect')).toHaveCount(1);
  await dialog.getByLabel('Distance (mm)').fill('2');
  await dialog.getByRole('button', { name: 'Apply' }).click();
  await expect(dialog).toBeHidden();
  const nodes = page.locator('.node-edit-handle');
  await expect(nodes).toHaveCount(5);
  const first = (await nodes.nth(0).boundingBox())!;
  const second = (await nodes.nth(1).boundingBox())!;
  expect(first.x + first.width / 2).toBeCloseTo(300, 0);
  expect(first.y + first.height / 2).toBeCloseTo(270, 0);
  expect(second.x + second.width / 2).toBeCloseTo(320, 0);
  expect(second.y + second.height / 2).toBeCloseTo(250, 0);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(nodes).toHaveCount(4);
});

test('splits an outline at the selected node and supports undo', async ({
  page,
}) => {
  await selectCorner(page);
  const menu = nodeBar(page);
  await menu.getByRole('button', { name: 'Split path' }).click();
  const object = page.locator('.artwork [data-object-type="path"]');
  await expect(object).toHaveCount(1);
  expect(await object.getAttribute('d')).not.toMatch(/ Z$/);
  await expect(page.locator('.node-edit-handle')).toHaveCount(5);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.locator('.artwork rect')).toHaveCount(1);
});

test('confirms node deletion and supports cancellation and undo', async ({
  page,
}) => {
  await selectCorner(page);
  let menu = nodeBar(page);
  await menu.getByRole('button', { name: 'Delete node' }).click();
  let confirmation = page.getByRole('alertdialog', { name: 'Are you sure?' });
  await confirmation.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('.node-edit-handle')).toHaveCount(4);
  menu = nodeBar(page);
  await menu.getByRole('button', { name: 'Delete node' }).click();
  confirmation = page.getByRole('alertdialog', { name: 'Are you sure?' });
  await confirmation.getByRole('button', { name: 'Delete' }).click();
  await expect(page.locator('.node-edit-handle')).toHaveCount(3);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.locator('.node-edit-handle')).toHaveCount(4);
});

test('splits an open polyline into two objects in a single undoable edit', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Lines', exact: true }).click();
  await page.getByRole('button', { name: 'Polyline', exact: true }).click();
  await page.mouse.click(300, 250);
  await page.mouse.click(350, 280);
  await page.mouse.click(400, 250);
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Select', exact: true }).click();
  await page.getByRole('button', { name: 'Node Editing', exact: true }).click();
  await page.mouse.click(325, 265);
  await page.mouse.click(350, 280);
  const menu = nodeBar(page);
  await menu.getByRole('button', { name: 'Split path' }).click();
  await expect(page.locator('.artwork [data-object-type="path"]')).toHaveCount(
    2,
  );
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(
    page.locator('.artwork [data-object-type="polyline"]'),
  ).toHaveCount(1);
  await expect(page.locator('.artwork [data-object-type="path"]')).toHaveCount(
    0,
  );
});

test('rounds a selected corner at the given radius as one reversible edit', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await selectCorner(page);
  await nodeBar(page)
    .getByRole('button', { name: 'Fillet', exact: true })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Fillet' });
  await dialog.getByLabel('Radius (mm)').fill('20');
  await dialog.getByRole('button', { name: 'Apply' }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await dialog.getByLabel('Radius (mm)').fill('2');
  await dialog.getByRole('button', { name: 'Apply' }).click();
  await expect(dialog).toBeHidden();
  const path = page.locator('.artwork [data-object-type="path"]');
  await expect(path).toHaveAttribute('d', / A /);
  const geometry = await path.getAttribute('d');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.locator('.artwork rect')).toHaveCount(1);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(path).toHaveAttribute('d', geometry!);
  const saved = await saveAndRead(page);
  await page.evaluate((file) => {
    (
      window as unknown as { __projectTestFiles: MockFileState }
    ).__projectTestFiles.nextOpen = {
      name: file.filename,
      contents: file.contents,
    };
  }, saved);
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  await expect(page.locator('#document-panel-2 .artwork path')).toHaveAttribute(
    'd',
    geometry!,
  );
});

for (const action of ['Chamfer', 'Fillet'] as const) {
  test(`applies ${action} to all four selected corners and undoes the batch together`, async ({
    page,
  }) => {
    await selectCorner(page);
    const menu = nodeBar(page);
    await menu.getByRole('button', { name: 'Select all nodes' }).click();
    await menu.getByRole('button', { name: action, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: action });
    const size = dialog.getByRole('spinbutton');
    await size.fill('6');
    await dialog.getByRole('button', { name: 'Apply' }).click();
    await expect(dialog.getByRole('alert')).toContainText('shared edge');
    await expect(page.locator('.node-edit-handle.is-active')).toHaveCount(4);
    await size.fill('2');
    await dialog.getByRole('button', { name: 'Apply' }).click();
    await expect(page.locator('.node-edit-handle')).toHaveCount(8);
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    await expect(page.locator('.artwork rect')).toHaveCount(1);
    await page.getByRole('button', { name: 'Redo', exact: true }).click();
    await expect(page.locator('.node-edit-handle')).toHaveCount(8);
  });
}

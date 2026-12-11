// Exercises layer visibility, locking, deletion, history, and saved state.
import { expect, test, type Page } from '@playwright/test';
import { activateSelect } from './select-tool-helper';
import {
  installMockFileSystem,
  saveAndRead,
  type MockFileState,
} from './file-system-helper';

/** Creates a rectangle through the editor UI. */
async function drawRectangle(page: Page, x = 300, y = 250): Promise<void> {
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 80, y + 60);
  await page.mouse.up();
}
/** Opens the single current layer's menu. */
async function layers(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
}

test('hides artwork, blocks drawing, and restores it on show and undo', async ({
  page,
}) => {
  await page.goto('/');
  await drawRectangle(page);
  await layers(page);
  await page.getByRole('button', { name: 'Hide Layer 1' }).click();
  await expect(page.locator('.artwork rect')).toHaveCount(0);
  await expect(page.locator('.selection-overlay')).toBeHidden();
  await expect(
    page.getByRole('button', { name: 'Show Layer 1' }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.move(500, 300);
  await page.mouse.down();
  await page.mouse.move(580, 360);
  await page.mouse.up();
  await expect(page.locator('.artwork rect')).toHaveCount(0);
  await layers(page);
  await page.getByRole('button', { name: 'Show Layer 1' }).click();
  await expect(page.locator('.artwork rect')).toHaveCount(1);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.artwork rect')).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.artwork rect')).toHaveCount(1);
});

test('locking prevents selection, drawing and deletion until unlocked', async ({
  page,
}) => {
  await page.goto('/');
  await drawRectangle(page);
  await layers(page);
  await page.getByRole('button', { name: 'Lock Layer 1', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Unlock Layer 1' }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(
    page.getByRole('button', { name: 'Delete Layer 1' }),
  ).toBeDisabled();
  await page.mouse.move(500, 300);
  await page.mouse.down();
  await page.mouse.move(580, 360);
  await page.mouse.up();
  await expect(page.locator('.artwork rect')).toHaveCount(1);
  await activateSelect(page);
  await page.mouse.click(320, 250);
  await expect(page.locator('.selection-overlay')).toBeHidden();
  await layers(page);
  await page.getByRole('button', { name: 'Unlock Layer 1' }).click();
  await page.mouse.click(320, 250);
  await expect(page.locator('.selection-overlay')).toBeVisible();
  await page.mouse.move(320, 250);
  await page.mouse.down();
  await page.mouse.move(330, 260);
  await page.mouse.up();
  await expect(page.locator('.artwork rect')).toHaveAttribute('x', '31');
});

test('deletes the layer and artwork as one undoable operation and creates a fresh layer', async ({
  page,
}) => {
  await page.goto('/');
  await drawRectangle(page);
  await layers(page);
  await page.getByRole('button', { name: 'Delete Layer 1' }).click();
  const confirm = page.getByRole('alertdialog', { name: 'Are you sure?' });
  await expect(confirm).toContainText('Layer 1');
  await confirm.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.locator('.artwork rect')).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Rename Layer 1' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.artwork rect')).toHaveCount(1);
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect(page.locator('.artwork rect')).toHaveCount(0);
  await drawRectangle(page, 450, 300);
  await expect(page.locator('.artwork rect')).toHaveCount(1);
});

test('saved hidden and locked layer states reopen correctly', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  await drawRectangle(page);
  await layers(page);
  await page.getByRole('button', { name: 'Hide Layer 1' }).click();
  await page.getByRole('button', { name: 'Lock Layer 1' }).click();
  const { filename, contents } = await saveAndRead(page);
  const project = JSON.parse(contents);
  expect(project.version).toBe(10);
  expect(project.layers[0]).toMatchObject({ visible: false, locked: true });
  await page.evaluate(
    ({ filename }) => {
      (
        window as unknown as { __projectTestFiles: MockFileState }
      ).__projectTestFiles.nextOpen = { name: filename };
    },
    { filename },
  );
  await page.getByRole('button', { name: 'File' }).click();
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  const opened = page.getByRole('region', { name: 'Untitled 1 (2)' });
  await expect(opened).toBeVisible();
  await expect(opened.locator('.artwork rect')).toHaveCount(0);
  await layers(page);
  await expect(
    page.getByRole('button', { name: 'Show Layer 1' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Unlock Layer 1' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Show Layer 1' }).click();
  await expect(opened.locator('.artwork rect')).toHaveCount(1);
  await page.getByRole('button', { name: 'Unlock Layer 1' }).click();
  await activateSelect(page);
  await page.mouse.click(320, 250);
  await expect(opened.locator('.selection-overlay')).toBeVisible();
});

test('locking during a live transform restores its starting geometry', async ({
  page,
}) => {
  await page.goto('/');
  await drawRectangle(page);
  await activateSelect(page);
  await page.mouse.click(320, 250);
  // Begin a captured canvas drag; dispatching the layer action simulates another pointer.
  await page.mouse.move(320, 250);
  await page.mouse.down();
  await page.mouse.move(350, 270);
  await expect(page.locator('.artwork rect')).toHaveAttribute('x', '33');
  await page
    .getByRole('button', { name: 'Layers', exact: true })
    .dispatchEvent('click');
  await page
    .getByRole('button', { name: 'Lock Layer 1' })
    .dispatchEvent('click');
  await page.mouse.up();
  await expect(page.locator('.artwork rect')).toHaveAttribute('x', '30');
  await expect(page.locator('.selection-overlay')).toBeHidden();
});

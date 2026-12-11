// Exercises polyline creation, selection, navigation, and project persistence.
import { expect, test, type Page } from '@playwright/test';
import { activateSelect } from './select-tool-helper';
import {
  installMockFileSystem,
  saveAndRead,
  type MockFileState,
} from './file-system-helper';

/** Activates the Polyline tool from its menu. */
async function activate(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Lines', exact: true }).click();
  await page.getByRole('button', { name: 'Polyline', exact: true }).click();
}

test('clicks points, finishes an open polyline, moves it, and reopens it', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  await activate(page);
  await expect(
    page.getByRole('button', { name: 'Lines', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.click(300, 250);
  await page.mouse.click(400, 250);
  await page.mouse.move(400, 350);
  const preview = page.locator('.polyline-preview');
  await expect(preview).toBeVisible();
  await page.mouse.click(400, 350);
  await page.keyboard.press('Enter');
  const artwork = page.locator('.artwork path');
  await expect(artwork).toHaveCount(1);
  expect(await artwork.getAttribute('d')).not.toContain('Z');
  await expect(page.locator('.selection-overlay')).toBeHidden();
  await activateSelect(page);
  await page.mouse.move(330, 250);
  await page.mouse.down();
  await page.mouse.move(350, 260);
  await page.mouse.up();
  const { filename, contents } = await saveAndRead(page);
  const project = JSON.parse(contents);
  expect(project.version).toBe(10);
  expect(project.objects[0]).toMatchObject({
    type: 'polyline',
    vertices: [
      { x: 30, y: 25 },
      { x: 40, y: 25 },
      { x: 40, y: 35 },
    ],
  });
  expect(project.objects[0].x).toBe(32);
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
  await expect(opened.locator('.artwork path')).toHaveCount(1);
  await activateSelect(page);
  await page.mouse.click(350, 260);
  await expect(opened.locator('.selection-overlay')).toBeVisible();
});

test('Shift updates the next segment; Escape cancels and double-click finishes', async ({
  page,
}) => {
  await page.goto('/');
  await activate(page);
  await page.mouse.click(300, 250);
  await page.mouse.move(400, 280);
  const preview = page.locator('.polyline-preview');
  const free = await preview.getAttribute('d');
  await page.keyboard.down('Shift');
  expect(await preview.getAttribute('d')).not.toBe(free);
  await page.keyboard.up('Shift');
  expect(await preview.getAttribute('d')).toBe(free);
  await page.mouse.click(400, 280);
  await page.keyboard.press('Escape');
  await expect(page.locator('.artwork path')).toHaveCount(0);
  await expect(preview).toBeHidden();
  await page.mouse.click(300, 250);
  await page.mouse.dblclick(400, 280);
  await expect(page.locator('.artwork path')).toHaveCount(1);
});

test('keeps pending vertices while navigating the canvas', async ({ page }) => {
  await page.goto('/');
  await activate(page);
  await page.mouse.click(300, 250);
  await page.mouse.click(400, 250);
  await page.keyboard.down('Space');
  await page.mouse.move(600, 400);
  await page.mouse.down();
  await page.mouse.move(650, 430);
  await page.mouse.up();
  await page.keyboard.up('Space');
  await page.mouse.move(600, 400);
  await page.mouse.wheel(0, -100);
  await page.mouse.click(450, 350);
  await page.keyboard.press('Enter');
  const path = page.locator('.artwork path');
  await expect(path).toHaveCount(1);
  expect((await path.getAttribute('d'))?.match(/\bL\b/g)?.length).toBe(2);
});

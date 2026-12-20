// Verifies document renaming, project list interactions, and saved-file associations.
import { expect, test, type Page } from '@playwright/test';
import {
  fileState,
  installMockFileSystem,
  saveAndRead,
} from './file-system-helper';

import { openDocuments } from './project-list-helper';

/** Edits a named document using its independent rename action. */
async function rename(
  page: Page,
  oldName: string,
  newName: string,
): Promise<void> {
  await page
    .getByRole('button', { name: `Rename ${oldName}`, exact: true })
    .click();
  const input = page.getByRole('textbox', { name: 'Document name' });
  await input.fill(newName);
  await input.press('Enter');
}

test('renames active and inactive documents and preserves their artwork', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(380, 310);
  await page.mouse.up();
  const id = await page.locator('.artwork rect').getAttribute('data-object-id');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await openDocuments(page);
  await rename(page, 'Untitled 1', 'Laser panel');
  await expect(
    page
      .locator('.recovery-project-list:visible [aria-current=true]')
      .filter({ hasText: 'Untitled 2' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Close Laser panel' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Laser panel', exact: true }).click();
  await expect(
    page.getByRole('region', { exact: true, name: 'Laser panel' }),
  ).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Laser panel' }).locator('.artwork rect'),
  ).toHaveAttribute('data-object-id', id!);
  await openDocuments(page);
  await rename(page, 'Laser panel', '  Front plate  ');
  await expect(
    page
      .locator('.recovery-project-list:visible [aria-current=true]')
      .filter({ hasText: 'Front plate' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Rename Front plate' }),
  ).toBeFocused();
});

test('supports F2, Escape, blank names, blur, and duplicate names', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await openDocuments(page);
  const original = page.getByRole('button', {
    name: 'Untitled 1',
    exact: true,
  });
  await original.focus();
  await page.keyboard.press('F2');
  const input = page.getByRole('textbox', { name: 'Document name' });
  await expect(input).toBeFocused();
  await input.fill('Ignored name');
  await input.press('Escape');
  await expect(
    page.getByRole('button', { name: 'Rename Untitled 1' }),
  ).toBeFocused();
  await expect(page.locator('.recovery-project-list:visible')).toBeVisible();
  await page.getByRole('button', { name: 'Rename Untitled 1' }).click();
  await input.fill('  ');
  await input.press('Enter');
  await expect(original).toBeVisible();
  await page.getByRole('button', { name: 'Rename Untitled 1' }).click();
  await input.fill('Untitled 2');
  await input.press('Enter');
  await expect(
    page.getByRole('button', { name: 'Untitled 2 (2)', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Rename Untitled 2 (2)' }).click();
  await input.fill('Space panel');
  await page.getByRole('button', { name: 'Untitled 2', exact: true }).focus();
  await expect(
    page.getByRole('button', { name: 'Space panel', exact: true }),
  ).toBeVisible();
  await expect(
    page
      .locator('.recovery-project-list:visible [aria-current=true]')
      .filter({ hasText: 'Untitled 2' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Rename Space panel' }).click();
  await input.fill('Outside saved');
  await page.getByRole('button', { name: 'Close settings' }).click();
  await openDocuments(page);
  await expect(
    page.getByRole('button', { name: 'Outside saved', exact: true }),
  ).toBeVisible();
});

test('uses the renamed project name for saves without changing an existing file', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  await openDocuments(page);
  await rename(page, 'Untitled 1', 'Cut panel');
  await page.keyboard.press('Escape');
  const first = await saveAndRead(page);
  expect(first.filename).toBe('Cut panel.json');
  expect(JSON.parse(first.contents).name).toBe('Cut panel');
  await openDocuments(page);
  await rename(page, 'Cut panel', 'Updated panel');
  await page.keyboard.press('Escape');
  const saved = await saveAndRead(page);
  expect(saved.filename).toBe('Cut panel.json');
  expect(JSON.parse(saved.contents).name).toBe('Updated panel');
  expect((await fileState(page)).savePickerCalls).toBe(1);
  await expect(
    page.getByRole('region', { exact: true, name: 'Updated panel' }),
  ).toBeVisible();
});

// Navigates the open project list through the current Settings interface.
import type { Page } from '@playwright/test';

/** Opens the list without changing the active project. */
export async function openDocuments(page: Page) {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await settings.getByRole('button', { name: 'Recovery', exact: true }).click();
  return settings.locator('.recovery-project-list');
}

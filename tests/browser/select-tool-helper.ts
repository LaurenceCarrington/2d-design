// Selects the editor's standard selection tool through its popout menu.
import type { Page } from '@playwright/test';

/** Opens the Select menu and activates its Select entry. */
export async function activateSelect(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Select', exact: true }).click();
  await page
    .getByRole('region', { name: 'Select menu' })
    .getByRole('button', { name: 'Select', exact: true })
    .click();
}

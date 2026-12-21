// Opens the visualiser and waits for the expected scene before testing controls.
import { expect, type Locator, type Page } from '@playwright/test';

/** Software WebGL may need several seconds to prepare geometry and swatches. */
export async function openPreview(
  page: Page,
  scene: 'empty' | 'geometry',
): Promise<Locator> {
  await page.getByRole('button', { name: '3D Visualiser' }).click();
  const dialog = page.getByRole('dialog', { name: '3D visualiser' });
  await expect(dialog).toBeVisible();
  // Check the final state explicitly so renderer errors appear in failure logs.
  await expect(dialog.locator('.preview-3d-message')).toHaveText(
    scene === 'empty'
      ? 'There is no visible cut, engraving or score geometry to preview.'
      : '',
    { timeout: 20000 },
  );
  await expect(dialog.locator('.preview-3d-canvas')).toBeVisible();
  return dialog;
}

// Sets explicit grid preferences for browser tests that measure raw pointer coordinates.
import type { Page } from '@playwright/test';
import { DEFAULT_GRID_SETTINGS } from '../../src/app/grid-settings';

/** Disable snapping before loading the editor so submillimetre gestures stay exact. */
export async function disableGridSnap(page: Page): Promise<void> {
  await page.addInitScript(
    (settings) =>
      localStorage.setItem(
        '2d-design-square-grid-v1',
        JSON.stringify(settings),
      ),
    { ...DEFAULT_GRID_SETTINGS, snapEnabled: false },
  );
}

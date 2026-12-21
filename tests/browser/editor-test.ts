// Uses the returning-user editor for tests that need the whole canvas unobstructed.
import { test as base } from '@playwright/test';

/** Keep the first-run recovery prompt out of pointer and layout measurements. */
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.addInitScript(() =>
      localStorage.setItem('2d-design-local-recovery-choice-v1', 'disabled'),
    );
    await use(page);
  },
});

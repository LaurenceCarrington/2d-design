// Verifies material tab motion, interruption, resizing and reduced-motion behaviour.
import { expect, test, type Locator, type Page } from '@playwright/test';

/** Opens the material tabs without requiring artwork in the document. */
async function openTabs(page: Page): Promise<Locator> {
  await page.goto('/');
  await page.getByRole('button', { name: '3D Visualiser' }).click();
  const tabs = page.getByRole('tablist', { name: 'Material types' });
  await expect(tabs).toBeVisible({ timeout: 20000 });
  await expect(tabs).toHaveClass(/has-indicator/);
  return tabs;
}

/** Waits until the indicator matches the selected tab in screen pixels. */
async function expectAligned(tabs: Locator, name: string): Promise<void> {
  const indicator = tabs.locator('.tab-selection-indicator');
  const tab = tabs.getByRole('tab', { name, exact: true });
  await expect
    .poll(async () => {
      const [a, b] = await Promise.all([
        indicator.boundingBox(),
        tab.boundingBox(),
      ]);
      if (!a || !b) return Infinity;
      return Math.max(
        Math.abs(a.x - b.x),
        Math.abs(a.y - b.y),
        Math.abs(a.width - b.width),
        Math.abs(a.height - b.height),
      );
    })
    .toBeLessThan(0.2);
}

test('animates between tabs and settles after rapid changes and resizing', async ({
  page,
}) => {
  const tabs = await openTabs(page);
  const woods = tabs.getByRole('tab', { name: 'Woods', exact: true });
  const moving = await woods.evaluate((tab) => {
    tab.click();
    return tab
      .parentElement!.querySelector('.tab-selection-indicator')!
      .getAnimations()
      .some((animation) => animation.playState === 'running');
  });
  expect(moving).toBe(true);
  await tabs.getByRole('tab', { name: 'Metals', exact: true }).click();
  await expect(tabs.getByRole('tab', { name: 'Metals' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expectAligned(tabs, 'Metals');
  await page.setViewportSize({ width: 375, height: 667 });
  await expectAligned(tabs, 'Metals');
  await tabs.getByRole('tab', { name: 'Metals' }).focus();
  await page.keyboard.press('ArrowLeft');
  await expect(tabs.getByRole('tab', { name: 'Plastics' })).toBeFocused();
  await expectAligned(tabs, 'Plastics');
});

test('moves immediately when reduced motion is requested', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const tabs = await openTabs(page);
  const metals = tabs.getByRole('tab', { name: 'Metals', exact: true });
  const moving = await metals.evaluate((tab) => {
    tab.click();
    return tab
      .parentElement!.querySelector('.tab-selection-indicator')!
      .getAnimations().length;
  });
  expect(moving).toBe(0);
  await expectAligned(tabs, 'Metals');
});

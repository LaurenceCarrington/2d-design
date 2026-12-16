// Verify illustrated guides remain readable and dismissible on desktop and small screens.
import { expect, test } from '@playwright/test';

for (const width of [1100, 375]) {
  test(`browse Help topics at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await page.goto('/');
    const help = page.getByRole('button', { name: 'Help', exact: true });
    await help.click();
    const dialog = page.getByRole('dialog', { name: 'Help', exact: true });
    const topics = dialog.getByRole('navigation').getByRole('button');
    await expect(
      dialog.getByRole('heading', { name: 'Getting started' }),
    ).toBeVisible();
    await expect(topics).toHaveCount(14);
    for (const button of await topics.all()) {
      await button.click();
      await expect(button).toHaveAttribute('aria-current', 'page');
      const pane = dialog.getByRole('region');
      await expect(pane.locator('h2')).toHaveText(await button.innerText());
      await expect(pane.locator('figure svg')).toBeVisible();
      await expect(pane.locator('figcaption')).not.toBeEmpty();
      expect(
        await pane.evaluate(
          (el) => el.scrollWidth <= el.clientWidth && el.scrollTop === 0,
        ),
      ).toBe(true);
      await pane.locator('p').last().scrollIntoViewIfNeeded();
      await expect(pane.locator('p').last()).toBeInViewport();
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(help).toBeFocused();
    await help.click();
    await dialog.getByRole('button', { name: 'Close help' }).click();
    await expect(dialog).toBeHidden();
    await help.click();
    await page.mouse.click(2, 2);
    await expect(dialog).toBeHidden();
  });
}

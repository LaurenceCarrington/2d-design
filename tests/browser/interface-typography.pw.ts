// Checks shared typography and compact spacing at normal and reduced viewports.
import { test } from './editor-test';
import { expect, type Locator } from '@playwright/test';

/** Ensures a visible control's content fits its box without vertical clipping. */
async function expectContentFits(control: Locator): Promise<void> {
  const dimensions = await control.evaluate((element) => ({
    client: element.clientHeight,
    scroll: element.scrollHeight,
  }));
  expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.client + 1);
}

test('uses the compact type and spacing roles throughout the interface', async ({
  page,
}) => {
  await page.goto('/');
  const file = page.getByRole('button', { name: 'File', exact: true });
  const icon = file.locator('svg');
  await expect(file).toHaveCSS('width', '40px');
  await expect(icon).toHaveCSS('width', '18px');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  const option = page.getByRole('button', { name: 'Rectangle', exact: true });
  await expect(option).toHaveCSS('font-size', '12px');
  await expect(option).toHaveCSS('line-height', '18px');
  await expect(option).toHaveCSS('min-height', '36px');
  await expect(option).toHaveCSS('gap', '8px');
  await page.keyboard.press('Tab');
  await expect(option).toBeFocused();
  await expect
    .poll(() =>
      option.evaluate(
        (element) => getComputedStyle(element, '::before').outlineStyle,
      ),
    )
    .toBe('solid');
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: '0 objects', exact: true }),
  ).toHaveCSS('font-size', '12px');
  await expect(page.getByRole('button', { name: 'Rename Layer 1' })).toHaveCSS(
    'font-size',
    '12px',
  );
  await page.getByRole('button', { name: 'Properties', exact: true }).click();
  await expect(page.getByText('No object selected')).toHaveCSS(
    'font-size',
    '13px',
  );
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Export' });
  await expect(dialog.getByRole('heading')).toHaveCSS('font-size', '15px');
  await expect(dialog.getByLabel('File name')).toHaveCSS('font-size', '13px');
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  const gridButton = settings.getByRole('button', {
    name: 'Grid',
    exact: true,
  });
  const snappingButton = settings.getByRole('button', {
    name: 'Snapping',
    exact: true,
  });
  await expect(gridButton).toHaveCSS('font-size', '13px');
  await expect(snappingButton).toHaveCSS('font-size', '13px');
  await expect(settings.locator('.settings-navigation-items')).toHaveCSS(
    'row-gap',
    '4px',
  );
  const gridBounds = (await gridButton.boundingBox())!;
  const snappingBounds = (await snappingButton.boundingBox())!;
  expect(snappingBounds.y - (gridBounds.y + gridBounds.height)).toBeGreaterThan(
    3,
  );
  await expect(
    settings.getByRole('heading', { name: 'Preferences' }),
  ).toHaveCSS('font-size', '15px');
  await expect(settings.getByRole('heading', { name: 'Grid' })).toBeVisible();
  await settings.getByRole('button', { name: 'Snapping' }).click();
  await expect(
    settings.getByRole('heading', { name: 'Snapping', exact: true }),
  ).toBeVisible();
  await expect(
    settings.getByRole('checkbox', { name: 'Snap to grid' }),
  ).toBeVisible();
});

test('keeps enlarged text and controls inside a zoom-sized viewport', async ({
  page,
}) => {
  // A 667 x 467 CSS-pixel viewport matches a 1000 x 700 window at 150% browser zoom.
  await page.setViewportSize({ width: 667, height: 467 });
  await page.goto('/');
  // Also simulate a larger browser text preference; rem roles must scale with it.
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '24px';
  });
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  const option = page.getByRole('button', { name: 'Rectangle', exact: true });
  await expect(option).toHaveCSS('font-size', '18px');
  await expectContentFits(option);
  const menu = page.getByRole('region', { name: 'Shapes menu' });
  const bounds = await menu.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(455);
  await page.getByRole('button', { name: 'Properties', exact: true }).click();
  await expectContentFits(page.getByText('No object selected'));
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  const input = page.getByRole('combobox', { name: 'Search tools' });
  await expect(input).toHaveCSS('font-size', '19.5px');
  await expectContentFits(input);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Export' });
  await expectContentFits(dialog.getByLabel('File name'));
  await expectContentFits(
    dialog.getByRole('button', { name: 'Export', exact: true }),
  );
  const dialogBounds = await dialog.boundingBox();
  expect(dialogBounds!.x).toBeGreaterThanOrEqual(16);
  expect(dialogBounds!.x + dialogBounds!.width).toBeLessThanOrEqual(651);
});

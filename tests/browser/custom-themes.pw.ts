// Exercises saved custom palettes, mode switching, and destructive confirmation.
import { expect, test, type Page } from '@playwright/test';

/** Opens the appearance preferences for the current document. */
async function openAppearance(page: Page) {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await dialog.getByRole('button', { name: 'Appearance', exact: true }).click();
  return dialog;
}

/** Reveals a theme card's edit control and opens its editor. */
async function editTheme(dialog: ReturnType<Page['getByRole']>, name: string) {
  await dialog
    .getByRole('button', { name, exact: true })
    .hover({ position: { x: 5, y: 5 } });
  await dialog.getByRole('button', { name: `Edit ${name}` }).click();
}

test('creates, edits, persists and deletes a custom light and dark theme', async ({
  page,
}) => {
  await page.goto('/');
  let dialog = await openAppearance(page);
  await dialog.getByRole('button', { name: 'Create theme' }).click();
  await expect(
    dialog.getByRole('button', { name: 'Delete theme' }),
  ).toHaveCount(0);
  await dialog.getByLabel('Theme name').fill('Studio');
  await dialog.getByLabel('Canvas hex').fill('#e5edf2');
  await dialog.getByLabel('Buttons hex', { exact: true }).fill('#b5cedd');
  await dialog.getByRole('button', { name: 'Dark palette' }).click();
  await dialog.getByLabel('Canvas hex').fill('#142434');
  await dialog.getByRole('button', { name: 'Save theme' }).click();
  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-theme', 'custom');
  await expect(
    dialog.getByRole('img', { name: 'Current theme: Studio' }),
  ).toBeVisible();
  await expect(root).toHaveAttribute('data-mode', 'light');
  await expect(root).toHaveCSS('--canvas-background', '#e5edf2');
  await expect(
    dialog.getByRole('button', { name: 'Studio', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  const studioPreview = dialog
    .getByRole('button', { name: 'Studio', exact: true })
    .locator('.theme-preview');
  const studioCard = dialog
    .getByRole('button', { name: 'Studio', exact: true })
    .locator('..');
  const customRow = dialog.locator('.custom-themes-intro');
  const rowBox = (await customRow.boundingBox())!;
  for (const card of [
    studioCard,
    dialog.getByRole('button', { name: 'Create theme' }),
  ]) {
    const cardBox = (await card.boundingBox())!;
    expect(cardBox.x).toBeGreaterThanOrEqual(rowBox.x);
    expect(cardBox.y).toBeGreaterThanOrEqual(rowBox.y);
    expect(cardBox.x + cardBox.width).toBeLessThanOrEqual(
      rowBox.x + rowBox.width + 1,
    );
    expect(cardBox.y + cardBox.height).toBeLessThanOrEqual(
      rowBox.y + rowBox.height + 1,
    );
  }
  await expect(studioCard).not.toContainText('Studio');
  await expect(studioCard.locator('.custom-theme-edit')).toHaveCSS(
    'opacity',
    '0',
  );
  await dialog.getByRole('button', { name: 'Studio', exact: true }).focus();
  await expect(studioCard.locator('.custom-theme-edit')).toHaveCSS(
    'opacity',
    '1',
  );
  await expect(studioPreview).toHaveCSS(
    'background-color',
    'rgb(229, 237, 242)',
  );
  await expect(studioPreview.locator('.theme-preview-window')).toHaveCount(1);
  await dialog.getByRole('button', { name: 'Dark', exact: true }).click();
  await expect(root).toHaveAttribute('data-mode', 'dark');
  await expect(root).toHaveCSS('--canvas-background', '#142434');
  await expect(studioPreview).toHaveCSS('background-color', 'rgb(20, 36, 52)');
  await page.reload();
  await expect(root).toHaveAttribute('data-theme', 'custom');
  await expect(root).toHaveAttribute('data-mode', 'dark');
  await expect(root).toHaveCSS('--canvas-background', '#142434');
  dialog = await openAppearance(page);
  await editTheme(dialog, 'Studio');
  await dialog.getByLabel('Canvas hex').fill('#abcdef');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await editTheme(dialog, 'Studio');
  await expect(dialog.getByLabel('Canvas hex')).toHaveValue('#e5edf2');
  await dialog.getByRole('button', { name: 'Dark palette' }).click();
  await dialog.getByLabel('Canvas hex').fill('#243444');
  await dialog.getByRole('button', { name: 'Save theme' }).click();
  await expect(root).toHaveCSS('--canvas-background', '#243444');
  await expect(
    dialog
      .getByRole('button', { name: 'Studio', exact: true })
      .locator('.theme-preview'),
  ).toHaveCSS('background-color', 'rgb(36, 52, 68)');
  await expect(
    dialog.getByRole('button', { name: 'Delete theme' }),
  ).toHaveCount(0);
  await editTheme(dialog, 'Studio');
  await dialog.getByRole('button', { name: 'Delete theme' }).click();
  const confirmation = page.getByRole('alertdialog');
  await expect(confirmation).toBeVisible();
  await confirmation.getByRole('button', { name: 'Cancel' }).click();
  await expect(
    dialog.getByRole('button', { name: 'Studio', exact: true }),
  ).toBeVisible();
  await dialog.getByRole('button', { name: 'Delete theme' }).click();
  await confirmation.getByRole('button', { name: 'Delete' }).click();
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await expect(
    dialog.getByRole('button', { name: 'Studio', exact: true }),
  ).toHaveCount(0);
});

test('system mode follows the device while retaining the custom palette', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  const dialog = await openAppearance(page);
  await dialog.getByRole('button', { name: 'Create theme' }).click();
  await dialog.getByLabel('Theme name').fill('Paper');
  await dialog.getByLabel('Canvas hex').fill('#dddddd');
  await dialog.getByRole('button', { name: 'Dark palette' }).click();
  await dialog.getByLabel('Canvas hex').fill('#222222');
  await dialog.getByRole('button', { name: 'Save theme' }).click();
  await dialog.getByRole('button', { name: 'System', exact: true }).click();
  await expect(
    dialog
      .getByRole('button', { name: 'Paper', exact: true })
      .locator('.theme-preview-window'),
  ).toHaveCount(2);
  await expect(page.locator('html')).toHaveCSS(
    '--canvas-background',
    '#dddddd',
  );
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveCSS(
    '--canvas-background',
    '#222222',
  );
  await dialog
    .getByRole('button', { name: 'More themes', exact: true })
    .click();
  await dialog.getByRole('button', { name: 'Default', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('html')).not.toHaveCSS(
    '--canvas-background',
    '#222222',
  );
});

test('custom palette editor remains usable in a narrow window with larger text', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/');
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });
  const dialog = await openAppearance(page);
  await dialog.getByRole('button', { name: 'Create theme' }).click();
  await dialog.getByLabel('Theme name').fill('Compact');
  await dialog.getByLabel('Canvas hex').fill('#c2d2e2');
  const field = dialog.getByLabel('Canvas hex');
  await field.scrollIntoViewIfNeeded();
  const bounds = await field.boundingBox();
  const dialogBounds = await dialog.boundingBox();
  expect(bounds).not.toBeNull();
  expect(dialogBounds).not.toBeNull();
  expect(bounds!.x).toBeGreaterThanOrEqual(dialogBounds!.x);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(
    dialogBounds!.x + dialogBounds!.width,
  );
  await dialog.getByRole('button', { name: 'Save theme' }).click();
  await expect(page.locator('html')).toHaveCSS(
    '--canvas-background',
    '#c2d2e2',
  );
});

test('all colour settings are available and can be edited independently', async ({
  page,
}) => {
  await page.goto('/');
  const dialog = await openAppearance(page);
  await dialog.getByRole('button', { name: 'Create theme' }).click();
  await dialog.getByLabel('Theme name').fill('Detailed');
  await expect(dialog.locator('.custom-colour-field')).toHaveCount(35);
  await expect(dialog.getByRole('button', { name: 'Advanced' })).toHaveCount(0);
  await dialog.getByLabel('Selected background hex').fill('#2266aa');
  await dialog.getByLabel('Buttons hex', { exact: true }).fill('#dddddd');
  await dialog.getByLabel('Canvas hex').fill('#f0eedd');
  await dialog.getByLabel('Selected hover hex').fill('#417bb6');
  await dialog.getByLabel('Hover hex', { exact: true }).fill('#cbcbcb');
  await dialog.getByLabel('Menus and dialogs hex').fill('#eeeeee');
  await dialog.getByRole('button', { name: 'Save theme' }).click();
  const root = page.locator('html');
  await expect(root).toHaveCSS('--ui-selected', '#2266aa');
  await expect(root).toHaveCSS('--ui-hover', '#cbcbcb');
  await expect(root).toHaveCSS('--ui-surface', '#eeeeee');
  await editTheme(dialog, 'Detailed');
  await expect(dialog.locator('.custom-colour-field')).toHaveCount(35);
  await expect(dialog.getByLabel('Menus and dialogs hex')).toHaveValue(
    '#eeeeee',
  );
});

test('shows the current theme and offers Default in the theme picker', async ({
  page,
}) => {
  await page.goto('/');
  const dialog = await openAppearance(page);
  const theme = dialog.getByRole('group', { name: 'Theme options' });
  await expect(
    theme.getByRole('img', { name: 'Current theme: Default' }),
  ).toBeVisible();
  const create = dialog.getByRole('button', { name: 'Create theme' });
  await expect(create).toBeVisible();
  await expect(create).toHaveText('');
  await expect(create).toHaveCSS('width', '90px');
  await expect(create).toHaveCSS('height', '68px');
  await theme.getByRole('button', { name: 'More themes' }).click();
  const more = theme.getByRole('group', { name: 'More themes' });
  await expect(
    more.getByRole('button', { name: 'Default', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await more.getByRole('button', { name: 'Fox', exact: true }).click();
  await expect(
    theme.getByRole('img', { name: 'Current theme: Fox' }),
  ).toBeVisible();
  await expect(
    theme
      .getByRole('img', { name: 'Current theme: Fox' })
      .locator('[data-theme="fox"]'),
  ).toBeVisible();
  await theme.getByRole('button', { name: 'More themes' }).click();
  await more.getByRole('button', { name: 'Default', exact: true }).click();
  await expect(
    theme.getByRole('img', { name: 'Current theme: Default' }),
  ).toBeVisible();
});

// Checks theme persistence, system preference, and document-colour independence.
import { expect, test, type Page } from '@playwright/test';
import { installMockFileSystem, saveAndRead } from './file-system-helper';

/** Opens the shared Appearance settings. */
async function openAppearance(page: Page) {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await dialog.getByRole('button', { name: 'Appearance', exact: true }).click();
  return dialog;
}

test('applies and remembers themes without changing document data', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(380, 310);
  await page.mouse.up();
  const before = JSON.parse((await saveAndRead(page)).contents);

  let dialog = await openAppearance(page);
  const light = dialog.getByRole('button', { name: 'Light', exact: true });
  const dark = dialog.getByRole('button', { name: 'Dark', exact: true });
  await expect(light).toHaveAttribute('aria-pressed', 'true');
  await dark.click();
  await expect(dark).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(dialog).toHaveCSS('background-color', 'rgb(38, 38, 38)');
  await dialog.getByRole('button', { name: 'Grid', exact: true }).click();
  await dialog.getByRole('button', { name: /^Appearance:/ }).click();
  await dialog.getByRole('option', { name: 'Lines', exact: true }).click();
  await expect(
    page.locator('.canvas-grid pattern[data-grid-level="minor"] path'),
  ).toHaveCSS('stroke', 'rgb(48, 48, 48)');
  await page.getByRole('button', { name: 'Close settings' }).click();
  const shape = page.locator('.artwork rect');
  await expect(shape).not.toHaveCSS('stroke', 'rgb(48, 48, 48)');
  const after = JSON.parse((await saveAndRead(page)).contents);
  expect(after.objects).toEqual(before.objects);
  expect(after.layers).toEqual(before.layers);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  dialog = await openAppearance(page);
  await expect(
    dialog.getByRole('button', { name: 'Dark', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await dialog.getByRole('button', { name: 'Light', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('System follows changes in the device colour scheme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  const dialog = await openAppearance(page);
  const system = dialog.getByRole('button', { name: 'System', exact: true });
  await system.focus();
  await page.keyboard.press('Enter');
  await expect(system).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('updates the open 3D viewport when the system theme changes', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  const dialog = await openAppearance(page);
  await dialog.getByRole('button', { name: 'System', exact: true }).click();
  await page.getByRole('button', { name: 'Close settings' }).click();
  await page.getByRole('button', { name: '3D Visualiser' }).click();
  const canvas = page.locator('.preview-3d-canvas');
  await expect(canvas).toBeVisible({ timeout: 20000 });
  const light = await canvas.screenshot();
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect
    .poll(async () => (await canvas.screenshot()).equals(light))
    .toBe(false);
});

test('Duck keeps its palette while preserving standard interface icons and artwork', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await settings
    .getByRole('button', { name: 'Appearance', exact: true })
    .click();
  await settings.getByRole('button', { name: 'Dark', exact: true }).click();
  const icon = settings
    .getByRole('button', { name: 'Close settings' })
    .locator('svg');
  const originalPath = await icon.locator('path').first().getAttribute('d');
  await settings
    .getByRole('button', { name: 'More themes', exact: true })
    .click();
  await settings.getByRole('button', { name: 'Duck', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'duck');
  await expect(
    settings.getByRole('button', { name: 'More themes', exact: true }),
  ).toHaveAttribute('data-active', 'true');
  await settings
    .getByRole('button', { name: 'More themes', exact: true })
    .click();
  await expect(
    settings.getByRole('button', { name: 'Duck', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(icon.locator('path').first()).toHaveAttribute(
    'd',
    originalPath!,
  );
  await expect(icon.locator('path').first()).toBeVisible();
  expect(await icon.evaluate((node) => getComputedStyle(node).maskImage)).toBe(
    'none',
  );
  await page.keyboard.press('Escape');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'duck');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(400, 350);
  await page.mouse.up();
  await expect(page.locator('.artwork rect')).toHaveCount(1);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await settings
    .getByRole('button', { name: 'Appearance', exact: true })
    .click();
  await settings.getByRole('button', { name: 'Light', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'duck');
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'light');
  await settings
    .getByRole('button', { name: 'More themes', exact: true })
    .click();
  await settings.getByRole('button', { name: 'Default', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  expect(await icon.evaluate((node) => getComputedStyle(node).maskImage)).toBe(
    'none',
  );
});

test('Frog applies and remembers its green palette without changing artwork', async ({
  page,
}) => {
  await page.goto('/');
  const dialog = await openAppearance(page);
  await dialog
    .getByRole('button', { name: 'More themes', exact: true })
    .click();
  const frog = dialog.getByRole('button', { name: 'Frog', exact: true });
  await frog.click();
  await expect(
    dialog.getByRole('button', { name: 'More themes', exact: true }),
  ).toHaveAttribute('data-active', 'true');
  await dialog
    .getByRole('button', { name: 'More themes', exact: true })
    .click();
  await expect(frog).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'frog');
  await expect(page.locator('.workspace')).toHaveCSS(
    'background-color',
    'rgb(243, 249, 228)',
  );
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(400, 350);
  await page.mouse.up();
  await expect(page.locator('.artwork rect')).toHaveCount(1);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'frog');
  const reopened = await openAppearance(page);
  await reopened
    .getByRole('button', { name: 'More themes', exact: true })
    .click();
  await expect(
    reopened.getByRole('button', { name: 'Frog', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await reopened.getByRole('button', { name: 'Light', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'frog');
  await reopened
    .getByRole('button', { name: 'More themes', exact: true })
    .click();
  await reopened.getByRole('button', { name: 'Default', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('More themes opens above Settings and supports Escape and outside dismissal', async ({
  page,
}) => {
  await page.goto('/');
  const dialog = await openAppearance(page);
  const more = dialog.getByRole('button', { name: 'More themes', exact: true });
  const menu = dialog.getByRole('group', { name: 'More themes', exact: true });
  await expect(more).toBeVisible();
  await expect(menu).toBeHidden();
  await more.focus();
  await page.keyboard.press('Enter');
  await expect(menu).toBeVisible();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  await expect(
    menu.getByRole('button', { name: 'Duck', exact: true }),
  ).toBeVisible();
  await expect(
    menu.getByRole('button', { name: 'Frog', exact: true }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(more).toBeFocused();
  await expect(dialog).toBeVisible();
  await more.click();
  await dialog.getByRole('button', { name: 'Grid', exact: true }).click();
  await expect(menu).toBeHidden();
});

test('Fox applies and remembers its russet palette', async ({ page }) => {
  await page.goto('/');
  const dialog = await openAppearance(page);
  const more = dialog.getByRole('button', { name: 'More themes', exact: true });
  await more.click();
  const menu = dialog.getByRole('group', { name: 'More themes', exact: true });
  await expect(
    menu.getByRole('button', { name: 'Fox', exact: true }),
  ).toBeVisible();
  await menu.getByRole('button', { name: 'Fox', exact: true }).click();
  await expect(menu).toBeHidden();
  await expect(more).toHaveAttribute('data-active', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'fox');
  await expect(page.locator('.workspace')).toHaveCSS(
    'background-color',
    'rgb(255, 247, 239)',
  );
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'fox');
  const reopened = await openAppearance(page);
  await reopened
    .getByRole('button', { name: 'More themes', exact: true })
    .click();
  await expect(
    reopened.getByRole('button', { name: 'Fox', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await reopened.getByRole('button', { name: 'Duck', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'duck');
});

test('Octopus applies and remembers its purple palette', async ({ page }) => {
  await page.goto('/');
  const dialog = await openAppearance(page);
  const more = dialog.getByRole('button', { name: 'More themes', exact: true });
  await more.click();
  const menu = dialog.getByRole('group', { name: 'More themes', exact: true });
  await menu.getByRole('button', { name: 'Octopus', exact: true }).click();
  await expect(menu).toBeHidden();
  await expect(more).toHaveAttribute('data-active', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'octopus');
  await expect(page.locator('.workspace')).toHaveCSS(
    'background-color',
    'rgb(250, 245, 253)',
  );
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'octopus');
  const reopened = await openAppearance(page);
  await reopened
    .getByRole('button', { name: 'More themes', exact: true })
    .click();
  await expect(
    reopened.getByRole('button', { name: 'Octopus', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await reopened.getByRole('button', { name: 'Fox', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'fox');
});

test('Ladybug applies and remembers its red and charcoal palette', async ({
  page,
}) => {
  await page.goto('/');
  const dialog = await openAppearance(page);
  const more = dialog.getByRole('button', { name: 'More themes', exact: true });
  await more.click();
  const menu = dialog.getByRole('group', { name: 'More themes', exact: true });
  await menu.getByRole('button', { name: 'Ladybug', exact: true }).click();
  await expect(menu).toBeHidden();
  await expect(more).toHaveAttribute('data-active', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'ladybug');
  await expect(page.locator('.workspace')).toHaveCSS(
    'background-color',
    'rgb(255, 246, 244)',
  );
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'ladybug');
  const reopened = await openAppearance(page);
  await reopened
    .getByRole('button', { name: 'More themes', exact: true })
    .click();
  await expect(
    reopened.getByRole('button', { name: 'Ladybug', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await reopened.getByRole('button', { name: 'Octopus', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'octopus');
});

test('Parrot applies and remembers its tropical palette', async ({ page }) => {
  await page.goto('/');
  const dialog = await openAppearance(page);
  const more = dialog.getByRole('button', { name: 'More themes', exact: true });
  await more.click();
  const menu = dialog.getByRole('group', { name: 'More themes', exact: true });
  await menu.getByRole('button', { name: 'Parrot', exact: true }).click();
  await expect(menu).toBeHidden();
  await expect(more).toHaveAttribute('data-active', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'parrot');
  await expect(page.locator('.workspace')).toHaveCSS(
    'background-color',
    'rgb(241, 250, 241)',
  );
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'parrot');
  const reopened = await openAppearance(page);
  await reopened
    .getByRole('button', { name: 'More themes', exact: true })
    .click();
  await expect(
    reopened.getByRole('button', { name: 'Parrot', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await reopened.getByRole('button', { name: 'Ladybug', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'ladybug');
});

test('Clownfish applies and remembers its orange palette', async ({ page }) => {
  await page.goto('/');
  const dialog = await openAppearance(page);
  const more = dialog.getByRole('button', { name: 'More themes', exact: true });
  await more.click();
  const menu = dialog.getByRole('group', { name: 'More themes', exact: true });
  await menu.getByRole('button', { name: 'Clownfish', exact: true }).click();
  await expect(menu).toBeHidden();
  await expect(more).toHaveAttribute('data-active', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'clownfish');
  await expect(page.locator('.workspace')).toHaveCSS(
    'background-color',
    'rgb(255, 250, 245)',
  );
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'clownfish');
  const reopened = await openAppearance(page);
  await reopened
    .getByRole('button', { name: 'More themes', exact: true })
    .click();
  await expect(
    reopened.getByRole('button', { name: 'Clownfish', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await reopened.getByRole('button', { name: 'Parrot', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'parrot');
});

test('all additional animal themes persist and remain reachable in a compact window', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 500 });
  await page.goto('/');
  for (const [label, theme] of [
    ['Bee', 'bee'],
    ['Butterfly', 'butterfly'],
    ['Toucan', 'toucan'],
    ['Sea turtle', 'sea-turtle'],
    ['Jellyfish', 'jellyfish'],
    ['Peacock', 'peacock'],
    ['Axolotl', 'axolotl'],
    ['Panda', 'panda'],
  ] as const) {
    const dialog = await openAppearance(page);
    const more = dialog.getByRole('button', {
      name: 'More themes',
      exact: true,
    });
    await more.click();
    const menu = dialog.getByRole('group', {
      name: 'More themes',
      exact: true,
    });
    expect(
      await menu.evaluate(
        (element) => element.scrollHeight > element.clientHeight,
      ),
    ).toBe(true);
    await menu.getByRole('button', { name: label, exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await expect(more).toHaveAttribute('data-active', 'true');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  }
});

test('keeps More themes inside Settings and scrollable while resizing', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1100, height: 800 });
  await page.goto('/');
  const dialog = await openAppearance(page);
  const more = dialog.getByRole('button', { name: 'More themes', exact: true });
  await more.click();
  const menu = dialog.getByRole('group', { name: 'More themes', exact: true });
  for (const viewport of [
    { width: 1100, height: 800 },
    { width: 720, height: 450 },
    { width: 375, height: 500 },
  ]) {
    await page.setViewportSize(viewport);
    await expect
      .poll(async () => {
        const parent = await dialog.boundingBox(),
          child = await menu.boundingBox();
        return Boolean(
          parent &&
          child &&
          child.x >= parent.x - 0.5 &&
          child.y >= parent.y - 0.5 &&
          child.x + child.width <= parent.x + parent.width + 0.5 &&
          child.y + child.height <= parent.y + parent.height + 0.5,
        );
      })
      .toBe(true);
    expect(
      await menu.evaluate(
        (element) => element.scrollHeight > element.clientHeight,
      ),
    ).toBe(true);
    const panda = menu.getByRole('button', { name: 'Panda', exact: true });
    await panda.focus();
    await expect(panda).toBeFocused();
    await expect
      .poll(async () => {
        const parent = await menu.boundingBox(),
          item = await panda.boundingBox();
        return Boolean(
          parent &&
          item &&
          item.y >= parent.y - 0.5 &&
          item.y + item.height <= parent.y + parent.height + 0.5,
        );
      })
      .toBe(true);
  }
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'panda');
  await expect(menu).toBeHidden();
  await expect(more).toBeFocused();
});

test('Default restores the last standard mode after an animal theme', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  let dialog = await openAppearance(page);
  const defaultTheme = dialog.getByRole('img', {
    name: 'Current theme: Default',
  });
  const more = dialog.getByRole('button', { name: 'More themes', exact: true });
  await expect(defaultTheme).toBeVisible();
  expect((await defaultTheme.boundingBox())!.x).toBeLessThan(
    (await more.boundingBox())!.x,
  );
  await dialog.getByRole('button', { name: 'Dark', exact: true }).click();
  await more.click();
  await dialog.getByRole('button', { name: 'Frog', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'frog');
  await expect(
    dialog.getByRole('img', { name: 'Current theme: Frog' }),
  ).toBeVisible();
  await page.reload();
  dialog = await openAppearance(page);
  await dialog
    .getByRole('button', { name: 'More themes', exact: true })
    .click();
  const restored = dialog.getByRole('button', { name: 'Default', exact: true });
  await restored.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(
    dialog.getByRole('img', { name: 'Current theme: Default' }),
  ).toBeVisible();
  await expect(
    dialog.getByRole('button', { name: 'Dark', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await dialog.getByRole('button', { name: 'System', exact: true }).click();
  await dialog
    .getByRole('button', { name: 'More themes', exact: true })
    .click();
  await dialog.getByRole('button', { name: 'Duck', exact: true }).click();
  await dialog
    .getByRole('button', { name: 'More themes', exact: true })
    .click();
  await restored.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('all animal themes retain their selection and offer light and dark variants', async ({
  page,
}) => {
  await page.goto('/');
  const dialog = await openAppearance(page);
  const mode = dialog.getByRole('group', { name: 'Mode options' });
  const more = dialog.getByRole('button', { name: 'More themes', exact: true });
  const themes = [
    ['Duck', 'duck'],
    ['Frog', 'frog'],
    ['Fox', 'fox'],
    ['Octopus', 'octopus'],
    ['Ladybug', 'ladybug'],
    ['Parrot', 'parrot'],
    ['Clownfish', 'clownfish'],
    ['Bee', 'bee'],
    ['Butterfly', 'butterfly'],
    ['Toucan', 'toucan'],
    ['Sea turtle', 'sea-turtle'],
    ['Jellyfish', 'jellyfish'],
    ['Peacock', 'peacock'],
    ['Axolotl', 'axolotl'],
    ['Panda', 'panda'],
  ] as const;
  for (const [label, theme] of themes) {
    await mode.getByRole('button', { name: 'Light', exact: true }).click();
    await more.click();
    await dialog.getByRole('button', { name: label, exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await expect(page.locator('html')).toHaveAttribute('data-mode', 'light');
    const light = await page
      .locator('.workspace')
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    await mode.getByRole('button', { name: 'Dark', exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');
    await expect(
      mode.getByRole('button', { name: 'Dark', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
    const dark = await page
      .locator('.workspace')
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(dark).not.toBe(light);
    const components = dark.match(/\d+/g)!.slice(0, 3).map(Number);
    expect(Math.max(...components)).toBeLessThan(50);
    await expect(dialog).toHaveCSS('color', 'rgb(250, 248, 247)');
    await expect(more).toHaveAttribute('data-active', 'true');
  }
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'panda');
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');
});

test('animal themes follow System mode without losing the selected theme', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  const dialog = await openAppearance(page);
  await dialog.getByRole('button', { name: 'System', exact: true }).click();
  await dialog
    .getByRole('button', { name: 'More themes', exact: true })
    .click();
  await dialog.getByRole('button', { name: 'Duck', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'duck');
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'duck');
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'duck');
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'light');
});

test('migrates legacy mode storage when choosing an animal theme', async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('2d-design-theme-v1'))
      localStorage.setItem('2d-design-theme-v1', 'dark');
  });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const dialog = await openAppearance(page);
  await dialog
    .getByRole('button', { name: 'More themes', exact: true })
    .click();
  await dialog.getByRole('button', { name: 'Fox', exact: true }).click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'fox');
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');
});

test('3D preview follows System mode within an animal theme', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  const dialog = await openAppearance(page);
  await dialog.getByRole('button', { name: 'System', exact: true }).click();
  await dialog
    .getByRole('button', { name: 'More themes', exact: true })
    .click();
  await dialog.getByRole('button', { name: 'Fox', exact: true }).click();
  await page.getByRole('button', { name: 'Close settings' }).click();
  await page.getByRole('button', { name: '3D Visualiser' }).click();
  const canvas = page.locator('.preview-3d-canvas');
  await expect(canvas).toBeVisible({ timeout: 20000 });
  const light = await canvas.screenshot();
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'fox');
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');
  await expect
    .poll(async () => (await canvas.screenshot()).equals(light))
    .toBe(false);
});

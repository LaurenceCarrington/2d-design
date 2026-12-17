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
    await expect(topics).toHaveCount(36);
    for (const button of await topics.all()) {
      await button.click();
      await expect(button).toHaveAttribute('aria-current', 'page');
      const pane = dialog.getByRole('region');
      await expect(pane.locator('h2')).toHaveText(await button.innerText());
      if ((await button.innerText()) === 'AI project files') {
        await expect(
          pane.getByRole('link', { name: /2D Design skill/ }),
        ).toHaveAttribute(
          'href',
          'https://github.com/LaurenceCarrington/2d-design-skill',
        );
      }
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

test('searches tool names, instructions, samples and shortcut keys', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Help', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Help' });
  const search = dialog.getByRole('searchbox');
  await expect(search).toBeFocused();
  await search.fill('rectangle');
  await search.press('Enter');
  await expect(dialog.getByRole('region', { name: 'Shapes' })).toBeVisible();
  await search.fill('honeycomb');
  await search.press('Enter');
  await expect(
    dialog.getByRole('heading', { name: 'Fill Pattern' }),
  ).toBeInViewport();
  await expect(dialog.locator('.help-samples pattern')).toHaveCount(10);
  await expect(dialog.locator('.help-samples linearGradient')).toHaveCount(8);
  await expect(dialog.locator('.help-samples radialGradient')).toHaveCount(1);
  const angle = dialog.getByRole('slider', { name: 'Try a gradient angle' });
  await angle.press('End');
  await expect(angle).toHaveAttribute('aria-valuetext', '359 degrees');
  await angle.press('Home');
  await expect(angle).toHaveValue('0');
  await search.fill('ctrl+shift+z');
  await search.press('Enter');
  await expect(dialog.getByRole('table').getByText('Redo')).toBeVisible();
  await search.fill('version history');
  await search.press('Enter');
  await expect(
    dialog.getByRole('region', { name: 'Project recovery' }),
  ).toBeVisible();
  await search.fill('not-an-editor-command');
  await expect(dialog.getByRole('status')).toContainText('No matches');
  await search.clear();
  await expect(dialog.locator('[aria-current="page"]')).toHaveCount(1);
  await search.press('Escape');
  await expect(dialog).toBeHidden();
});

test('keeps Help usable with maximum interface scales on a narrow screen', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Not now', exact: true }).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await settings.getByRole('button', { name: 'Accessibility' }).click();
  for (const name of ['Text scale', 'Icon scale', 'Menu and button scale']) {
    await settings.getByRole('slider', { name }).press('End');
  }
  await settings.getByRole('button', { name: 'Close settings' }).click();
  await page.setViewportSize({ width: 375, height: 667 });
  await page.getByRole('button', { name: 'Help', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Help' });
  for (const name of [
    'Keyboard shortcuts',
    'Fills',
    'Project · Finger-jointed box',
  ]) {
    const search = dialog.getByRole('searchbox');
    await search.fill(name);
    await search.press('ArrowDown');
    const topic = dialog.getByRole('button', { name, exact: true });
    await expect(topic).toBeFocused();
    await expect(topic).toBeInViewport();
    await topic.press('Enter');
    const pane = dialog.getByRole('region', { name });
    expect(await pane.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
    await pane.locator('p').last().scrollIntoViewIfNeeded();
    await expect(pane.locator('p').last()).toBeInViewport();
  }
});

test('opens each illustrated generator guide from the overview and by name', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Help', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Help', exact: true });
  const overview = dialog
    .getByRole('navigation')
    .getByRole('button', { name: 'Generators', exact: true });
  const pane = dialog.getByRole('region');
  const search = dialog.getByRole('searchbox');
  await overview.click();
  const names = [
    'Box Joint',
    'Living Hinge',
    'Gear',
    'Kerf Test',
    'Compartment Box',
    'Jigsaw Puzzle',
    'QR Code',
    'Voronoi',
    'Material Thickness Test',
    'Clock Face',
    'Finger-jointed Sliding Lid Box',
  ];
  await expect(pane.getByRole('button')).toHaveCount(names.length);
  for (const name of names) {
    await search.clear();
    await overview.click();
    await pane.getByRole('button', { name, exact: true }).click();
    await expect(pane.locator('h2')).toHaveText(name);
    await expect(
      pane.locator('figure svg > :is(path,circle)').first(),
    ).toBeVisible();
    if (name !== 'Box Joint')
      await expect(pane.locator('.help-step')).toHaveCount(4);
    await search.fill(name);
    await search.press('Enter');
    await expect(pane.locator('h2')).toHaveText(name);
  }
});

import { expect, test, type Page } from '@playwright/test';

async function activate(page: Page) {
  const shapes = page.getByRole('button', { name: 'Shapes', exact: true });
  await shapes.click();
  await page
    .getByRole('region', { name: 'Shapes menu' })
    .getByRole('button', { name: 'Contour' })
    .click();
  await expect(shapes).toHaveAttribute('aria-pressed', 'true');
  await expect(
    page.getByRole('button', { name: 'Select', exact: true }),
  ).toHaveAttribute('aria-pressed', 'false');
  return page.getByRole('region', { name: 'Contour', exact: true });
}

test('Contour previews and inserts repeated editable offsets one click at a time', async ({
  page,
}) => {
  await page.goto('/');
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  await button('Not now').click();
  await button('Shapes').click();
  await button('Rectangle').click();
  for (const x of [220, 420]) {
    await page.mouse.move(x, 200);
    await page.mouse.down();
    await page.mouse.move(x + 120, 300);
    await page.mouse.up();
  }
  const panel = await activate(page);
  await panel.getByLabel('Offset (mm)').fill('1');
  await panel.getByLabel('Round').check();
  await panel.getByRole('slider').fill('35');
  await page.mouse.move(280, 250);
  const preview = page.locator('.click-contour-preview path');
  await expect(preview).toHaveAttribute('d', /C/);
  const first = await preview.getAttribute('d');
  await page.mouse.click(280, 250);
  const paths = page.locator('.artwork path');
  await expect(paths).toHaveCount(1);
  await expect(paths.first()).toHaveAttribute('d', first!);
  await page.mouse.click(470, 200);
  await expect(paths).toHaveCount(2);
  await expect(panel).toBeVisible();
  await expect(page.locator('.artwork rect')).toHaveCount(2);
  await button('Undo').click();
  await expect(paths).toHaveCount(1);
  await button('Redo').click();
  await expect(paths).toHaveCount(2);
  await page.mouse.click(300, 410);
  await expect(paths).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(page.locator('.canvas-tool-name')).toHaveText('Select');
  await activate(page);
  await expect(panel.getByRole('slider')).toHaveValue('35');
  await expect(panel.getByLabel('Offset (mm)')).toHaveValue('1');
  await panel.getByLabel('Inside').check();
  await panel.getByLabel('Offset (mm)').fill('6');
  await page.mouse.click(280, 250);
  await expect(panel.getByRole('alert')).toBeVisible();
  await expect(paths).toHaveCount(2);
  await panel.getByLabel('Offset (mm)').fill('1');
  await page.mouse.click(280, 250);
  await expect(paths).toHaveCount(3);
  await button('Close Contour').click();
  await expect(panel).toBeHidden();
  await expect(page.locator('.canvas-tool-name')).toHaveText('Select');
});

test('Search activates Contour for open lines and tool changes cancel the preview', async ({
  page,
}) => {
  await page.goto('/');
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  await button('Not now').click();
  await button('Lines').click();
  await button('Line').click();
  await page.mouse.move(220, 200);
  await page.mouse.down();
  await page.mouse.move(450, 200);
  await page.mouse.up();
  await button('Search').click();
  await page
    .getByRole('combobox', { name: 'Search tools' })
    .fill('contour');
  await page.getByRole('option', { name: 'Contour' }).click();
  await page.mouse.move(300, 200);
  const preview = page.locator('.click-contour-preview path');
  await expect(preview).toHaveCount(1);
  await page.mouse.click(300, 200);
  await expect(page.locator('.artwork path')).toHaveCount(1);
  await expect(page.locator('.artwork line')).toHaveCount(1);
  await button('Shapes').click();
  await button('Rectangle').click();
  await expect(
    page.getByRole('region', { name: 'Contour' }),
  ).toBeHidden();
  await expect(preview).toHaveCount(0);
});

test('keeps the first click while loading and respects its original target', async ({
  page,
}) => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/clipper2z.wasm*', async (route) => {
    if (route.request().resourceType() === 'fetch') await pending;
    await route.continue();
  });
  await page.goto('/');
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  await button('Not now').click();
  await button('Shapes').click();
  await button('Rectangle').click();
  await page.mouse.move(250, 200);
  await page.mouse.down();
  await page.mouse.move(400, 340);
  await page.mouse.up();
  const panel = await activate(page);
  await page.mouse.click(310, 250);
  await page.mouse.move(200, 400);
  await expect(page.locator('.artwork rect')).toHaveCount(1);
  release();
  await expect(page.locator('.artwork rect')).toHaveCount(2);
  await expect(panel).toBeVisible();
});

test('a freehand loop offsets just the chosen side and keeps its original stroke', async ({
  page,
}) => {
  await page.goto('/');
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  await button('Not now').click();
  await button('Lines').click();
  await button('Free hand').click();
  await page.mouse.move(220, 200);
  await page.mouse.down();
  for (const [x, y] of [
    [450, 200],
    [450, 400],
    [220, 400],
    [220, 200],
  ])
    await page.mouse.move(x, y);
  await page.mouse.up();
  const paths = page.locator('.artwork path');
  const original = await paths.first().getAttribute('d');
  const panel = await activate(page);
  await page.mouse.move(300, 200);
  const preview = page.locator('.click-contour-preview path');
  await expect(preview).toHaveCount(1);
  await page.mouse.click(300, 200);
  await expect(paths).toHaveCount(2);
  await expect(paths.first()).toHaveAttribute('d', original!);
  await button('Undo').click();
  await panel.getByLabel('Inside').check();
  await page.mouse.move(300, 300);
  await expect(preview).toHaveCount(1);
  await page.mouse.click(300, 300);
  await expect(paths).toHaveCount(2);
});

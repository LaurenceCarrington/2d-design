import { expect, test } from '@playwright/test';
import { activateSelect } from './select-tool-helper';

test('preview a contour, reject a collapsed inset and undo a rounded outline', async ({
  page,
}) => {
  await page.goto('/');
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  await button('Shapes').click();
  await button('Rectangle').click();
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(400, 310, { steps: 5 });
  await page.mouse.up();
  await activateSelect(page);
  await page.mouse.click(350, 250);
  await button('Contour').click();
  const dialog = page.getByRole('dialog', { name: 'Contour' });
  await expect(dialog.locator('figcaption')).toHaveText('14 × 10 mm');
  await dialog.getByLabel('Inside').check();
  await expect(dialog.locator('figcaption')).toHaveText('6 × 2 mm');
  await dialog.getByLabel('Offset (mm)').fill('3');
  await expect(button('Create contour')).toBeDisabled();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.locator('.artwork rect')).toHaveCount(1);
  await button('Contour').click();
  await dialog.getByLabel('Round').check();
  await expect(dialog.locator('svg path')).toHaveCount(1);
  await button('Create contour').click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.artwork rect')).toHaveCount(1);
  await expect(page.locator('.artwork path')).toHaveCount(1);
  await button('Undo').click();
  await expect(page.locator('.artwork path')).toHaveCount(0);
  await expect(page.locator('.artwork rect')).toHaveCount(1);
});

test('offset multiple shapes independently and undo the batch together', async ({
  page,
}) => {
  await page.goto('/');
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  await button('Shapes').click();
  await button('Rectangle').click();
  for (const [x, h] of [
    [300, 100],
    [500, 60],
  ]) {
    await page.mouse.move(x, 250);
    await page.mouse.down();
    await page.mouse.move(x + 100, 250 + h, { steps: 5 });
    await page.mouse.up();
  }
  await activateSelect(page);
  await page.mouse.click(350, 250);
  await page.keyboard.down('Shift');
  await page.mouse.click(550, 250);
  await page.keyboard.up('Shift');
  await button('Contour').click();
  const dialog = page.getByRole('dialog', { name: 'Contour' });
  await expect(dialog.locator('svg .contour-original')).toHaveCount(2);
  await expect(dialog.locator('figcaption')).toHaveText('34 × 14 mm');
  await dialog.getByLabel('Inside').check();
  await dialog.getByLabel('Offset (mm)').fill('3');
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(button('Create contours')).toBeDisabled();
  await expect(dialog.locator('svg rect')).toHaveCount(2);
  await dialog.getByLabel('Offset (mm)').fill('1');
  await expect(dialog.locator('figcaption')).toHaveText('28 × 8 mm');
  const smoothing = dialog.getByRole('slider', { name: 'Path smoothing' });
  await smoothing.fill('60');
  await expect(dialog.locator('svg path')).toHaveCount(2);
  await smoothing.fill('0');
  await expect(dialog.locator('svg path')).toHaveCount(0);
  await button('Create contours').click();
  const rects = page.locator('.artwork rect');
  await expect(rects).toHaveCount(4);
  await expect(page.locator('.selection-object-outline:visible')).toHaveCount(
    2,
  );
  await button('Undo').click();
  await expect(rects).toHaveCount(2);
  await button('Redo').click();
  await expect(rects).toHaveCount(4);
});

test('dark mode distinguishes the selected controls and previews the applied smoothing', async ({
  page,
}) => {
  await page.goto('/');
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  await button('Not now').click();
  await button('Settings').click();
  await button('Appearance').click();
  await button('Dark').click();
  await button('Close settings').click();
  await button('Shapes').click();
  await button('Rectangle').click();
  await page.mouse.move(250, 200);
  await page.mouse.down();
  await page.mouse.move(450, 340, { steps: 5 });
  await page.mouse.up();
  await activateSelect(page);
  await page.mouse.click(350, 200);
  await button('Contour').click();
  const dialog = page.getByRole('dialog', { name: 'Contour' });
  const slider = dialog.getByRole('slider', { name: 'Path smoothing' });
  await slider.fill('50');
  await button('Cancel').click();
  await button('Contour').click();
  await expect(slider).toHaveValue('0');
  await expect(slider).toHaveAttribute('aria-valuetext', '0%');
  const checkContrast = async () => {
    for (const field of await dialog.locator('fieldset').all()) {
      const selected = field.locator('label:has(:checked)');
      const other = field.locator('label:not(:has(:checked))');
      await expect(selected).toHaveCSS(
        'background-color',
        'rgb(250, 250, 250)',
      );
      await expect(other).toHaveCSS('background-color', 'rgb(64, 64, 64)');
    }
  };
  await checkContrast();
  await dialog.getByLabel('Inside').check();
  await dialog.getByLabel('Round').check();
  await page.mouse.move(20, 400);
  await checkContrast();
  await slider.fill('75');
  const preview = dialog.locator('svg path');
  await expect(preview).toHaveAttribute('d', /C/);
  await expect(slider).toHaveAttribute('aria-valuetext', '75%');
  await dialog.getByLabel('Outside').check();
  await page.mouse.move(20, 400);
  await expect(button('Create contour')).toBeEnabled();
  const data = await preview.getAttribute('d');
  await button('Create contour').click();
  await expect(page.locator('.artwork path')).toHaveAttribute('d', data!);
  await button('Undo').click();
  await expect(page.locator('.artwork path')).toHaveCount(0);
});

for (const [width, height, deviceScaleFactor, text, menus] of [
  [1000, 700, 1, 100, 100],
  [720, 450, 1.25, 125, 150],
  [1920, 1080, 2, 100, 100],
]) {
  test.describe(`Contour slider at ${width} × ${height}`, () => {
    test.use({ deviceScaleFactor });
    test('keeps the slider and preview stable throughout dragging', async ({
      page,
    }) => {
      await page.addInitScript(
        ({ text, menus }) =>
          localStorage.setItem(
            '2d-design-interface-scale-v1',
            JSON.stringify({ text, menus, icons: 100 }),
          ),
        { text, menus },
      );
      await page.goto('/');
      const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
      await button('Not now').click();
      await button('Shapes').click();
      await button('Rectangle').click();
      await page.mouse.move(250, 200);
      await page.mouse.down();
      await page.mouse.move(450, 340, { steps: 5 });
      await page.mouse.up();
      await activateSelect(page);
      await page.mouse.click(350, 200);
      await button('Contour').click();
      const dialog = page.getByRole('dialog', { name: 'Contour' });
      const slider = dialog.getByRole('slider', { name: 'Path smoothing' });
      await expect(button('Create contour')).toBeEnabled();
      await page.setViewportSize({ width, height });
      await slider.scrollIntoViewIfNeeded();
      await slider.evaluate((input) => {
        const form = input.closest('form')!;
        const positions = new Set<string>();
        const record = () => {
          const rect = input.getBoundingClientRect();
          positions.add([rect.top, rect.left, rect.width].join(','));
          input.dataset.positions = String(positions.size);
          if (
            !form.querySelector('figcaption')!.textContent ||
            form.querySelectorAll('svg > *').length !== 2 ||
            form.querySelector('button[type=submit]:disabled')
          )
            input.dataset.flicker = 'yes';
        };
        record();
        form.addEventListener('input', record);
      });
      const box = (await slider.boundingBox())!;
      const y = box.y + box.height / 2;
      await page.mouse.move(box.x + 7, y);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width - 1, y, { steps: 18 });
      await page.mouse.move(box.x + box.width * 0.4, y, { steps: 12 });
      await page.mouse.up();
      await expect(slider).toHaveAttribute('data-positions', '1', {
        timeout: 750,
      });
      expect(await slider.getAttribute('data-flicker')).toBeNull();
      await expect(dialog.locator('svg path')).toHaveAttribute('d', /C/);
      await button('Create contour').click();
      await expect(page.locator('.artwork path')).toHaveCount(1);
    });
  });
}

test('selecting four connected lines creates one inset and preserves all four lines', async ({
  page,
}) => {
  await page.goto('/');
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  await button('Lines').click();
  await button('Line').click();
  await page.mouse.move(220, 200);
  for (const [x, y] of [
    [450, 200],
    [450, 400],
    [220, 400],
    [220, 200],
  ]) {
    await page.mouse.down();
    await page.mouse.move(x, y);
    await page.mouse.up();
  }
  await expect(page.locator('.artwork line')).toHaveCount(4);
  await activateSelect(page);
  await page.mouse.move(180, 160);
  await page.mouse.down();
  await page.mouse.move(490, 440, { steps: 5 });
  await page.mouse.up();
  await expect(page.locator('.selection-object-outline')).toHaveCount(4);
  await expect(button('Contour')).toBeVisible();
  await button('Contour').click();
  const dialog = page.getByRole('dialog', { name: 'Contour' });
  await dialog.getByLabel('Inside').check();
  await dialog
    .getByRole('button', { name: 'Create contour', exact: true })
    .click();
  await expect(page.locator('.artwork path')).toHaveCount(1);
  await expect(page.locator('.artwork line')).toHaveCount(4);
});

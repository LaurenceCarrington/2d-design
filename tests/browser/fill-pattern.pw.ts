// Exercises the working pattern fill menu, clipped preview, persistence and replacement.
import { readFile } from 'node:fs/promises';
import { test, expect, type Page } from '@playwright/test';
import { installMockFileSystem, saveAndRead } from './file-system-helper';

/** Counts coloured screenshot pixels in an interior window, ignoring outlines and the grid. */
async function countOrange(page: Page, x: number, y: number, size: number) {
  const image = await page.screenshot();
  return page.evaluate(
    async ({ bytes, x, y, size }) => {
      const bitmap = await createImageBitmap(
        new Blob([new Uint8Array(bytes)], { type: 'image/png' }),
      );
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(bitmap, 0, 0);
      bitmap.close();
      const data = ctx.getImageData(x, y, size, size).data;
      let count = 0;
      for (let i = 0; i < data.length; i += 4)
        if (data[i] > data[i + 1] + 55 && data[i + 1] > data[i + 2] + 35)
          count++;
      return count;
    },
    { bytes: Array.from(image), x, y, size },
  );
}

test('fills a ring with a selectable repeating pattern, keeping the hole clear', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Not now', exact: true }).click();
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  for (const [x1, y1, x2, y2] of [
    [250, 150, 650, 550],
    [350, 250, 550, 450],
  ]) {
    await page.mouse.move(x1, y1);
    await page.mouse.down();
    await page.mouse.move(x2, y2);
    await page.mouse.up();
  }
  const trigger = page.getByRole('button', { name: 'Fill', exact: true });
  await trigger.click();
  await page.getByRole('button', { name: 'Fill Pattern', exact: true }).click();
  const panel = page.getByRole('region', { name: 'Fill Pattern', exact: true });
  await expect(panel).toBeVisible();
  const swatch = panel.getByRole('button', {
    name: 'Pattern colour',
    exact: true,
  });
  await expect(swatch).toHaveCSS('padding', '0px');
  const swatchBox = (await swatch.boundingBox())!;
  expect(
    await countOrange(
      page,
      Math.ceil(swatchBox.x) + 2,
      Math.floor(swatchBox.y + swatchBox.height / 2) - 1,
      2,
    ),
  ).toBe(4);
  await expect(trigger).toHaveAttribute('aria-pressed', 'true');
  await panel.getByLabel('Pattern', { exact: true }).selectOption('crosshatch');
  await panel.getByLabel('Spacing (mm)').fill('5');
  await panel.getByLabel('Angle (°)').fill('0');
  await panel.getByLabel('Line width (mm)').fill('1');
  await expect(panel.locator('pattern path')).toHaveAttribute(
    'd',
    'M0 2.5 H5 M2.5 0 V5',
  );
  await panel.getByRole('button', { name: 'Close Fill Pattern' }).click();
  await page.mouse.move(300, 200);
  await expect(page.locator('.fill-colour-preview path')).toHaveCount(2);
  await expect(page.locator('.grid-snap-indicator')).toBeHidden();
  await page.mouse.click(300, 200);
  const region = page.locator('.artwork [data-object-type="fill-region"]');
  await expect(region).toHaveCount(1);
  await expect(region).toHaveCSS('fill', /url\(/);
  await expect(page.locator('.artwork rect[data-has-fill]')).toHaveCount(0);
  await page.mouse.move(100, 100);
  const painted = await countOrange(page, 270, 170, 60);
  expect(painted).toBeGreaterThan(100);
  expect(painted).toBeLessThan(3500);
  expect(await countOrange(page, 420, 320, 60)).toBe(0);

  const saved = JSON.parse((await saveAndRead(page)).contents);
  expect(saved.version).toBe(28);
  expect(
    saved.objects.find((o: { type: string }) => o.type === 'fill-region').fill
      .pattern,
  ).toEqual({
    kind: 'crosshatch',
    spacing: 5,
    angle: 0,
    width: 1,
  });
  // SVG is a real vector hatch, not a browser-only paint definition.
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Export' });
  await dialog.getByRole('button', { name: /^Format:/ }).click();
  await dialog.getByRole('option', { name: 'SVG', exact: true }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    dialog.getByRole('button', { name: 'Export', exact: true }).click(),
  ]);
  const path = await download.path();
  if (!path) throw new Error('Missing SVG export');
  const svg = await readFile(path, 'utf8');
  expect(svg).toContain('stroke="#f97316"');
  const pixels = await page.evaluate(async (source) => {
    const url = URL.createObjectURL(
      new Blob([source], { type: 'image/svg+xml' }),
    );
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 410;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(image, 0, 0, 410, 410);
      const outside = ctx.getImageData(25, 25, 60, 60).data;
      const hole = ctx.getImageData(175, 175, 60, 60).data;
      return {
        coloured: Array.from(outside).some(
          (r, i) =>
            i % 4 === 0 && r > outside[i + 1] + 55 && outside[i + 3] > 0,
        ),
        hole: Array.from(hole).every((alpha, i) => i % 4 !== 3 || alpha === 0),
      };
    } finally {
      URL.revokeObjectURL(url);
    }
  }, svg);
  expect(pixels).toEqual({ coloured: true, hole: true });
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(region).toHaveCount(0);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(region).toHaveCSS('fill', /url\(/);

  // Solid and patterned fill use the same independently replaceable region.
  await trigger.click();
  await page.getByRole('button', { name: 'Fill colour', exact: true }).click();
  await page.getByRole('button', { name: 'Close Fill colour' }).click();
  await page.mouse.click(300, 200);
  await expect(region).toHaveCount(1);
  await expect(region).toHaveCSS('fill', 'rgb(249, 115, 22)');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(region).toHaveCSS('fill', /url\(/);
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Delete Fill', exact: true }).click();
  await page.mouse.click(300, 200);
  await expect(region).toHaveCount(0);
  await expect(page.locator('.artwork rect')).toHaveCount(2);
});

test('search opens the movable pattern panel and remembers its last valid settings', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Not now', exact: true }).click();
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByRole('combobox', { name: 'Search tools' }).fill('hatch');
  await page.getByRole('option', { name: 'Fill Pattern', exact: true }).click();
  const panel = page.getByRole('region', { name: 'Fill Pattern', exact: true });
  const handle = page.getByRole('group', { name: 'Move Fill Pattern panel' });
  await expect(handle).toBeFocused();
  await expect(panel.getByRole('status')).toBeHidden();
  await panel.getByLabel('Spacing (mm)').fill('7');
  await panel.getByLabel('Spacing (mm)').fill('0');
  await expect(panel.getByRole('status')).toContainText('Last valid pattern');
  await panel.getByRole('button', { name: 'Close Fill Pattern' }).click();
  await page.getByRole('button', { name: 'Fill', exact: true }).click();
  await page.getByRole('button', { name: 'Fill Pattern', exact: true }).click();
  await expect(panel.getByLabel('Spacing (mm)')).toHaveValue('7');
  await expect(panel.getByRole('status')).toBeHidden();
  const before = (await panel.boundingBox())!;
  await handle.press('Shift+ArrowLeft');
  expect((await panel.boundingBox())!.x).toBeCloseTo(before.x - 10, 0);
  await handle.press('Escape');
  await expect(panel).toBeHidden();
});

test('the swatch opens the shared colour picker and updates only the pattern settings', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Not now', exact: true }).click();
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(250, 180);
  await page.mouse.down();
  await page.mouse.move(500, 400);
  await page.mouse.up();
  const fill = page.getByRole('button', { name: 'Fill', exact: true });
  await fill.click();
  await page.getByRole('button', { name: 'Fill Pattern', exact: true }).click();
  const panel = page.getByRole('region', { name: 'Fill Pattern', exact: true });
  const swatch = panel.getByRole('button', {
    name: 'Pattern colour',
    exact: true,
  });
  const picker = page.getByRole('dialog', { name: 'Pattern colour picker' });
  await expect(panel.locator('input[type=color]')).toHaveCount(0);
  await swatch.click();
  await expect(picker).toBeVisible();
  await expect(swatch).toHaveAttribute('aria-expanded', 'true');
  await expect(
    picker.getByRole('slider', { name: 'Hue and saturation' }),
  ).toBeFocused();
  const hex = picker.getByLabel('Hex colour');
  await expect(hex).toHaveValue('#F97316');
  await hex.fill('#3366CC');
  await hex.press('Enter');
  await expect(swatch).toHaveCSS('background-color', 'rgb(51, 102, 204)');
  await expect(
    panel.locator('.fill-pattern-sample pattern path'),
  ).toHaveAttribute('stroke', '#3366cc');
  await picker.getByRole('slider', { name: 'Opacity' }).fill('40');
  await expect(panel.getByLabel('Pattern opacity')).toHaveValue('40');
  await expect(panel.locator('.fill-pattern-sample rect')).toHaveAttribute(
    'fill-opacity',
    '0.4',
  );
  await hex.press('Escape');
  await expect(picker).toBeHidden();
  await expect(panel).toBeVisible();
  await expect(swatch).toBeFocused();
  await panel.getByLabel('Pattern opacity').fill('75');
  await swatch.press('Enter');
  await expect(hex).toHaveValue('#3366CC');
  await expect(picker.getByRole('slider', { name: 'Opacity' })).toHaveValue(
    '75',
  );
  await picker.getByRole('button', { name: 'Close colour picker' }).click();
  await expect(picker).toBeHidden();
  await page.mouse.click(350, 250);
  await page.mouse.move(100, 100);
  await expect(
    page.locator('.artwork [data-object-type="fill-region"]'),
  ).toHaveCSS('fill-opacity', '0.75');
  await expect(page.locator('.workspace defs pattern path')).toHaveAttribute(
    'stroke',
    '#3366cc',
  );
  await swatch.click();
  await fill.click();
  await page.getByRole('button', { name: 'Fill colour', exact: true }).click();
  await expect(picker).toBeHidden();
  await expect(panel).toBeHidden();
  await expect(
    page
      .getByRole('region', { name: 'Fill colour', exact: true })
      .getByLabel('Hex colour'),
  ).toHaveValue('#F97316');
});

test('offers ten distinct patterns and applies a honeycomb fill with clear holes', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Not now', exact: true }).click();
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  for (const [x1, y1, x2, y2] of [
    [250, 150, 650, 550],
    [350, 250, 550, 450],
  ]) {
    await page.mouse.move(x1, y1);
    await page.mouse.down();
    await page.mouse.move(x2, y2);
    await page.mouse.up();
  }
  await page.getByRole('button', { name: 'Fill', exact: true }).click();
  await page.getByRole('button', { name: 'Fill Pattern', exact: true }).click();
  const panel = page.getByRole('region', { name: 'Fill Pattern', exact: true });
  const select = panel.getByRole('combobox', { name: 'Pattern', exact: true });
  await expect(select.locator('option')).toHaveText([
    'Hatch',
    'Crosshatch',
    'Dashed lines',
    'Staggered dashes',
    'Zigzag',
    'Brickwork',
    'Basket weave',
    'Honeycomb',
    'Diamonds',
    'Crosses',
  ]);
  await panel.getByLabel('Spacing (mm)').fill('5');
  await panel.getByLabel('Angle (°)').fill('0');
  await panel.getByLabel('Line width (mm)').fill('0.5');
  const paths = new Set<string>();
  for (const value of [
    'hatch',
    'crosshatch',
    'dashed',
    'staggered',
    'zigzag',
    'brick',
    'basket-weave',
    'honeycomb',
    'diamonds',
    'crosses',
  ]) {
    await select.selectOption(value);
    const path = await panel
      .locator('.fill-pattern-sample pattern path')
      .getAttribute('d');
    expect(path).toBeTruthy();
    paths.add(path!);
  }
  expect(paths.size).toBe(10);
  await select.selectOption('honeycomb');
  await expect(panel.locator('.fill-pattern-sample pattern')).toHaveAttribute(
    'width',
    '15',
  );
  await panel.getByRole('button', { name: 'Close Fill Pattern' }).click();
  await page.mouse.move(300, 200);
  await expect(page.locator('.fill-colour-preview path')).toHaveCount(2);
  await page.mouse.click(300, 200);
  await page.mouse.move(100, 100);
  const fill = page.locator('.artwork [data-object-type="fill-region"]');
  await expect(fill).toHaveCount(1);
  await expect(fill).toHaveCSS('fill', /url\(/);
  const painted = await countOrange(page, 270, 170, 60);
  expect(painted).toBeGreaterThan(0);
  expect(painted).toBeLessThan(3000);
  expect(await countOrange(page, 420, 320, 60)).toBe(0);
  const project = JSON.parse((await saveAndRead(page)).contents);
  expect(project.version).toBe(29);
  expect(
    project.objects.find((o: { type: string }) => o.type === 'fill-region').fill
      .pattern,
  ).toEqual({
    kind: 'honeycomb',
    spacing: 5,
    angle: 0,
    width: 0.5,
  });
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(fill).toHaveCount(0);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(fill).toHaveCSS('fill', /url\(/);
});

test('optional background has a separate picker and opacity and can be switched off', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  await button('Not now').click();
  await button('Shapes').click();
  await button('Rectangle').click();
  await page.mouse.move(220, 180);
  await page.mouse.down();
  await page.mouse.move(500, 400);
  await page.mouse.up();
  await button('Fill').click();
  await button('Fill Pattern').click();
  const panel = page.getByRole('region', { name: 'Fill Pattern' });
  const toggle = panel.getByRole('switch', { name: 'Background' });
  const background = button('Background colour');
  await expect(toggle).not.toBeChecked();
  await expect(background).toBeHidden();
  await toggle.check();
  await background.click();
  const picker = page.getByRole('dialog', { name: 'Background colour picker' });
  const hex = picker.getByLabel('Hex colour');
  await hex.fill('#3366CC');
  await hex.press('Enter');
  await picker.getByRole('slider', { name: 'Opacity' }).fill('60');
  await hex.press('Escape');
  await panel.getByLabel('Pattern opacity').fill('45');
  await panel.getByLabel('Spacing (mm)').fill('4');
  const paint = panel.locator('pattern rect');
  await expect(paint).toHaveAttribute('fill', '#3366cc');
  await expect(paint).toHaveAttribute('fill-opacity', '0.6');
  await expect(panel.locator('pattern path')).toHaveAttribute(
    'stroke-opacity',
    '0.45',
  );
  await toggle.uncheck();
  await expect(paint).toHaveCount(0);
  await toggle.check();
  await expect(paint).toHaveAttribute('fill', '#3366cc');
  await expect(background).toHaveCSS('padding', '0px');
  await button('Close Fill Pattern').click();
  await page.mouse.click(300, 250);
  await page.mouse.move(100, 100);
  await expect(page.locator('.workspace defs pattern rect')).toHaveAttribute(
    'fill',
    '#3366cc',
  );
  const saved = JSON.parse((await saveAndRead(page)).contents);
  expect(
    saved.objects.find((o: { type: string }) => o.type === 'fill-region').fill,
  ).toMatchObject({
    opacity: 0.45,
    pattern: { background: { color: '#3366cc', opacity: 0.6 } },
  });
});

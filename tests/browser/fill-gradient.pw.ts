// Exercises the gradient menu, shared colour pickers, exact region targeting and SVG export.
import { readFile } from 'node:fs/promises';
import { test, expect, type Page } from '@playwright/test';
import { installMockFileSystem, saveAndRead } from './file-system-helper';

/** Samples on-screen artwork colours at the requested screen coordinates. */
async function pixels(
  page: Page,
  points: readonly (readonly [number, number])[],
) {
  const image = await page.screenshot();
  return page.evaluate(
    async ({ bytes, points }) => {
      const bitmap = await createImageBitmap(
        new Blob([new Uint8Array(bytes)], { type: 'image/png' }),
      );
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(bitmap, 0, 0);
      bitmap.close();
      return points.map(([x, y]) =>
        Array.from(ctx.getImageData(x, y, 1, 1).data),
      );
    },
    { bytes: Array.from(image), points },
  );
}

test('applies a two-colour linear gradient, preserving holes and saving a true SVG gradient', async ({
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
  await page
    .getByRole('button', { name: 'Fill Gradient', exact: true })
    .click();
  const panel = page.getByRole('region', {
    name: 'Fill Gradient',
    exact: true,
  });
  await expect(panel).toBeVisible();
  await expect(trigger).toHaveAttribute('aria-pressed', 'true');
  for (const [label, color] of [
    ['Start colour', '#FF0000'],
    ['End colour', '#0000FF'],
  ]) {
    const swatch = panel.getByRole('button', { name: label, exact: true });
    await swatch.click();
    const picker = page.getByRole('dialog', {
      name: `${label} picker`,
      exact: true,
    });
    await expect(
      picker.getByRole('slider', { name: 'Hue and saturation' }),
    ).toBeFocused();
    const hex = picker.getByLabel('Hex colour');
    await hex.fill(color);
    await hex.press('Enter');
    await picker.getByRole('button', { name: 'Close colour picker' }).click();
    await expect(picker).toBeHidden();
  }
  const sample = panel.locator('.fill-gradient-sample');
  await expect(sample.locator('linearGradient stop')).toHaveCount(2);
  await expect(sample.locator('stop').first()).toHaveAttribute(
    'stop-color',
    '#ff0000',
  );
  await expect(sample.locator('stop').last()).toHaveAttribute(
    'stop-color',
    '#0000ff',
  );
  await panel.getByLabel('Gradient opacity').fill('75');
  await expect(sample.locator('rect')).toHaveAttribute('fill-opacity', '0.75');
  await panel.getByRole('button', { name: 'Close Fill Gradient' }).click();
  await page.mouse.move(300, 200);
  await expect(page.locator('.fill-colour-preview path')).toHaveCount(2);
  await expect(page.locator('.grid-snap-indicator')).toBeHidden();
  await page.mouse.click(300, 200);
  await page.mouse.move(100, 100);
  const fill = page.locator('.artwork [data-object-type="fill-region"]');
  await expect(fill).toHaveCount(1);
  await expect(fill).toHaveCSS('fill', /url\(/);
  await expect(fill).toHaveCSS('fill-opacity', '0.75');
  const [left, right, hole] = await pixels(page, [
    [300, 200],
    [600, 200],
    [450, 350],
  ]);
  expect(left[0]).toBeGreaterThan(left[2] + 100);
  expect(right[2]).toBeGreaterThan(right[0] + 100);
  expect(Math.abs(hole[0] - hole[2])).toBeLessThan(5);
  const saved = JSON.parse((await saveAndRead(page)).contents);
  expect(saved.version).toBe(30);
  expect(
    saved.objects.find((o: { type: string }) => o.type === 'fill-region').fill,
  ).toEqual({
    color: '#ff0000',
    opacity: 0.75,
    gradient: { kind: 'linear', angle: 0, endColor: '#0000ff' },
  });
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
  expect(svg).toContain('<linearGradient');
  const exported = await page.evaluate(async (source) => {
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
      return [
        [55, 55],
        [355, 55],
        [205, 205],
      ].map(([x, y]) => Array.from(ctx.getImageData(x, y, 1, 1).data));
    } finally {
      URL.revokeObjectURL(url);
    }
  }, svg);
  expect(exported[0][0]).toBeGreaterThan(exported[0][2] + 100);
  expect(exported[1][2]).toBeGreaterThan(exported[1][0] + 100);
  expect(exported[2][3]).toBe(0);

  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(fill).toHaveCount(0);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(fill).toHaveCount(1);
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Delete Fill', exact: true }).click();
  await page.mouse.click(300, 200);
  await expect(fill).toHaveCount(0);
  await expect(page.locator('.artwork rect')).toHaveCount(2);
});

test('finds radial gradients in Search and replaces the same independent fill', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Not now', exact: true }).click();
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(250, 200);
  await page.mouse.down();
  await page.mouse.move(650, 500);
  await page.mouse.up();
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByRole('combobox', { name: 'Search tools' }).fill('radial');
  await page
    .getByRole('option', { name: 'Fill Gradient', exact: true })
    .click();
  const panel = page.getByRole('region', {
    name: 'Fill Gradient',
    exact: true,
  });
  const select = panel.getByRole('combobox', { name: 'Gradient type' });
  const angle = panel.getByLabel('Gradient angle (°)');
  await expect(panel.getByRole('status')).toBeHidden();
  await angle.fill('360');
  await expect(panel.getByRole('status')).toContainText('Last valid gradient');
  await angle.fill('90');
  await expect(panel.getByRole('status')).toBeHidden();
  await select.selectOption('radial');
  await expect(angle).toBeDisabled();
  await expect(
    panel.locator('.fill-gradient-sample radialGradient'),
  ).toHaveCount(1);
  await panel.getByRole('button', { name: 'Close Fill Gradient' }).click();
  await page.mouse.click(450, 350);
  await page.mouse.move(100, 100);
  const fill = page.locator('.artwork [data-object-type="fill-region"]');
  await expect(fill).toHaveCount(1);
  const [center, edge] = await pixels(page, [
    [450, 350],
    [640, 350],
  ]);
  expect(center[0]).toBeGreaterThan(center[2] + 100);
  expect(edge[2]).toBeGreaterThan(edge[0] + 100);
  await page.getByRole('button', { name: 'Fill', exact: true }).click();
  await page
    .getByRole('button', { name: 'Fill Gradient', exact: true })
    .click();
  await expect(select).toHaveValue('radial');
  await select.selectOption('linear');
  await expect(angle).toHaveValue('90');
  await expect(angle).toBeEnabled();
  await panel.getByRole('button', { name: 'Close Fill Gradient' }).click();
  await page.mouse.click(450, 350);
  await page.mouse.move(100, 100);
  await expect(fill).toHaveCount(1);
  await expect(page.locator('.workspace defs linearGradient')).toHaveCount(1);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.locator('.workspace defs radialGradient')).toHaveCount(1);
});

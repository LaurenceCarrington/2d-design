// Checks responsive editor surfaces, shared dropdowns, and compact hit targets.
import { expect, test, type Page } from '@playwright/test';

/** Returns whether two visible rectangles intersect. */
function overlaps(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
): boolean {
  return (
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height
  );
}

/** Opens the 3D dialog with an empty document. */
async function openPreview(page: Page) {
  await page.getByRole('button', { name: '3D Visualiser' }).click();
  const dialog = page.getByRole('dialog', { name: '3D visualiser' });
  await expect(dialog.locator('.preview-3d-canvas')).toBeVisible({
    timeout: 20000,
  });
  return dialog;
}

for (const [width, height] of [
  [720, 450],
  [360, 300],
  [360, 450],
  [375, 667],
] as const) {
  test(`keeps controls reachable and the 3D message clear at ${width} × ${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    const file = page.getByRole('button', { name: 'File', exact: true });
    const select = page.getByRole('button', { name: 'Select', exact: true });
    const deleteButton = page.getByRole('button', {
      name: 'Delete',
      exact: true,
    });
    expect(
      overlaps((await file.boundingBox())!, (await select.boundingBox())!),
    ).toBe(false);
    expect((await select.boundingBox())!.height).toBe(40);
    const documentButton = page.getByRole('button', {
      name: 'Current document: Untitled 1',
    });
    expect(
      overlaps(
        (await documentButton.boundingBox())!,
        (await select.boundingBox())!,
      ),
    ).toBe(false);
    await deleteButton.scrollIntoViewIfNeeded();
    const deleteBox = await deleteButton.boundingBox();
    expect(deleteBox!.height).toBe(40);
    const status = await page.locator('.canvas-tool-status').boundingBox();
    expect(overlaps(deleteBox!, status!)).toBe(false);
    await deleteButton.click();
    await expect(
      page.getByRole('region', { name: 'Delete menu' }),
    ).toBeVisible();
    await page.keyboard.press('Escape');
    await select.scrollIntoViewIfNeeded();
    await select.click();
    await expect(page.locator('.canvas-tool-name')).toHaveText('Select');
    await expect
      .poll(() =>
        page
          .locator('.canvas-tool-name')
          .evaluate((element) => element.scrollWidth <= element.clientWidth),
      )
      .toBe(true);
    const zoomOut = await page
      .getByRole('button', { name: 'Zoom out' })
      .boundingBox();
    const zoomIn = await page
      .getByRole('button', { name: 'Zoom in' })
      .boundingBox();
    const zoomValue = page.locator('.canvas-zoom-value');
    await page.mouse.click(zoomOut!.x - 10, zoomOut!.y + zoomOut!.height / 2);
    await expect(zoomValue).toHaveText('80%');
    await page.mouse.click(
      zoomIn!.x + zoomIn!.width + 10,
      zoomIn!.y + zoomIn!.height / 2,
    );
    await expect(zoomValue).toHaveText('100%');
    const dialog = await openPreview(page);
    const message = await dialog
      .locator('.preview-3d-message')
      .evaluate((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        const rect = range.getBoundingClientRect();
        return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
      });
    const panels = await dialog.locator('.preview-side-panels').boundingBox();
    expect(overlaps(message, panels!)).toBe(false);
    await page.keyboard.press('Escape');
  });
}

test('retains active menu feedback and a single-line arc label at normal text size', async ({
  page,
}) => {
  await page.goto('/');
  const file = page.getByRole('button', { name: 'File', exact: true });
  await file.click();
  await page.mouse.move(500, 100);
  await expect(file).toHaveAttribute('aria-expanded', 'true');
  await expect(file).toHaveCSS('background-color', 'rgb(51, 51, 51)');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Arcs', exact: true }).click();
  const rows = page
    .getByRole('region', { name: 'Arcs menu' })
    .getByRole('button');
  await expect(rows).toHaveCount(3);
  const boxes = await Promise.all(
    (await rows.all()).map((row) => row.boundingBox()),
  );
  expect(boxes.map((box) => box!.height)).toEqual([36, 36, 36]);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Lines', exact: true }).click();
  const line = page
    .getByRole('region', { name: 'Lines menu' })
    .getByRole('button', { name: 'Line', exact: true })
    .locator('svg');
  const lineMarkup = await line.innerHTML();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const deletion = page
    .getByRole('region', { name: 'Delete menu' })
    .getByRole('button', { name: 'Line Delete' })
    .locator('svg');
  await expect(deletion).toHaveAttribute('viewBox', '0 0 256 256');
  expect(await deletion.innerHTML()).not.toBe(lineMarkup);
});

test('tool popouts share a viewport-constrained width in every document', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 450 });
  await page.goto('/');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '32px';
  });
  const widths: number[] = [];
  for (const name of ['Shapes', 'Lines', 'Arcs', 'Delete']) {
    const button = page.getByRole('button', { name, exact: true });
    await button.scrollIntoViewIfNeeded();
    await button.click();
    const box = (await page
      .getByRole('region', { name: `${name} menu` })
      .boundingBox())!;
    widths.push(box.width);
    expect(box.x).toBeGreaterThanOrEqual(12);
    expect(box.x + box.width).toBeLessThanOrEqual(308);
    await page.keyboard.press('Escape');
  }
  expect(widths.every((width) => width === widths[0])).toBe(true);
});

test('fits arc menus and 3D material text at doubled root text size', async ({
  page,
}) => {
  await page.setViewportSize({ width: 720, height: 450 });
  await page.goto('/');
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '32px';
  });
  await page.getByRole('button', { name: 'Arcs', exact: true }).click();
  const menu = page.getByRole('region', { name: 'Arcs menu' });
  const box = await menu.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(720);
  await expect
    .poll(() =>
      menu.evaluate((element) => element.scrollWidth <= element.clientWidth),
    )
    .toBe(true);
  await page.keyboard.press('Escape');
  const dialog = await openPreview(page);
  const materials = dialog.getByRole('region', { name: 'Preview materials' });
  const materialSettings = dialog.getByRole('region', {
    name: 'Material settings',
  });
  const properties = dialog.getByRole('region', {
    name: '3D preview properties',
  });
  for (const panel of [materials, materialSettings, properties])
    await expect
      .poll(() =>
        panel.evaluate((element) => element.scrollWidth <= element.clientWidth),
      )
      .toBe(true);
  for (const item of await dialog
    .locator(
      '.preview-material-tab, .preview-material-slider > span, .preview-material-slider > output',
    )
    .all())
    await expect
      .poll(() =>
        item.evaluate((element) => element.scrollWidth <= element.clientWidth),
      )
      .toBe(true);
  const message = await dialog
    .locator('.preview-3d-message')
    .evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const rect = range.getBoundingClientRect();
      return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
    });
  const bounds = (await dialog.boundingBox())!;
  expect(message.y).toBeGreaterThanOrEqual(bounds.y);
  expect(message.y + message.height).toBeLessThanOrEqual(
    bounds.y + bounds.height,
  );
  expect(
    overlaps(
      message,
      (await dialog.locator('.preview-side-panels').boundingBox())!,
    ),
  ).toBe(false);
});

test('keeps Settings navigation readable with doubled text in a narrow window', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 450 });
  await page.goto('/');
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '32px';
  });
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  for (const label of [
    settings.getByRole('heading', { name: 'Preferences' }),
    settings.getByRole('button', { name: 'Grid', exact: true }),
    settings.getByRole('button', { name: 'Snapping', exact: true }),
  ]) {
    await expect
      .poll(() =>
        label.evaluate((element) => element.scrollWidth <= element.clientWidth),
      )
      .toBe(true);
  }
  await settings.getByRole('button', { name: 'Snapping', exact: true }).click();
  await expect(
    settings.getByRole('checkbox', { name: 'Snap to grid' }),
  ).toBeVisible();
});

test('uses the shared format dropdown with keyboard navigation and Escape', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Export' });
  const format = dialog.getByRole('button', { name: /^Format:/ });
  await format.focus();
  await page.keyboard.press('ArrowDown');
  const menu = dialog.getByRole('listbox', { name: 'Format options' });
  await expect(menu).toBeVisible();
  await expect(dialog.getByRole('option', { name: 'SVG' })).toBeFocused();
  const anchor = await format.boundingBox();
  const popup = await menu.boundingBox();
  expect(popup!.width).toBeCloseTo(anchor!.width, 1);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(format).toHaveText('DXF');
  await expect(format).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(dialog).toBeVisible();
  await expect(format).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Tab');
  await expect(menu).toBeHidden();
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
});

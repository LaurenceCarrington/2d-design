// Exercises direct multiline canvas text and its persisted vector contours.
import { expect, test } from '@playwright/test';
import { installMockFileSystem, saveAndRead } from './file-system-helper';

test('types multiline text on canvas and saves its exact outlines', async ({
  page,
}) => {
  await installMockFileSystem(page, false);
  await page.goto('/');
  await page.getByRole('button', { name: 'Text', exact: true }).click();
  await page.mouse.click(300, 250);
  const input = page.getByRole('textbox', { name: 'Canvas text' });
  await expect(input).toBeFocused();
  await input.fill('Hello world');
  await input.press('Shift+Enter');
  await expect(input).toHaveValue('Hello world\n');
  await expect(
    page.getByRole('button', { name: 'Text', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await input.pressSequentially('2D Design');
  await input.press('Enter');
  await expect(input).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Select', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(
    page.getByRole('button', { name: 'Text', exact: true }),
  ).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('group', { name: 'Selection bar' })).toHaveCount(
    0,
  );
  const text = page.locator('.artwork [data-object-type="text"]');
  await expect(text).toHaveCount(1);
  await expect(text).toHaveAttribute('d', /C/);
  await expect(text).toHaveCSS('fill', 'rgb(48, 48, 48)');
  await expect(text).toHaveCSS('stroke', 'none');
  const { contents } = await saveAndRead(page);
  const project = JSON.parse(contents);
  expect(project.version).toBe(13);
  expect(project.objects[0].fontId).toBe('lato');
  expect(project.objects[0].text).toBe('Hello world\n2D Design');
  expect(project.objects[0].contours.length).toBeGreaterThan(5);
  await page.getByRole('button', { name: 'File' }).click();
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Open', exact: true }).click(),
  ]);
  await chooser.setFiles({
    name: 'text.json',
    mimeType: 'application/json',
    buffer: Buffer.from(contents),
  });
  await expect(
    page.locator(
      '.document-editor:not([hidden]) .artwork [data-object-type="text"]',
    ),
  ).toHaveCount(1);
  await expect(
    page.locator(
      '.document-editor:not([hidden]) .artwork [data-object-type="text"]',
    ),
  ).toHaveCSS('fill', 'rgb(48, 48, 48)');
});

test('edits an existing text object and preserves its identity and undo history', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Text', exact: true }).click();
  await page.mouse.click(300, 250);
  let input = page.getByRole('textbox', { name: 'Canvas text' });
  await input.fill('Hello');
  await input.press('Enter');
  const shape = page.locator('.artwork [data-object-type="text"]');
  const id = await shape.getAttribute('data-object-id');
  const point = await shape.evaluate((element) => {
    const path = element as SVGPathElement;
    const p = path.getPointAtLength(0);
    const m = path.getScreenCTM()!;
    return { x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f };
  });
  await page.getByRole('button', { name: 'Text', exact: true }).click();
  await page.mouse.click(point.x, point.y);
  input = page.getByRole('textbox', { name: 'Canvas text' });
  await expect(input).toHaveValue('Hello');
  await input.fill('Hello again');
  await input.press('ControlOrMeta+Enter');
  await expect(shape).toHaveAttribute('data-object-id', id!);
  const saved = JSON.parse((await saveAndRead(page)).contents);
  expect(saved.objects[0].text).toBe('Hello again');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  const undone = JSON.parse((await saveAndRead(page)).contents);
  expect(undone.objects[0].text).toBe('Hello');
});

test('cancels a draft and reports unsupported characters without losing it', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Text', exact: true }).click();
  await page.mouse.click(300, 250);
  const input = page.getByRole('textbox', { name: 'Canvas text' });
  await input.fill('Hello 🐸');
  await input.press('ControlOrMeta+Enter');
  await expect(
    page.getByRole('status').filter({ hasText: 'does not support' }),
  ).toBeVisible();
  await expect(input).toHaveValue('Hello 🐸');
  await expect(
    page.getByRole('button', { name: 'Text', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await input.press('Escape');
  await expect(input).toHaveCount(0);
  await expect(page.locator('.artwork [data-object-type="text"]')).toHaveCount(
    0,
  );
});

test('editing resized and rotated text keeps existing glyphs in place', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Text', exact: true }).click();
  await page.mouse.click(300, 250);
  const input = page.getByRole('textbox', { name: 'Canvas text' });
  await input.fill('Hello');
  await input.press('ControlOrMeta+Enter');
  const shape = page.locator('.artwork [data-object-type="text"]');
  /** Finds a precise screen-space point on the first glyph outline. */
  const start = async () =>
    shape.evaluate((element) => {
      const path = element as SVGPathElement;
      const p = path.getPointAtLength(0);
      const m = path.getScreenCTM()!;
      return { x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f };
    });
  await page.getByRole('button', { name: 'Select', exact: true }).click();
  await page
    .getByRole('region', { name: 'Select menu' })
    .getByRole('button', { name: 'Select', exact: true })
    .click();
  let point = await start();
  await page.mouse.click(point.x, point.y);
  await page.getByRole('button', { name: 'Properties', exact: true }).click();
  const panel = page.getByRole('region', { name: 'Properties menu' });
  await panel.getByLabel('Width', { exact: true }).fill('20');
  await panel.getByLabel('Width', { exact: true }).blur();
  await panel.getByLabel('Rotation', { exact: true }).fill('37');
  await panel.getByLabel('Rotation', { exact: true }).blur();
  await page.getByRole('button', { name: 'Properties', exact: true }).click();
  await page.getByRole('button', { name: 'Text', exact: true }).click();
  point = await start();
  await page.mouse.click(point.x, point.y);
  await expect(input).toHaveValue('Hello');
  await input.fill('Hello again');
  await input.press('ControlOrMeta+Enter');
  const after = await start();
  // Browser SVG screen matrices use float precision; this is far below one pixel.
  expect(after.x).toBeCloseTo(point.x, 3);
  expect(after.y).toBeCloseTo(point.y, 3);
});

test('copies and pastes text as an editable text object', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.getByRole('button', { name: 'Text', exact: true }).click();
  await page.mouse.click(300, 250);
  const input = page.getByRole('textbox', { name: 'Canvas text' });
  await input.fill('ABC');
  await input.press('ControlOrMeta+Enter');
  const shape = page.locator('.artwork [data-object-type="text"]').first();
  const point = await shape.evaluate((element) => {
    const path = element as SVGPathElement;
    const p = path.getPointAtLength(0);
    const m = path.getScreenCTM()!;
    return { x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f };
  });
  await page.getByRole('button', { name: 'Select', exact: true }).click();
  await page
    .getByRole('region', { name: 'Select menu' })
    .getByRole('button', { name: 'Select', exact: true })
    .click();
  await page.mouse.click(point.x, point.y);
  await page.keyboard.press('ControlOrMeta+c');
  await page.keyboard.press('ControlOrMeta+v');
  await expect(page.locator('.artwork [data-object-type="text"]')).toHaveCount(
    2,
  );
});

test('exports text outlines in SVG, DXF and PDF', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Text', exact: true }).click();
  await page.mouse.click(300, 250);
  const input = page.getByRole('textbox', { name: 'Canvas text' });
  await input.fill('O');
  await input.press('ControlOrMeta+Enter');
  for (const format of ['SVG', 'DXF', 'PDF'] as const) {
    await page.getByRole('button', { name: 'File', exact: true }).click();
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Export' });
    await dialog.getByRole('button', { name: /^Format:/ }).click();
    await dialog.getByRole('option', { name: format, exact: true }).click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      dialog.getByRole('button', { name: 'Export', exact: true }).click(),
    ]);
    expect(download.suggestedFilename().toLowerCase()).toMatch(
      new RegExp(`\\.${format.toLowerCase()}$`),
    );
    expect(await download.failure()).toBeNull();
  }
});

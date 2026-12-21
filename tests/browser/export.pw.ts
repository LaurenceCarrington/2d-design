// Exercises real SVG, DXF and PNG downloads from the export dialog.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { openDocuments } from './project-list-helper';
import { activateSelect } from './select-tool-helper';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';

/** Draws a rectangle using screen coordinates at the default viewport. */
async function rectangle(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(380, 310);
  await page.mouse.up();
}
/** Opens File → Export and returns the modal dialog. */
async function exportDialog(page: Page) {
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Export' });
  await expect(dialog).toBeVisible();
  return dialog;
}
/** Selects an artwork format through the shared editor dropdown. */
async function selectFormat(dialog: Locator, label: string): Promise<void> {
  await dialog.getByRole('button', { name: /^Format:/ }).click();
  await dialog.getByRole('option', { name: label, exact: true }).click();
}
/** Downloads one export and returns its exact bytes. */
async function download(
  page: Page,
  format: 'SVG' | 'DXF' | 'PDF' | 'PNG',
  dpi?: number,
) {
  const dialog = await exportDialog(page);
  await selectFormat(dialog, format);
  if (dpi !== undefined)
    await dialog.getByLabel('Resolution (DPI)').fill(String(dpi));
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    dialog.getByRole('button', { name: 'Export', exact: true }).click(),
  ]);
  const path = await file.path();
  if (!path) throw new Error('The export download has no local file');
  return { filename: file.suggestedFilename(), bytes: await readFile(path) };
}

test('exports a physical-size vector PDF from visible artwork', async ({
  page,
}) => {
  await page.goto('/');
  await rectangle(page);
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Ellipse', exact: true }).click();
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(380, 310);
  await page.mouse.up();
  const file = await download(page, 'PDF');
  expect(file.filename).toBe('Untitled 1.pdf');
  const pdf = await PDFDocument.load(file.bytes, {
    throwOnInvalidObject: true,
  });
  expect(pdf.getPageCount()).toBe(1);
  const { width, height } = pdf.getPage(0).getSize();
  expect((width * 25.4) / 72).toBeCloseTo(9, 10);
  expect((height * 25.4) / 72).toBeCloseTo(7, 10);
  const text = file.bytes.toString('ascii');
  expect(text).toMatch(/ c\n/);
  expect(text).toMatch(/ l\n/);
  expect(text).not.toContain('/Subtype /Image');
});

test('exports visible vector artwork as physical-size SVG and millimetre DXF', async ({
  page,
}) => {
  await page.goto('/');
  await rectangle(page);
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await page.getByRole('button', { name: 'Lock Layer 1', exact: true }).click();
  await page.getByRole('button', { name: 'Add layer' }).click();
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await page.mouse.move(600, 400);
  await page.mouse.down();
  await page.mouse.move(650, 450);
  await page.mouse.up();
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await page.getByRole('button', { name: 'Hide Layer 2' }).click();
  const svg = await download(page, 'SVG');
  expect(svg.filename).toBe('Untitled 1.svg');
  const source = svg.bytes.toString('utf8');
  expect(source).toContain('width="9mm" height="7mm" viewBox="29.5 24.5 9 7"');
  expect(source).toContain('data-layer="Layer 1"');
  expect(source).not.toContain('Layer 2');
  expect(source).not.toMatch(/selection|workspace|grid/);
  const parsed = await page.evaluate((text) => {
    const xml = new DOMParser().parseFromString(text, 'image/svg+xml');
    return {
      error: !!xml.querySelector('parsererror'),
      rects: xml.querySelectorAll('rect').length,
    };
  }, source);
  expect(parsed).toEqual({ error: false, rects: 1 });
  const dxf = await download(page, 'DXF');
  expect(dxf.filename).toBe('Untitled 1.dxf');
  const dxfText = dxf.bytes.toString('utf8');
  expect(dxfText).toContain('$INSUNITS\n70\n4\n');
  expect(dxfText).toContain('LWPOLYLINE');
  expect(dxfText).toContain('Layer 1');
  expect(dxfText).not.toContain('Layer 2');
});

test('exports a transparent PNG with requested pixel dimensions and physical DPI', async ({
  page,
}) => {
  await page.goto('/');
  await rectangle(page);
  await activateSelect(page);
  await page.mouse.click(340, 250);
  await expect(page.locator('.selection-overlay')).toBeVisible();
  const file = await download(page, 'PNG', 96);
  expect(file.filename).toBe('Untitled 1.png');
  expect(file.bytes.subarray(0, 8)).toEqual(
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  );
  expect(file.bytes.readUInt32BE(16)).toBe(Math.ceil((9 * 96) / 25.4));
  expect(file.bytes.readUInt32BE(20)).toBe(Math.ceil((7 * 96) / 25.4));
  const density = file.bytes.indexOf(Buffer.from('pHYs'));
  expect(density).toBeGreaterThan(0);
  expect(file.bytes.readUInt32BE(density + 4)).toBe(Math.round(96 / 0.0254));
  expect(file.bytes[density + 12]).toBe(1);
  const pixels = await page.evaluate(async (base64) => {
    const data = Uint8Array.from(atob(base64), (value) => value.charCodeAt(0));
    const image = await createImageBitmap(
      new Blob([data], { type: 'image/png' }),
    );
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const rgba = context.getImageData(0, 0, image.width, image.height).data;
    return {
      backgroundAlpha: rgba[3],
      hasArtwork: rgba.some((value, index) => index % 4 === 3 && value > 0),
      hasColour: rgba.some((value, index) => index % 4 !== 3 && value > 0),
    };
  }, file.bytes.toString('base64'));
  expect(pixels).toEqual({
    backgroundAlpha: 0,
    hasArtwork: true,
    hasColour: false,
  });
});

test('reports oversized PNGs without modifying the document', async ({
  page,
}) => {
  await page.goto('/');
  await rectangle(page);
  await activateSelect(page);
  await page.mouse.click(340, 250);
  await page.getByRole('button', { name: 'Properties', exact: true }).click();
  await page.getByLabel('Width', { exact: true }).fill('500');
  await page.getByLabel('Width', { exact: true }).blur();
  const original = await page.locator('.artwork rect').getAttribute('x');
  const dialog = await exportDialog(page);
  await selectFormat(dialog, 'PNG');
  await dialog.getByLabel('Resolution (DPI)').fill('2400');
  await dialog.getByRole('button', { name: 'Export', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('PNG is too large');
  await expect(page.locator('.artwork rect')).toHaveAttribute('x', original!);
});

test('reports empty artwork and dismisses export with Escape', async ({
  page,
}) => {
  await page.goto('/');
  const dialog = await exportDialog(page);
  await expect(dialog.getByLabel('File name')).toBeFocused();
  await dialog.getByRole('button', { name: 'Export', exact: true }).click();
  await expect(dialog.getByRole('alert')).toHaveText(
    'There is no visible artwork to export.',
  );
  await dialog.getByLabel('File name').focus();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole('button', { name: 'File', exact: true }),
  ).toBeFocused();
});

test('exports the active document independently of other open documents', async ({
  page,
}) => {
  await page.goto('/');
  await rectangle(page);
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(500, 350);
  await page.mouse.down();
  await page.mouse.move(540, 380);
  await page.mouse.up();
  const second = await download(page, 'SVG');
  expect(second.filename).toBe('Untitled 2.svg');
  expect(second.bytes.toString('utf8')).toContain('viewBox="49.5 34.5 5 4"');
  expect(second.bytes.toString('utf8')).not.toContain('x="300"');
  const projects = await openDocuments(page);
  await projects
    .getByRole('button', { name: 'Untitled 1', exact: true })
    .click();
  const first = await download(page, 'SVG');
  expect(first.filename).toBe('Untitled 1.svg');
  expect(first.bytes.toString('utf8')).toContain('viewBox="29.5 24.5 9 7"');
});

test('shows export information on hover and keyboard focus', async ({
  page,
}) => {
  await page.goto('/');
  await page.setViewportSize({ width: 280, height: 600 });
  const dialog = await exportDialog(page);
  const info = dialog.getByRole('button', { name: 'Export details' });
  const tooltip = dialog.locator('[role="tooltip"]');
  await expect(tooltip).toBeHidden();
  await expect(info).toHaveAttribute(
    'aria-describedby',
    (await tooltip.getAttribute('id')) as string,
  );
  await info.hover();
  await expect(tooltip).toBeVisible();
  // Check each current export guarantee independently of sentence layout.
  for (const detail of [
    'Visible layers only',
    'SVG, PDF and transparent PNG show line styles',
    'at least a 0.5 mm margin',
    'PDF curves are approximated within 0.01 mm',
    'DXF uses continuous geometry in millimetres with the CAD Y axis',
  ])
    await expect(tooltip).toContainText(detail);
  const menuBox = await dialog.boundingBox(),
    tipBox = await tooltip.boundingBox(),
    iconBox = await info.boundingBox();
  expect(tipBox!.x).toBeGreaterThanOrEqual(menuBox!.x);
  expect(tipBox!.x + tipBox!.width).toBeLessThanOrEqual(
    menuBox!.x + menuBox!.width,
  );
  expect(iconBox!.x + iconBox!.width).toBeGreaterThan(
    menuBox!.x + menuBox!.width - 24,
  );
  await tooltip.hover();
  await expect(tooltip).toBeVisible();
  await page.mouse.move(0, 0);
  await expect(tooltip).toBeHidden();
  await info.focus();
  await expect(tooltip).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(dialog.getByLabel('File name')).toBeFocused();
  await expect(tooltip).toBeHidden();
});

test('a visible work area never crops or adds paths to the SVG export', async ({
  page,
}) => {
  await page.goto('/');
  await rectangle(page);
  const original = await download(page, 'SVG');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await dialog.getByRole('button', { name: 'Guides', exact: true }).click();
  await dialog.getByLabel('Width (mm)').fill('32');
  await dialog.getByLabel('Show work area').check();
  await dialog.getByRole('button', { name: 'Close settings' }).click();
  await expect(page.locator('.work-area-guide rect')).toHaveAttribute(
    'width',
    '32',
  );
  const guided = await download(page, 'SVG');
  expect(guided.bytes).toEqual(original.bytes);
});

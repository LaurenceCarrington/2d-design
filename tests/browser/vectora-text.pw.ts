// Verifies font choices, exact text conversion and undo in the floating selection menu.
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import opentype from 'opentype.js';
import paper from 'paper';
import { createDocument } from '../../src/document/document';
import { outlineText } from '../../src/geometry/text-outline';
import { textStrokes } from '../../src/geometry/text-strokes';
import { serializeProject } from '../../src/io/project-json';
import { installMockFileSystem, saveAndRead } from './file-system-helper';

/** Returns a screen point on a rendered text outline. */
async function pointOnText(page: Page) {
  return page
    .locator('.artwork [data-object-type="text"]')
    .first()
    .evaluate((element) => {
      const path = element as SVGPathElement;
      const point = path.getPointAtLength(0),
        matrix = path.getScreenCTM()!;
      return {
        x: matrix.a * point.x + matrix.c * point.y + matrix.e,
        y: matrix.b * point.x + matrix.d * point.y + matrix.f,
      };
    });
}
/** Creates text and selects it through its outline. */
async function selectText(page: Page, text: string) {
  await page.getByRole('button', { name: 'Text', exact: true }).click();
  await page.mouse.click(300, 250);
  const input = page.getByRole('textbox', { name: 'Canvas text' });
  await input.fill(text);
  await input.press('ControlOrMeta+Enter');
  await page.getByRole('button', { name: 'Select', exact: true }).click();
  await page
    .getByRole('region', { name: 'Select menu' })
    .getByRole('button', { name: 'Select', exact: true })
    .click();
  const point = await pointOnText(page);
  await page.mouse.click(point.x, point.y);
  await expect(
    page.getByRole('group', { name: 'Selection bar' }),
  ).toBeVisible();
}

/** Opens previously saved single-line text and selects it without changing its font. */
async function openLegacyText(page: Page) {
  const bytes = readFileSync('public/fonts/HersheySans1-Display.ttf');
  const face = opentype.parse(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  );
  const source = JSON.parse(
    readFileSync('public/fonts/HersheySans1.json', 'utf8'),
  );
  const outline = outlineText(face, 'ABC', 30, 25, 10)!;
  const strokes = textStrokes(face, source, paper, 'ABC', 30, 25, 10);
  const doc = createDocument();
  doc.addText(outline.bounds, 'ABC', 10, outline.contours, 'hershey', strokes);
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Open', exact: true }).click(),
  ]);
  await chooser.setFiles({
    name: 'old-text.json',
    mimeType: 'application/json',
    buffer: Buffer.from(serializeProject(doc, 'Old text')),
  });
  await expect(page.getByRole('region', { name: 'Old text' })).toBeVisible();
  await page.getByRole('button', { name: 'Select', exact: true }).click();
  await page
    .getByRole('region', { name: 'Select menu' })
    .getByRole('button', { name: 'Select', exact: true })
    .click();
  const point = await pointOnText(page);
  await page.mouse.click(point.x, point.y);
  await expect(
    page.getByRole('group', { name: 'Selection bar' }),
  ).toBeVisible();
}

test('converts a letter to separate paths in one undoable edit', async ({
  page,
}) => {
  await page.goto('/');
  await selectText(page, 'O');
  const text = page.locator('.artwork [data-object-type="text"]');
  await expect(text).toHaveCSS('fill', 'rgb(59, 130, 246)');
  await expect(text).toHaveCSS('stroke', 'none');
  const originalId = await text.getAttribute('data-object-id');
  const bar = page.getByRole('group', { name: 'Selection bar' });
  await bar.getByRole('button', { name: 'Convert to path' }).click();
  await expect(text).toHaveCount(0);
  await expect(page.locator('.artwork [data-object-type="path"]')).toHaveCount(
    2,
  );
  await expect(
    page.locator('.artwork [data-object-type="path"]').first(),
  ).toHaveCSS('fill', 'none');
  await expect(
    bar.getByRole('button', { name: 'Convert to path' }),
  ).toHaveCount(0);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(text).toHaveAttribute('data-object-id', originalId!);
  await expect(text).toHaveCSS('fill', 'rgb(48, 48, 48)');
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect(page.locator('.artwork [data-object-type="path"]')).toHaveCount(
    2,
  );
});

test('retains and converts existing single-line text', async ({ page }) => {
  await installMockFileSystem(page, false);
  await page.goto('/');
  await openLegacyText(page);
  const bar = page.getByRole('group', { name: 'Selection bar' });
  await expect(
    bar.getByRole('button', { name: 'Font: Hershey Sans 1-stroke' }),
  ).toBeVisible();
  await bar.getByLabel('Font size (mm)').fill('12');
  await bar.getByLabel('Font size (mm)').blur();
  await expect
    .poll(
      async () =>
        (
          await page
            .locator('.artwork [data-object-type="text"]')
            .getAttribute('d')
        )?.length,
    )
    .toBeGreaterThan(0);
  const project = JSON.parse((await saveAndRead(page)).contents);
  expect(project.objects[0].fontId).toBe('hershey');
  expect(project.objects[0].fontSize).toBe(12);
  expect(
    project.objects[0].strokePaths.some(
      (path: { closed: boolean }) => !path.closed,
    ),
  ).toBe(true);
  await page
    .getByRole('group', { name: 'Selection bar' })
    .getByRole('button', { name: 'Convert to path' })
    .click();
  const converted = JSON.parse((await saveAndRead(page)).contents);
  expect(
    converted.objects.every(
      (object: { type: string; closed: boolean }) =>
        object.type === 'path' && !object.closed,
    ),
  ).toBe(true);
});

test('offers bundled fonts and preserves font changes through save and undo', async ({
  page,
}) => {
  await installMockFileSystem(page, false);
  await page.goto('/');
  await openLegacyText(page);
  const bar = page.getByRole('group', { name: 'Selection bar' });
  const artwork = page.locator('.artwork [data-object-type="text"]');
  const originalPath = await artwork.getAttribute('d');
  await bar
    .getByRole('button', { name: 'Font: Hershey Sans 1-stroke' })
    .click();
  const options = page.getByRole('listbox', { name: 'Font options' });
  await expect(options.getByRole('group')).toHaveCount(0);
  await expect(options.getByRole('option')).toHaveText([
    'Lato',
    'PT Serif',
    'Space Mono',
    'Hershey Sans 1-stroke',
    'Relief Single Line',
    'FreeMono',
    'Inter',
    'JetBrains Mono',
    'Oswald',
    'Montserrat',
    'Bebas Neue',
    'Allerta Stencil',
    'Saira Stencil One',
  ]);
  await expect(
    options.getByRole('option', { name: 'Hershey Sans 1-stroke' }),
  ).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowUp');
  await expect(
    options.getByRole('option', { name: 'Space Mono' }),
  ).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(
    options.getByRole('option', { name: 'Hershey Sans 1-stroke' }),
  ).toBeFocused();
  await options.getByRole('option', { name: 'Inter', exact: true }).click();
  await expect(artwork).not.toHaveAttribute('d', originalPath!);
  await expect(bar.getByRole('button', { name: 'Font: Inter' })).toBeVisible();
  const project = JSON.parse((await saveAndRead(page)).contents);
  expect(project.objects[0].fontId).toBe('inter');
  expect(project.objects[0].strokePaths).toBeUndefined();
  await page.getByRole('button', { name: 'Properties', exact: true }).click();
  const properties = page.getByRole('region', { name: 'Properties menu' });
  await expect(properties.getByRole('button', { name: /^Font:/ })).toHaveCount(
    0,
  );
  await expect(properties.getByLabel('Font size (mm)')).toHaveCount(0);
  await expect(
    properties.getByRole('button', { name: 'Edit text' }),
  ).toHaveCount(0);
  await expect(properties.getByLabel('Width', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Properties', exact: true }).click();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(
    bar.getByRole('button', { name: 'Font: Hershey Sans 1-stroke' }),
  ).toBeVisible();
  await bar.getByRole('button', { name: 'Convert to path' }).click();
  await expect(bar.getByRole('button', { name: /^Font:/ })).toHaveCount(0);
});

test('edits text size in millimetres from the selection bar', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  await selectText(page, 'Hello');
  const bar = page.getByRole('group', { name: 'Selection bar' });
  await expect(bar.getByRole('button', { name: 'Close path' })).toHaveCount(0);
  expect(
    (await bar.getByRole('button', { name: 'Font: Lato' }).boundingBox())!
      .width,
  ).toBeGreaterThan(150);
  const size = bar.getByRole('spinbutton', { name: 'Font size (mm)' });
  await expect(size).toHaveValue('10');
  const text = page.locator('.artwork [data-object-type="text"]');
  const path = await text.getAttribute('d');
  await size.fill('12.375');
  await size.press('Enter');
  await expect(text).not.toHaveAttribute('d', path!);
  const project = JSON.parse((await saveAndRead(page)).contents);
  expect(project.objects[0].fontSize).toBe(12.375);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(size).toHaveValue('10');
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(size).toHaveValue('12.375');
  await size.fill('0');
  await size.blur();
  await expect(size).toHaveValue('12.375');
  await bar.getByRole('button', { name: 'Convert to path' }).click();
  await expect(
    bar.getByRole('spinbutton', { name: 'Font size (mm)' }),
  ).toHaveCount(0);
});

test('edits selected text by double-click', async ({ page }) => {
  await page.goto('/');
  await selectText(page, 'Hello');
  let point = await pointOnText(page);
  await page.mouse.dblclick(point.x, point.y);
  const input = page.getByRole('textbox', { name: 'Canvas text' });
  await expect(input).toHaveValue('Hello');
  await input.fill('Hello again');
  await input.press('Tab');
  await expect(input).toHaveCount(0);
  point = await pointOnText(page);
  await page.mouse.dblclick(point.x, point.y);
  await expect(input).toHaveValue('Hello again');
  await input.press('Escape');
  point = await pointOnText(page);
  await page.mouse.click(point.x, point.y);
  await expect(
    page.getByRole('group', { name: 'Selection bar' }),
  ).toBeVisible();
});

test('fits editable text to a selected spline and preserves the baseline during size changes', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Lines', exact: true }).click();
  await page.getByRole('button', { name: 'Spline', exact: true }).click();
  await page.mouse.click(200, 420);
  await page.mouse.click(450, 340);
  await page.mouse.click(700, 410);
  await page.keyboard.press('Enter');
  await selectText(page, 'Curve');
  await page.keyboard.down('Shift');
  await page.mouse.click(450, 340);
  await page.keyboard.up('Shift');
  const bar = page.getByRole('group', { name: 'Selection bar' });
  await bar
    .getByRole('button', { name: 'Text along a path', exact: true })
    .click();
  await expect(bar.getByLabel('Font size (mm)')).toBeVisible();
  await bar.getByLabel('Font size (mm)').fill('8');
  await bar.getByLabel('Font size (mm)').blur();
  await expect
    .poll(async () =>
      Number(await bar.getByLabel('Font size (mm)').inputValue()),
    )
    .toBe(8);
  const project = JSON.parse((await saveAndRead(page)).contents);
  expect(project.version).toBe(26);
  expect(project.objects[1]).toMatchObject({
    text: 'Curve',
    type: 'text',
    fontSize: 8,
  });
  expect(project.objects[1].textBaseline.length).toBeGreaterThan(3);
  const grip = page.locator('.text-guide circle');
  await expect(grip).toBeVisible();
  const box = (await grip.boundingBox())!;
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  const lettering = page.locator('.artwork [data-object-type="text"]');
  const original = (await lettering.getAttribute('d'))!;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 68, y - 40, { steps: 4 });
  await expect(lettering).not.toHaveAttribute('d', original);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(lettering).toHaveAttribute('d', original);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 68, y - 40, { steps: 4 });
  await page.mouse.up();
  const adjusted = JSON.parse((await saveAndRead(page)).contents);
  expect(adjusted.objects[0]).toEqual(project.objects[0]);
  expect(adjusted.objects[1].textGuidePosition.start).toBeGreaterThan(0);
  expect(Math.abs(adjusted.objects[1].textGuidePosition.gap)).toBeGreaterThan(
    0.1,
  );
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(lettering).toHaveAttribute('d', original);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(lettering).not.toHaveAttribute('d', original);
  await bar.getByRole('button', { name: 'Convert to path' }).click();
  await expect(page.locator('.artwork [data-object-type="text"]')).toHaveCount(
    0,
  );
});

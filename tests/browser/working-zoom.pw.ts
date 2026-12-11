// Verifies the physical working scale without changing document or export units.
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { activateSelect } from './select-tool-helper';
import { installMockFileSystem, saveAndRead } from './file-system-helper';

test.use({ deviceScaleFactor: 2 });

test('100% represents 10 CSS pixels per millimetre through drawing, navigation and export', async ({
  page,
}) => {
  await installMockFileSystem(page);
  // Legacy grid preferences must not overwrite the new square-grid defaults.
  await page.addInitScript(() => {
    localStorage.setItem(
      '2d-design-grid-settings-v1',
      JSON.stringify({
        type: 'square',
        spacing: 1,
        radialSpacing: 10,
        angularDivisions: 12,
        snapEnabled: true,
      }),
    );
  });
  await page.goto('/');
  const canvas = page.getByRole('img', {
    name: 'Drawing canvas, coordinates in mm',
  });
  await expect(canvas).toHaveCSS('background-color', 'rgb(250, 250, 250)');
  const zoom = page.getByRole('group', { name: 'Canvas zoom' });
  await expect(zoom.locator('.canvas-zoom-value')).toHaveText('100%');
  await expect(canvas).toHaveAttribute('viewBox', '0 0 100 70');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await expect(
    settings.getByRole('button', { name: 'Appearance: None' }),
  ).toBeVisible();
  await expect(settings.getByLabel('Grid spacing (mm)')).toHaveValue('1');
  await settings.getByRole('button', { name: /^Appearance:/ }).click();
  await settings.getByRole('option', { name: 'Lines', exact: true }).click();
  await settings.getByRole('button', { name: 'Snapping', exact: true }).click();
  await expect(
    settings.getByRole('checkbox', { name: 'Snap to grid' }),
  ).toBeChecked();
  // Precision checks below intentionally exercise unsnapped drawing.
  await settings.getByRole('checkbox', { name: 'Snap to grid' }).uncheck();
  await expect(
    canvas.locator('.canvas-grid pattern[data-grid-level="minor"]'),
  ).toHaveAttribute('width', '1');
  await settings.getByRole('button', { name: 'Close settings' }).click();
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(200, 180);
  await page.mouse.down();
  await page.mouse.move(700, 380);
  await page.mouse.up();
  const shape = canvas.locator('.artwork rect');
  await expect(shape).toHaveAttribute('width', '50');
  // The visual bounding box includes the outline; measure geometric width in CSS pixels.
  expect(
    await shape.evaluate(
      (element: SVGRectElement) =>
        element.getBBox().width * element.getScreenCTM()!.a,
    ),
  ).toBeCloseTo(500, 5);
  const saved = JSON.parse((await saveAndRead(page)).contents);
  expect(saved.unit).toBe('mm');
  expect(saved.objects[0]).toMatchObject({
    x: 20,
    y: 18,
    width: 50,
    height: 20,
  });
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const exportDialog = page.getByRole('dialog', { name: 'Export' });
  await exportDialog.getByRole('button', { name: /^Format:/ }).click();
  await exportDialog.getByRole('option', { name: 'SVG', exact: true }).click();
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    exportDialog.getByRole('button', { name: 'Export', exact: true }).click(),
  ]);
  const path = await file.path();
  if (!path) throw new Error('Missing SVG export');
  const source = await readFile(path, 'utf8');
  expect(source).toContain('<rect x="20" y="18" width="50" height="20"');
  expect(source).not.toContain('canvas-grid');
  await activateSelect(page);
  await page.keyboard.down('Space');
  await page.mouse.move(800, 500);
  await page.mouse.down();
  await page.mouse.move(760, 460);
  await page.mouse.up();
  await page.keyboard.up('Space');
  await page.mouse.wheel(0, -120);
  const movedBox = (await shape.boundingBox())!;
  await page.mouse.click(movedBox.x + movedBox.width / 2, movedBox.y);
  await expect(canvas.locator('.selection-outline')).toHaveCount(1);
  const viewBefore = (await canvas.getAttribute('viewBox'))!
    .split(/\s+/)
    .map(Number);
  await zoom.locator('.canvas-zoom-value').dblclick();
  const viewAfter = (await canvas.getAttribute('viewBox'))!
    .split(/\s+/)
    .map(Number);
  expect(viewAfter[0] + viewAfter[2] / 2).toBeCloseTo(
    viewBefore[0] + viewBefore[2] / 2,
    9,
  );
  expect(viewAfter[1] + viewAfter[3] / 2).toBeCloseTo(
    viewBefore[1] + viewBefore[3] / 2,
    9,
  );
  expect(
    await shape.evaluate(
      (element: SVGRectElement) =>
        element.getBBox().width * element.getScreenCTM()!.a,
    ),
  ).toBeCloseTo(500, 5);
  await page.mouse.move(800, 500);
  await page.mouse.wheel(0, -120);
  const drawView = (await canvas.getAttribute('viewBox'))!
    .split(/\s+/)
    .map(Number);
  const drawScale = 1000 / drawView[2];
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(400.5, 500.25);
  await page.mouse.down();
  await page.mouse.move(500.5, 560.25);
  await page.mouse.up();
  const final = JSON.parse((await saveAndRead(page)).contents);
  expect(final.objects).toHaveLength(2);
  expect(final.objects[0].width).toBe(50);
  expect(final.objects[1].width).toBeCloseTo(100 / drawScale, 9);
  expect(final.objects[1].x).toBeCloseTo(drawView[0] + 400.5 / drawScale, 9);
  expect(final.objects[1].y).toBeCloseTo(drawView[1] + 500.25 / drawScale, 9);
});

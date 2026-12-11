// Exercises region-aware fill and moving boundaries in the editor.
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import {
  installMockFileSystem,
  saveAndRead,
  type MockFileState,
} from './file-system-helper';

/** Reads a canvas screenshot pixel in screen coordinates. */
async function pixel(page: Page, x: number, y: number): Promise<number[]> {
  const image = await page.screenshot();
  return page.evaluate(
    async ({ bytes, x, y }) => {
      const bitmap = await createImageBitmap(
        new Blob([new Uint8Array(bytes)], { type: 'image/png' }),
      );
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const context = canvas.getContext('2d')!;
      context.drawImage(bitmap, 0, 0);
      bitmap.close();
      return [...context.getImageData(x, y, 1, 1).data];
    },
    { bytes: Array.from(image), x, y },
  );
}

test('fills only the selected enclosed region as an independent object', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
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
  const shapes = page.locator('.artwork rect');
  await page.getByRole('button', { name: 'Fill', exact: true }).click();
  await page.getByRole('button', { name: 'Fill colour', exact: true }).click();
  await page.getByRole('button', { name: 'Close Fill colour' }).click();
  await page.mouse.move(300, 200);
  await expect(page.locator('.fill-colour-preview path')).toBeVisible();
  await page.mouse.click(300, 200);
  const fills = page.locator('.artwork [data-object-type="fill-region"]');
  await expect(fills).toHaveCount(1);
  await expect(shapes.first()).not.toHaveAttribute('data-has-fill');
  await page.mouse.move(100, 100);
  const outside = await pixel(page, 300, 200);
  const inside = await pixel(page, 450, 350);
  expect(outside[0]).toBeGreaterThan(outside[1] + 50);
  expect(Math.abs(inside[0] - inside[1])).toBeLessThan(5);
  await page.mouse.click(450, 350);
  await expect(fills).toHaveCount(2);
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Delete Fill', exact: true }).click();
  await page.mouse.click(450, 350);
  await expect(fills).toHaveCount(1);
  await page.mouse.click(450, 350);
  await expect(fills).toHaveCount(1);
  const saved = JSON.parse((await saveAndRead(page)).contents);
  expect(saved.version).toBe(20);
  expect(
    saved.objects.filter(
      (object: { type: string }) => object.type === 'fill-region',
    ),
  ).toHaveLength(1);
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
  const source = await readFile(path, 'utf8');
  const exported = await page.evaluate(async (svg) => {
    const image = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 410;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0, 410, 410);
    URL.revokeObjectURL(url);
    return [
      [...context.getImageData(55, 205, 1, 1).data],
      [...context.getImageData(205, 205, 1, 1).data],
    ];
  }, source);
  expect(exported[0][0]).toBeGreaterThan(exported[0][1] + 50);
  expect(exported[1][3]).toBe(0);
});

test('preserves a rotated ellipse inside a transformed filled outline', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  const project = {
    format: '2d-design',
    version: 10,
    name: 'Curved boundaries',
    unit: 'mm',
    activeLayerId: 'layer-1',
    layers: [{ id: 'layer-1', name: 'Layer 1', type: 'artwork' }],
    objects: [
      {
        id: 'outer',
        layerId: 'layer-1',
        name: 'Outer',
        type: 'rectangle',
        x: 20,
        y: 20,
        width: 40,
        height: 30,
        rotation: 30,
        shear: 0.2,
      },
      {
        id: 'inner',
        layerId: 'layer-1',
        name: 'Inner',
        type: 'ellipse',
        x: 34,
        y: 29,
        width: 10,
        height: 10,
        rotation: -25,
      },
    ],
  };
  await page.evaluate((contents) => {
    (
      window as unknown as { __projectTestFiles: MockFileState }
    ).__projectTestFiles.nextOpen = {
      name: 'curved.json',
      contents,
    };
  }, JSON.stringify(project));
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  const region = page.getByRole('region', { name: 'Curved boundaries' });
  const outer = region.locator('.artwork [data-object-id="outer"]');
  const inner = region.locator('.artwork [data-object-id="inner"]');
  await region.getByRole('button', { name: 'Fill', exact: true }).click();
  await region
    .getByRole('button', { name: 'Fill colour', exact: true })
    .click();
  await region.getByRole('button', { name: 'Close Fill colour' }).click();
  // Read the final canvas transform after the opened document and tool are visible.
  const point = await outer.evaluate((node) => {
    const matrix = (node as SVGGraphicsElement).getScreenCTM()!;
    const p = new DOMPoint(23, 23).matrixTransform(matrix);
    return { x: p.x, y: p.y };
  });
  const centre = await inner.evaluate((node) => {
    const matrix = (node as SVGGraphicsElement).getScreenCTM()!;
    const p = new DOMPoint(39, 34).matrixTransform(matrix);
    return { x: p.x, y: p.y };
  });
  await page.mouse.move(point.x, point.y);
  await expect(region.locator('.fill-colour-preview path')).toBeVisible();
  await page.mouse.click(point.x, point.y);
  await expect(
    region.locator('.artwork [data-object-type="fill-region"]'),
  ).toHaveCount(1);
  await expect(inner).not.toHaveAttribute('data-has-fill');
  await page.mouse.move(100, 100);
  const filled = await pixel(page, Math.round(point.x), Math.round(point.y));
  const empty = await pixel(page, Math.round(centre.x), Math.round(centre.y));
  expect(filled[0]).toBeGreaterThan(filled[1] + 50);
  expect(Math.abs(empty[0] - empty[1])).toBeLessThan(5);
});

test('previews the overlap and keeps its fill independent of outlines', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  for (const [x1, y1, x2, y2] of [
    [200, 150, 500, 450],
    [350, 250, 650, 550],
  ]) {
    await page.mouse.move(x1, y1);
    await page.mouse.down();
    await page.mouse.move(x2, y2);
    await page.mouse.up();
  }
  await page.getByRole('button', { name: 'Fill', exact: true }).click();
  await page.getByRole('button', { name: 'Fill colour', exact: true }).click();
  await page.getByRole('button', { name: 'Close Fill colour' }).click();
  await page.mouse.move(420, 350);
  const overlapHover = await pixel(page, 420, 350);
  const leftHover = await pixel(page, 270, 350);
  const rightHover = await pixel(page, 580, 350);
  expect(overlapHover[2]).toBeGreaterThan(overlapHover[0] + 5);
  expect(Math.abs(leftHover[2] - leftHover[0])).toBeLessThan(5);
  expect(Math.abs(rightHover[2] - rightHover[0])).toBeLessThan(5);
  await page.mouse.click(420, 350);
  await page.mouse.move(100, 100);
  const overlap = await pixel(page, 420, 350);
  const left = await pixel(page, 270, 350);
  const right = await pixel(page, 580, 350);
  expect(overlap[0]).toBeGreaterThan(overlap[1] + 50);
  expect(Math.abs(left[0] - left[1])).toBeLessThan(5);
  expect(Math.abs(right[0] - right[1])).toBeLessThan(5);
  const saved = JSON.parse((await saveAndRead(page)).contents);
  expect(saved.version).toBe(20);
  expect(
    saved.objects.filter(
      (object: { type: string }) => object.type === 'fill-region',
    ),
  ).toHaveLength(1);
  await page.getByRole('button', { name: 'Select', exact: true }).click();
  await page
    .getByRole('region', { name: 'Select menu' })
    .getByRole('button', { name: 'Select', exact: true })
    .click();
  await page.mouse.click(200, 200);
  await page.mouse.move(200, 200);
  await page.mouse.down();
  await page.mouse.move(250, 200);
  await page.mouse.up();
  await page.mouse.move(100, 100);
  const movedOverlap = await pixel(page, 530, 350);
  expect(Math.abs(movedOverlap[0] - movedOverlap[1])).toBeLessThan(5);
  const unchanged = await pixel(page, 420, 350);
  expect(unchanged[0]).toBeGreaterThan(unchanged[1] + 50);
});

test('keeps all three overlapping areas independently filled and undoable', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  for (const [x1, y1, x2, y2] of [
    [200, 150, 500, 450],
    [350, 250, 650, 550],
  ]) {
    await page.mouse.move(x1, y1);
    await page.mouse.down();
    await page.mouse.move(x2, y2);
    await page.mouse.up();
  }
  await page.getByRole('button', { name: 'Fill', exact: true }).click();
  await page.getByRole('button', { name: 'Fill colour', exact: true }).click();
  await page.getByRole('button', { name: 'Close Fill colour' }).click();
  await page.mouse.click(420, 350);
  await page.mouse.click(270, 350);
  await page.getByRole('button', { name: 'Fill', exact: true }).click();
  await page.getByRole('button', { name: 'Fill colour', exact: true }).click();
  const hex = page
    .getByRole('region', { name: 'Fill colour', exact: true })
    .getByLabel('Hex colour');
  await hex.fill('#3366CC');
  await hex.press('Enter');
  await page.getByRole('button', { name: 'Close Fill colour' }).click();
  await page.mouse.click(580, 350);
  await page.mouse.move(100, 100);
  for (const x of [270, 420]) {
    const colour = await pixel(page, x, 350);
    expect(colour[0]).toBeGreaterThan(colour[1] + 50);
  }
  const blue = await pixel(page, 580, 350);
  expect(blue[2]).toBeGreaterThan(blue[0] + 50);
  const saved = JSON.parse((await saveAndRead(page)).contents);
  expect(saved.version).toBe(20);
  expect(
    saved.objects.filter(
      (object: { type: string }) => object.type === 'fill-region',
    ),
  ).toHaveLength(3);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await page.mouse.move(100, 100);
  expect(
    Math.abs(
      (await pixel(page, 580, 350))[0] - (await pixel(page, 580, 350))[1],
    ),
  ).toBeLessThan(5);
  expect((await pixel(page, 420, 350))[0]).toBeGreaterThan(
    (await pixel(page, 420, 350))[1] + 50,
  );
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Delete Fill', exact: true }).click();
  await page.mouse.click(420, 350);
  await page.mouse.move(100, 100);
  const middle = await pixel(page, 420, 350);
  expect(Math.abs(middle[0] - middle[1])).toBeLessThan(5);
  const left = await pixel(page, 270, 350);
  const right = await pixel(page, 580, 350);
  expect(left[0]).toBeGreaterThan(left[1] + 50);
  expect(right[2]).toBeGreaterThan(right[0] + 50);
});

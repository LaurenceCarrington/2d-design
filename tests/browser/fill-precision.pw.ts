// Exercises precise fill targeting at high zoom and over existing fills.
import { expect, test, type Page, type Locator } from '@playwright/test';
import {
  installMockFileSystem,
  type MockFileState,
} from './file-system-helper';

/** Opens a supplied project through the application's normal file picker. */
async function openProject(page: Page, project: unknown): Promise<void> {
  await page.evaluate((contents) => {
    (
      window as unknown as { __projectTestFiles: MockFileState }
    ).__projectTestFiles.nextOpen = { name: 'precision.json', contents };
  }, JSON.stringify(project));
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'Open', exact: true }).click();
}

/** Maps a millimetre point through the current canvas viewBox to CSS pixels. */
async function screenPoint(canvas: Locator, x: number, y: number) {
  return canvas.evaluate(
    (node, point) => {
      const matrix = (node as SVGGraphicsElement).getScreenCTM()!;
      const result = new DOMPoint(point.x, point.y).matrixTransform(matrix);
      return { x: result.x, y: result.y };
    },
    { x, y },
  );
}

/** Uses the editor's wheel handler to zoom around a document point. */
async function zoomIn(canvas: Locator, x: number, y: number): Promise<void> {
  const anchor = await screenPoint(canvas, x, y);
  for (let i = 0; i < 2; i++)
    await canvas.evaluate(
      (node, point) =>
        node.dispatchEvent(
          new WheelEvent('wheel', {
            bubbles: true,
            cancelable: true,
            clientX: point.x,
            clientY: point.y,
            deltaY: -1000,
          }),
        ),
      anchor,
    );
}

/** Checks whether a preview or fill path contains a world-space point. */
async function includes(
  locator: Locator,
  x: number,
  y: number,
): Promise<boolean> {
  return locator.evaluate(
    (node, point) =>
      (node as SVGGeometryElement).isPointInFill(
        new DOMPoint(point.x, point.y),
      ),
    { x, y },
  );
}

test('highlights only the small connected area beneath the exact pointer at high zoom', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  await openProject(page, {
    format: '2d-design',
    version: 10,
    name: 'Small regions',
    unit: 'mm',
    activeLayerId: 'layer-1',
    layers: [{ id: 'layer-1', name: 'Layer 1', type: 'artwork' }],
    objects: [
      {
        id: 'outer',
        type: 'rectangle',
        layerId: 'layer-1',
        name: 'Outer',
        x: 24.7,
        y: 24.7,
        width: 0.6,
        height: 0.6,
        rotation: 0,
      },
      {
        id: 'divider',
        type: 'rectangle',
        layerId: 'layer-1',
        name: 'Divider',
        x: 24.998,
        y: 24.6,
        width: 0.004,
        height: 0.8,
        rotation: 0,
      },
    ],
  });
  const region = page.getByRole('region', { name: 'Small regions' });
  const canvas = region.locator('.workspace');
  await zoomIn(canvas, 25, 25);
  await region.getByRole('button', { name: 'Fill', exact: true }).click();
  await region
    .getByRole('button', { name: 'Fill colour', exact: true })
    .click();
  await region.getByRole('button', { name: 'Close Fill colour' }).click();
  const left = await screenPoint(canvas, 24.85, 25);
  await page.mouse.move(left.x, left.y);
  const preview = region.locator('.fill-colour-preview path');
  await expect(preview).toHaveCount(1);
  expect(await includes(preview, 24.85, 25)).toBe(true);
  expect(await includes(preview, 25.15, 25)).toBe(false);
  await expect(region.locator('.grid-snap-indicator')).toBeHidden();
  const cursor = await canvas.evaluate((node) =>
    (node as SVGSVGElement).style.getPropertyValue('--fill-cursor'),
  );
  const decodedCursor = decodeURIComponent(cursor);
  expect(decodedCursor).toContain('translate(256 0) scale(-1 1)');
  expect(decodedCursor).toContain('stroke="white"');
  expect(decodedCursor).toContain('paint-order="stroke fill"');
  expect(decodedCursor).toContain('viewBox="-12 -12 280 280"');
  expect(decodedCursor).not.toContain('<circle');
  expect(decodedCursor).toContain('width="24" height="24"');
  expect(cursor).toContain('3 15');
  const cursorUrl = cursor.slice(
    cursor.indexOf('"') + 1,
    cursor.lastIndexOf('"'),
  );
  expect(cursorUrl).toBeTruthy();
  const outlinedPixels = await page.evaluate(async (url) => {
    const image = new Image();
    image.src = url!;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 32;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#222';
    context.fillRect(0, 0, 32, 32);
    context.drawImage(image, 0, 0);
    const data = context.getImageData(0, 0, 32, 32).data;
    let count = 0;
    for (let i = 0; i < data.length; i += 4)
      if (data[i] > 220 && data[i + 1] > 220 && data[i + 2] > 220) count++;
    return count;
  }, cursorUrl);
  expect(outlinedPixels).toBeGreaterThan(10);
  // A sub-three-pixel gesture crossing a boundary must not fill the other area.
  const nearLeft = await screenPoint(canvas, 24.996, 25);
  const nearRight = await screenPoint(canvas, 25.004, 25);
  await page.mouse.move(nearLeft.x, nearLeft.y);
  await page.mouse.down();
  await page.mouse.move(nearRight.x, nearRight.y);
  await page.mouse.up();
  const fill = region.locator('.artwork [data-object-type="fill-region"]');
  await expect(fill).toHaveCount(0);
  await page.mouse.click(left.x, left.y);
  await expect(fill).toHaveCount(1);
  expect(await includes(fill, 24.85, 25)).toBe(true);
  expect(await includes(fill, 25.15, 25)).toBe(false);
  const right = await screenPoint(canvas, 25.15, 25);
  await page.mouse.move(right.x, right.y);
  expect(await includes(preview, 25.15, 25)).toBe(true);
  expect(await includes(preview, 24.85, 25)).toBe(false);
  await page.mouse.click(right.x, right.y);
  await expect(fill).toHaveCount(2);
});

test('a small new outline takes priority over a fill already behind it', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(200, 150);
  await page.mouse.down();
  await page.mouse.move(600, 550);
  await page.mouse.up();
  await page.getByRole('button', { name: 'Fill', exact: true }).click();
  await page.getByRole('button', { name: 'Fill colour', exact: true }).click();
  await page.getByRole('button', { name: 'Close Fill colour' }).click();
  await page.mouse.click(300, 250);
  const fills = page.locator('.artwork [data-object-type="fill-region"]');
  await expect(fills).toHaveCount(1);
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(390, 290);
  await page.mouse.down();
  await page.mouse.move(410, 310);
  await page.mouse.up();
  const detailId = await page
    .locator('.artwork rect')
    .last()
    .getAttribute('data-object-id');
  const canvas = page.locator('.workspace');
  await zoomIn(canvas, 40, 30);
  await page.getByRole('button', { name: 'Fill', exact: true }).click();
  await page.getByRole('button', { name: 'Fill colour', exact: true }).click();
  await page.getByRole('button', { name: 'Close Fill colour' }).click();
  const point = await screenPoint(canvas, 40, 30);
  await page.mouse.move(point.x, point.y);
  await expect(page.locator('.fill-colour-preview')).toHaveAttribute(
    'data-object-id',
    detailId!,
  );
  await page.mouse.click(point.x, point.y);
  await expect(fills).toHaveCount(2);
  const box = await fills.last().evaluate((node) => {
    const b = (node as SVGGraphicsElement).getBBox();
    return { width: b.width, height: b.height };
  });
  expect(box.width).toBeCloseTo(2, 8);
  expect(box.height).toBeCloseTo(2, 8);
});

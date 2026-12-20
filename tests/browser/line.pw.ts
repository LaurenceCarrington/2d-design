// Exercises the Line tool, selection, and project persistence in a browser.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { disableGridSnap } from './grid-helper';
import { activateSelect } from './select-tool-helper';
import {
  installMockFileSystem,
  saveAndRead,
  type MockFileState,
} from './file-system-helper';

/** Activates the Line tool from its existing menu. */
async function activateLine(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Lines', exact: true }).click();
  await page.getByRole('button', { name: 'Line', exact: true }).click();
}
/** Drags between two screen points. */
async function drag(
  page: Page,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): Promise<void> {
  await page.mouse.move(x1, y1);
  await page.mouse.down();
  await page.mouse.move(x2, y2);
  await page.mouse.up();
}

/** Returns a handle's centre in browser pixels. */
async function centre(handle: Locator): Promise<{ x: number; y: number }> {
  const box = await handle.boundingBox();
  if (!box) throw new Error('Missing line handle');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test('draws and selects lines, constrains Shift, and cancels a preview', async ({
  page,
}) => {
  await page.goto('/');
  await activateLine(page);
  await expect(
    page.getByRole('button', { name: 'Lines', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.workspace')).toHaveCSS('cursor', 'crosshair');
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(400, 280);
  const preview = page.locator('.shape-preview line');
  await expect(preview).toBeVisible();
  const unconstrained = await preview.getAttribute('transform');
  await page.keyboard.down('Shift');
  await expect(preview).toHaveAttribute('transform', /rotate\(0\)/);
  await page.keyboard.up('Shift');
  expect(await preview.getAttribute('transform')).toBe(unconstrained);
  await page.mouse.up();
  await expect(page.locator('.artwork line')).toHaveCount(1);
  await drag(page, 500, 250, 500, 350);
  await expect(page.locator('.artwork line')).toHaveCount(2);
  await page.mouse.move(600, 250);
  await page.mouse.down();
  await page.mouse.move(650, 300);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(page.locator('.artwork line')).toHaveCount(2);
  await expect(
    page.getByRole('button', { name: 'Lines', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await activateSelect(page);
  await page.mouse.click(500, 300);
  await expect(page.locator('.selection-overlay')).toBeVisible();
  await expect(page.locator('.selection-handle:visible')).toHaveCount(4);
  await drag(page, 500, 300, 520, 310);
  const transform = await page
    .locator('.artwork line')
    .last()
    .getAttribute('transform');
  expect(transform).toContain('translate(52 31)');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.artwork line').last()).not.toHaveAttribute(
    'transform',
    transform!,
  );
});

test('single-line handles follow endpoints and support movement, rotation and zoom', async ({
  page,
}) => {
  await disableGridSnap(page);
  await page.goto('/');
  await activateLine(page);
  await drag(page, 300, 250, 400, 310);
  await activateSelect(page);
  await page.mouse.click(350, 280);
  const handles = page.locator('.selection-handle:visible');
  await expect(handles).toHaveCount(4);
  await expect(page.locator('.selection-outline')).toBeHidden();
  const start = page.locator('.selection-handle[data-handle="0"]');
  const end = page.locator('.selection-handle[data-handle="1"]');
  const middle = page.locator('.selection-handle[data-handle="line-centre"]');
  const rotation = page.locator('.selection-handle[data-handle="rotation"]');
  const positions = await Promise.all(
    [start, end, middle, rotation].map(centre),
  );
  for (const [point, expected] of positions.map(
    (point, index) =>
      [
        point,
        [
          [300, 250],
          [400, 310],
          [350, 280],
          [350, 252],
        ][index],
      ] as const,
  )) {
    expect(point.x).toBeCloseTo(expected[0], 3);
    expect(point.y).toBeCloseTo(expected[1], 3);
  }
  await drag(page, 350, 280, 370, 290);
  const fixed = await centre(start);
  const endpoint = await centre(end);
  await drag(page, endpoint.x, endpoint.y, endpoint.x + 40, endpoint.y - 20);
  expect((await centre(start)).x).toBeCloseTo(fixed.x, 3);
  expect((await centre(start)).y).toBeCloseTo(fixed.y, 3);
  expect((await centre(end)).x).toBeCloseTo(endpoint.x + 40, 3);
  expect((await centre(end)).y).toBeCloseTo(endpoint.y - 20, 3);
  const fixedEnd = await centre(end);
  const firstEndpoint = await centre(start);
  await drag(
    page,
    firstEndpoint.x,
    firstEndpoint.y,
    firstEndpoint.x - 15,
    firstEndpoint.y + 10,
  );
  expect((await centre(start)).x).toBeCloseTo(firstEndpoint.x - 15, 3);
  expect((await centre(start)).y).toBeCloseTo(firstEndpoint.y + 10, 3);
  expect((await centre(end)).x).toBeCloseTo(fixedEnd.x, 3);
  expect((await centre(end)).y).toBeCloseTo(fixedEnd.y, 3);
  const previousCentre = await centre(middle);
  const rotate = await centre(rotation);
  await drag(
    page,
    rotate.x,
    rotate.y,
    previousCentre.x + 100,
    previousCentre.y,
  );
  expect((await centre(middle)).x).toBeCloseTo(previousCentre.x, 3);
  expect((await centre(middle)).y).toBeCloseTo(previousCentre.y, 3);
  const beforeCancel = await centre(start);
  await page.mouse.move(beforeCancel.x, beforeCancel.y);
  await page.mouse.down();
  await page.mouse.move(beforeCancel.x - 40, beforeCancel.y + 30);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect((await centre(start)).x).toBeCloseTo(beforeCancel.x, 3);
  expect((await centre(start)).y).toBeCloseTo(beforeCancel.y, 3);
  await page.mouse.move(700, 400);
  await page.mouse.wheel(0, -200);
  await page.keyboard.down('Space');
  await drag(page, 700, 400, 740, 430);
  await page.keyboard.up('Space');
  await expect(handles).toHaveCount(4);
  expect((await middle.boundingBox())!.width).toBeCloseTo(9, 0);
  const endpoints = await page
    .locator('.artwork line')
    .evaluate((line: SVGLineElement) => {
      const matrix = line.getScreenCTM()!;
      return [
        new DOMPoint(line.x1.baseVal.value, line.y1.baseVal.value),
        new DOMPoint(line.x2.baseVal.value, line.y2.baseVal.value),
      ]
        .map((point) => point.matrixTransform(matrix))
        .map(({ x, y }) => ({ x, y }));
    });
  expect((await centre(start)).x).toBeCloseTo(endpoints[0].x, 2);
  expect((await centre(start)).y).toBeCloseTo(endpoints[0].y, 2);
  expect((await centre(end)).x).toBeCloseTo(endpoints[1].x, 2);
  expect((await centre(end)).y).toBeCloseTo(endpoints[1].y, 2);
  expect((await centre(rotation)).x).toBeCloseTo((await centre(middle)).x, 2);
  expect((await centre(rotation)).y).toBeCloseTo(
    (await centre(middle)).y - 28,
    2,
  );
});

test('drawing and saving preserve an editable line', async ({ page }) => {
  await installMockFileSystem(page);
  await disableGridSnap(page);
  await page.goto('/');
  await activateLine(page);
  await drag(page, 220.5, 200.25, 300.5, 200.25);
  await expect(page.locator('.artwork line')).toHaveCount(1);
  const { filename, contents } = await saveAndRead(page);
  const project = JSON.parse(contents);
  expect(project.version).toBe(10);
  expect(project.objects[0]).toMatchObject({
    type: 'line',
    x: 22.05,
    y: 20.025,
    width: 8,
    height: 0,
  });
  await page.evaluate(
    ({ filename }) => {
      (
        window as unknown as { __projectTestFiles: MockFileState }
      ).__projectTestFiles.nextOpen = { name: filename };
    },
    { filename },
  );
  await page.getByRole('button', { name: 'File' }).click();
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  const opened = page.getByRole('region', { name: 'Untitled 1 (2)' });
  await expect(opened.locator('.artwork line')).toHaveCount(1);
  await activateSelect(page);
  await page.mouse.click(250, 200.25);
  await expect(opened.locator('.selection-overlay')).toBeVisible();
});

test('draws at the pointer after panning and zooming', async ({ page }) => {
  await disableGridSnap(page);
  await page.goto('/');
  await activateLine(page);
  await page.mouse.move(650, 400);
  await page.mouse.wheel(0, -200);
  await page.keyboard.down('Space');
  await drag(page, 650, 400, 700, 430);
  await page.keyboard.up('Space');
  await drag(page, 320, 240, 440, 340);
  const points = await page
    .locator('.artwork line')
    .evaluate((element: SVGLineElement) => {
      const matrix = element.getScreenCTM()!;
      return [
        new DOMPoint(
          element.x1.baseVal.value,
          element.y1.baseVal.value,
        ).matrixTransform(matrix),
        new DOMPoint(
          element.x2.baseVal.value,
          element.y2.baseVal.value,
        ).matrixTransform(matrix),
      ].map(({ x, y }) => ({ x, y }));
    });
  expect(points[0].x).toBeCloseTo(320, 3);
  expect(points[0].y).toBeCloseTo(240, 3);
  expect(points[1].x).toBeCloseTo(440, 3);
  expect(points[1].y).toBeCloseTo(340, 3);
});

test('line properties show position, true length and rotation for every direction', async ({
  page,
}) => {
  await page.goto('/');
  await activateLine(page);
  await drag(page, 250, 200, 350, 200);
  await drag(page, 450, 200, 450, 300);
  await drag(page, 250, 350, 310, 430);
  await activateSelect(page);
  await page.mouse.click(300, 200);
  await page.getByRole('button', { name: 'Properties', exact: true }).click();
  const panel = page.getByRole('region', { name: 'Properties menu' });
  const length = panel.getByLabel('Length', { exact: true });
  const x = panel.getByLabel('X', { exact: true });
  const y = panel.getByLabel('Y', { exact: true });
  const rotation = panel.getByLabel('Rotation', { exact: true });
  await expect(length).toBeVisible();
  expect(
    await panel.locator('.property-field:visible label').allTextContents(),
  ).toEqual(['X', 'Y', 'Length', 'Rotation']);
  await expect(length).toHaveValue('10');
  await expect(rotation).toHaveValue('0');
  await page.mouse.click(450, 250);
  await expect(length).toHaveValue('10');
  await expect(rotation).toHaveValue('90');
  await length.fill('150');
  await length.blur();
  await expect(x).toHaveValue('45');
  await expect(y).toHaveValue('20');
  await page.mouse.click(280, 390);
  await expect(length).toHaveValue('10');
  const originalAngle = Number(await rotation.inputValue());
  await expect(x).toHaveValue('25');
  await expect(y).toHaveValue('35');
  await length.fill('200.125');
  await length.blur();
  await expect(x).toHaveValue('25');
  await expect(y).toHaveValue('35');
  expect(Number(await rotation.inputValue())).toBeCloseTo(originalAngle, 10);
  const line = page.locator('.artwork line').last();
  const localLength = await line.evaluate(
    (element: SVGLineElement) =>
      Number(element.getAttribute('x2')) - Number(element.getAttribute('x1')),
  );
  expect(localLength).toBeCloseTo(200.125, 10);
  await length.fill('0');
  await length.blur();
  await expect(length).toHaveValue('200.125');
  await x.fill('260.5');
  await x.blur();
  await expect(x).toHaveValue('260.5');
  await expect(length).toHaveValue('200.125');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(x).toHaveValue('25');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(length).toHaveValue('10');
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(length).toHaveValue('200.125');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await drag(page, 550, 450, 600, 500);
  await activateSelect(page);
  await page.mouse.click(575, 450);
  expect(
    await panel.locator('.property-field:visible label').allTextContents(),
  ).toEqual(['X', 'Y', 'Width', 'Height', 'Rotation']);
});

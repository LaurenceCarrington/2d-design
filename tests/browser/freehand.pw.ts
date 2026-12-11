// Exercises freehand drawing, cancellation, navigation, and project persistence.
import { expect, test, type Page } from '@playwright/test';
import { activateSelect } from './select-tool-helper';
import {
  installMockFileSystem,
  saveAndRead,
  type MockFileState,
} from './file-system-helper';

/** Activates Free hand through the existing Lines menu. */
async function activate(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Lines', exact: true }).click();
  await page.getByRole('button', { name: 'Free hand', exact: true }).click();
}

test('draws a live stroke, keeps the tool active, and reopens its sampled geometry', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  await activate(page);
  await expect(
    page.getByRole('button', { name: 'Lines', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.workspace')).toHaveCSS('cursor', 'crosshair');
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(340, 270, { steps: 8 });
  await expect(page.locator('.freehand-preview')).toBeVisible();
  await page.mouse.move(400, 320, { steps: 8 });
  await page.mouse.up();
  const path = page.locator('.artwork path');
  await expect(path).toHaveCount(1);
  expect(await path.getAttribute('d')).not.toContain('Z');
  await expect(page.locator('.selection-overlay')).toBeHidden();
  await expect(
    page.getByRole('button', { name: 'Lines', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  const { filename, contents } = await saveAndRead(page);
  const project = JSON.parse(contents);
  expect(project.version).toBe(10);
  expect(project.objects[0]).toMatchObject({
    type: 'freehand',
    name: 'Free hand 1',
  });
  expect(project.objects[0].vertices.length).toBeGreaterThan(3);
  expect(project.objects[0].vertices[0]).toEqual({ x: 30, y: 25 });
  expect(project.objects[0].vertices.at(-1)).toEqual({ x: 40, y: 32 });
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
  await expect(opened.locator('.artwork path')).toHaveCount(1);
  await activateSelect(page);
  await page.mouse.click(320, 260);
  await expect(opened.locator('.selection-overlay')).toBeVisible();
  const original = await opened.locator('.artwork path').getAttribute('d');
  await page.mouse.move(320, 260);
  await page.mouse.down();
  await page.mouse.move(340, 270);
  await page.mouse.up();
  await expect(opened.locator('.artwork path')).not.toHaveAttribute(
    'd',
    original!,
  );
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(opened.locator('.artwork path')).toHaveAttribute('d', original!);
});

test('cancels interrupted strokes and ignores a click', async ({ page }) => {
  await page.goto('/');
  await activate(page);
  await page.mouse.click(300, 250);
  await expect(page.locator('.artwork path')).toHaveCount(0);
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(370, 300);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(page.locator('.artwork path')).toHaveCount(0);
  await expect(page.locator('.freehand-preview')).toBeHidden();
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(370, 300);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.mouse.up();
  await expect(page.locator('.artwork path')).toHaveCount(0);
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(370, 300);
  await page
    .getByRole('button', { name: 'Select', exact: true })
    .dispatchEvent('click');
  await page
    .getByRole('region', { name: 'Select menu' })
    .getByRole('button', { name: 'Select', exact: true })
    .dispatchEvent('click');
  await page.mouse.up();
  await expect(page.locator('.artwork path')).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Select', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
});

test('draws at the pointer after panning and zooming', async ({ page }) => {
  // Disable snapping to measure the unmodified pointer position.
  await page.addInitScript(() =>
    localStorage.setItem(
      '2d-design-square-grid-v1',
      JSON.stringify({
        appearance: 'none',
        spacing: 1,
        majorInterval: 10,
        snapEnabled: false,
      }),
    ),
  );
  await page.goto('/');
  await activate(page);
  await page.mouse.move(650, 400);
  await page.mouse.wheel(0, -200);
  await page.keyboard.down('Space');
  await page.mouse.move(650, 400);
  await page.mouse.down();
  await page.mouse.move(700, 430);
  await page.mouse.up();
  await page.keyboard.up('Space');
  await page.mouse.move(320, 240);
  await page.mouse.down();
  await page.mouse.move(440, 340, { steps: 8 });
  await page.mouse.up();
  const points = await page
    .locator('.artwork path')
    .evaluate((element: SVGPathElement) => {
      const matrix = element.getScreenCTM()!;
      return [
        element.getPointAtLength(0),
        element.getPointAtLength(element.getTotalLength()),
      ]
        .map((p) => new DOMPoint(p.x, p.y).matrixTransform(matrix))
        .map(({ x, y }) => ({ x, y }));
    });
  expect(points[0].x).toBeCloseTo(320, 3);
  expect(points[0].y).toBeCloseTo(240, 3);
  expect(points[1].x).toBeCloseTo(440, 3);
  expect(points[1].y).toBeCloseTo(340, 3);
});

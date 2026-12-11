// Verifies fixed square-grid appearance, persistence and document-space snapping.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { activateSelect } from './select-tool-helper';
import { installMockFileSystem, saveAndRead } from './file-system-helper';

/** Opens the grid settings section. */
async function gridSettings(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  return page.getByRole('dialog', { name: 'Settings' });
}

/** Chooses a grid appearance using the shared editor dropdown. */
async function appearance(
  dialog: Locator,
  name: 'Lines' | 'Dots' | 'None',
): Promise<void> {
  await dialog.getByRole('button', { name: /^Appearance:/ }).click();
  await dialog.getByRole('option', { name, exact: true }).click();
}

/** Activates rectangle drawing from the Shapes menu. */
async function rectangle(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
}

test('preserves saved grid and snapping choices instead of replacing them with defaults', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      '2d-design-square-grid-v1',
      JSON.stringify({
        appearance: 'lines',
        spacing: 2,
        majorInterval: 5,
        snapEnabled: false,
      }),
    );
  });
  await page.goto('/');
  const dialog = await gridSettings(page);
  await expect(
    dialog.getByRole('button', { name: 'Appearance: Lines' }),
  ).toBeVisible();
  await expect(dialog.getByLabel('Grid spacing (mm)')).toHaveValue('2');
  await dialog.getByRole('button', { name: 'Snapping', exact: true }).click();
  await expect(
    dialog.getByRole('checkbox', { name: 'Snap to grid' }),
  ).not.toBeChecked();
});

test('keeps Lines and Dots at fixed document positions and persists settings', async ({
  page,
}) => {
  await page.goto('/');
  const canvas = page.locator('.document-editor:not([hidden]) .workspace');
  const grid = canvas.locator('.canvas-grid');
  let dialog = await gridSettings(page);
  await expect(
    dialog.getByRole('button', { name: 'Appearance: None' }),
  ).toBeVisible();
  await expect(dialog.getByLabel('Grid spacing (mm)')).toHaveValue('1');
  await expect(dialog.getByLabel('Major interval (grid steps)')).toHaveValue(
    '10',
  );
  await dialog.getByRole('button', { name: 'Snapping', exact: true }).click();
  await expect(
    dialog.getByRole('checkbox', { name: 'Snap to grid' }),
  ).toBeChecked();
  await dialog.getByRole('button', { name: 'Grid', exact: true }).click();
  await expect(grid.locator('*')).toHaveCount(0);
  await appearance(dialog, 'Lines');
  const minor = grid.locator('pattern[data-grid-level="minor"]');
  const major = grid.locator('pattern[data-grid-level="major"]');
  await expect(minor).toHaveAttribute('width', '1');
  await expect(major).toHaveAttribute('width', '10');
  await expect(minor.locator('path')).toHaveCount(1);
  await appearance(dialog, 'Dots');
  await expect(minor.locator('circle')).toHaveCount(4);
  await expect(major.locator('circle')).toHaveCount(4);
  await dialog.getByLabel('Grid spacing (mm)').fill('0.5');
  await dialog.getByLabel('Major interval (grid steps)').fill('4');
  await expect(minor).toHaveAttribute('width', '0.5');
  await expect(major).toHaveAttribute('width', '2');
  await dialog.getByRole('button', { name: 'Snapping', exact: true }).click();
  await dialog.getByRole('checkbox', { name: 'Snap to grid' }).check();
  await dialog.getByRole('button', { name: 'Close settings' }).click();
  await canvas.focus();
  await page.keyboard.down('Space');
  await page.mouse.move(700, 400);
  await page.mouse.down();
  await page.mouse.move(735, 425);
  await page.mouse.up();
  await page.keyboard.up('Space');
  await page.mouse.wheel(0, 300);
  await expect(minor).toHaveAttribute('x', '0');
  await expect(minor).toHaveAttribute('y', '0');
  await expect(minor).toHaveAttribute('width', '0.5');
  await expect(major).toHaveAttribute('width', '2');
  await expect(grid).toHaveAttribute('pointer-events', 'none');
  await page.reload();
  dialog = await gridSettings(page);
  await expect(
    dialog.getByRole('button', { name: 'Appearance: Dots' }),
  ).toBeVisible();
  await expect(dialog.getByLabel('Grid spacing (mm)')).toHaveValue('0.5');
  await expect(dialog.getByLabel('Major interval (grid steps)')).toHaveValue(
    '4',
  );
  await dialog.getByRole('button', { name: 'Snapping', exact: true }).click();
  await expect(
    dialog.getByRole('checkbox', { name: 'Snap to grid' }),
  ).toBeChecked();
  await dialog.getByRole('button', { name: 'Grid', exact: true }).click();
  await appearance(dialog, 'None');
  await expect(grid.locator('*')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Snapping', exact: true }).click();
  await expect(
    dialog.getByRole('checkbox', { name: 'Snap to grid' }),
  ).toBeChecked();
});

test('snaps negative drawing points on a hidden grid and leaves typed dimensions exact', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  const canvas = page.locator('.workspace');
  const dialog = await gridSettings(page);
  await appearance(dialog, 'None');
  await dialog.getByRole('button', { name: 'Snapping', exact: true }).click();
  await dialog.getByRole('checkbox', { name: 'Snap to grid' }).check();
  await dialog.getByRole('button', { name: 'Close settings' }).click();
  await canvas.focus();
  await page.keyboard.down('Space');
  await page.mouse.move(100, 100);
  await page.mouse.down();
  await page.mouse.move(400, 400);
  await page.mouse.up();
  await page.keyboard.up('Space');
  await rectangle(page);
  const marker = canvas.locator('.grid-snap-indicator');
  await page.mouse.move(203, 204);
  await expect(marker).toHaveAttribute('cx', '-10');
  await expect(marker).toHaveAttribute('cy', '-10');
  await page.mouse.down();
  await page.mouse.move(304, 264);
  await expect(marker).toHaveAttribute('cx', '0');
  await expect(marker).toHaveAttribute('cy', '-4');
  await page.mouse.up();
  const shape = canvas.locator('.artwork rect');
  await expect(shape).toHaveAttribute('x', '-10');
  await expect(shape).toHaveAttribute('y', '-10');
  await expect(shape).toHaveAttribute('width', '10');
  await expect(shape).toHaveAttribute('height', '6');
  await expect(canvas.locator('.canvas-grid *')).toHaveCount(0);
  await activateSelect(page);
  await page.mouse.click(250, 200);
  await page.getByRole('button', { name: 'Properties', exact: true }).click();
  await page.getByLabel('Width', { exact: true }).fill('10.123456789');
  await page.getByLabel('Width', { exact: true }).blur();
  const project = JSON.parse((await saveAndRead(page)).contents);
  expect(project.objects[0].width).toBe(10.123456789);
  expect(project.objects[0].x).toBe(-10);
});

test('snaps drawing and transforms while respecting Shift and the on/off toggle', async ({
  page,
}) => {
  await page.goto('/');
  let dialog = await gridSettings(page);
  await dialog.getByRole('button', { name: 'Snapping', exact: true }).click();
  await dialog.getByRole('checkbox', { name: 'Snap to grid' }).check();
  await dialog.getByRole('button', { name: 'Close settings' }).click();
  await rectangle(page);
  const marker = page.locator('.workspace .grid-snap-indicator');
  await page.mouse.move(203, 184);
  await page.mouse.down();
  await page.mouse.move(304, 264);
  const preview = page.locator('.rectangle-preview:visible');
  await expect(preview).toHaveAttribute('width', '10');
  await expect(preview).toHaveAttribute('height', '8');
  await page.keyboard.down('Shift');
  await expect(marker).toBeHidden();
  expect(Number(await preview.getAttribute('width'))).toBeCloseTo(10.4, 8);
  expect(Number(await preview.getAttribute('height'))).toBeCloseTo(10.4, 8);
  await page.keyboard.up('Shift');
  await expect(preview).toHaveAttribute('width', '10');
  await page.mouse.up();
  const shape = page.locator('.artwork rect');
  await expect(shape).toHaveAttribute('x', '20');
  await expect(shape).toHaveAttribute('height', '8');
  await activateSelect(page);
  await page.mouse.move(250, 180);
  await page.mouse.down();
  await page.mouse.move(256, 185);
  await expect(marker).toHaveAttribute('cx', '21');
  await expect(marker).toHaveAttribute('cy', '19');
  await page.mouse.up();
  await expect(shape).toHaveAttribute('x', '21');
  await expect(shape).toHaveAttribute('y', '19');
  await page.mouse.move(310, 270);
  await page.mouse.down();
  await page.mouse.move(316, 276);
  await expect(marker).toHaveAttribute('cx', '32');
  await expect(marker).toHaveAttribute('cy', '28');
  await page.mouse.up();
  await expect(shape).toHaveAttribute('width', '11');
  await expect(shape).toHaveAttribute('height', '9');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(shape).toHaveAttribute('width', '10');
  dialog = await gridSettings(page);
  await dialog.getByRole('button', { name: 'Snapping', exact: true }).click();
  await dialog.getByRole('checkbox', { name: 'Snap to grid' }).uncheck();
  await dialog.getByRole('button', { name: 'Close settings' }).click();
  await rectangle(page);
  await page.mouse.move(403, 404);
  await expect(marker).toBeHidden();
  await page.mouse.down();
  await page.mouse.move(504, 464);
  await page.mouse.up();
  const second = page.locator('.artwork rect').last();
  expect(Number(await second.getAttribute('x'))).toBeCloseTo(40.3, 8);
  expect(Number(await second.getAttribute('y'))).toBeCloseTo(40.4, 8);
});

test('retains the same grid and snap points at 50%, 100%, 200% and after panning', async ({
  page,
}) => {
  await page.goto('/');
  const canvas = page.locator('.document-editor:not([hidden]) .workspace');
  const minor = canvas.locator('pattern[data-grid-level="minor"]');
  const major = canvas.locator('pattern[data-grid-level="major"]');
  const dialog = await gridSettings(page);
  await appearance(dialog, 'Lines');
  await dialog.getByRole('button', { name: 'Snapping', exact: true }).click();
  await dialog.getByRole('checkbox', { name: 'Snap to grid' }).check();
  await dialog.getByRole('button', { name: 'Close settings' }).click();
  await rectangle(page);
  const marker = canvas.locator('.grid-snap-indicator');
  /** Zooms around the document origin using the normal wheel handler. */
  async function zoom(factor: number): Promise<void> {
    await canvas.evaluate(
      (svg, multiplier) =>
        svg.dispatchEvent(
          new WheelEvent('wheel', {
            clientX: 0,
            clientY: 0,
            deltaY: -Math.log(multiplier) / 0.002,
            bubbles: true,
            cancelable: true,
          }),
        ),
      factor,
    );
  }
  /** Checks the physical spacing and the same negative-world snap point. */
  async function check(scale: number): Promise<void> {
    const [x, y, width] = (await canvas.getAttribute('viewBox'))!
      .split(/\s+/)
      .map(Number);
    const bounds = (await canvas.boundingBox())!;
    const actual = bounds.width / width;
    expect(actual).toBeCloseTo(scale, 8);
    await expect(minor).toHaveAttribute('width', '1');
    await expect(major).toHaveAttribute('width', '10');
    await expect(minor).toHaveAttribute('x', '0');
    await expect(minor).toHaveAttribute('y', '0');
    expect(Number(await minor.getAttribute('width')) * actual).toBeCloseTo(
      scale,
      8,
    );
    // Choose a point currently on screen and assert its original document position.
    const worldX = Math.ceil(x + 20),
      worldY = Math.ceil(y + 20);
    await page.mouse.move(
      bounds.x + (worldX - x) * actual + 1,
      bounds.y + (worldY - y) * actual + 1,
    );
    expect(Number(await marker.getAttribute('cx'))).toBe(worldX);
    expect(Number(await marker.getAttribute('cy'))).toBe(worldY);
  }
  await check(10);
  await zoom(0.5);
  await check(5);
  await zoom(4);
  await check(20);
  const before = await canvas.getAttribute('viewBox');
  await canvas.focus();
  await page.keyboard.down('Space');
  await page.mouse.move(700, 400);
  await page.mouse.down();
  await page.mouse.move(730, 420);
  await page.mouse.up();
  await page.keyboard.up('Space');
  await expect(canvas).not.toHaveAttribute('viewBox', before!);
  await zoom(0.5);
  await check(10);
});

test('snaps grouped moves and resize handles without changing their shared anchor', async ({
  page,
}) => {
  await page.goto('/');
  const dialog = await gridSettings(page);
  await dialog.getByRole('button', { name: 'Snapping', exact: true }).click();
  await dialog.getByRole('checkbox', { name: 'Snap to grid' }).check();
  await dialog.getByRole('button', { name: 'Close settings' }).click();
  await rectangle(page);
  for (const x of [203, 303]) {
    await page.mouse.move(x, 204);
    await page.mouse.down();
    await page.mouse.move(x + 41, 244);
    await page.mouse.up();
  }
  await activateSelect(page);
  await page.mouse.click(220, 200);
  await page.keyboard.down('Shift');
  await page.mouse.click(320, 200);
  await page.keyboard.up('Shift');
  await page.mouse.move(220, 200);
  await page.mouse.down();
  await page.mouse.move(226, 205);
  await page.mouse.up();
  const shapes = page.locator('.artwork rect');
  await expect(shapes.first()).toHaveAttribute('x', '21');
  await expect(shapes.last()).toHaveAttribute('x', '31');
  await page.mouse.move(350, 250);
  await page.mouse.down();
  await page.mouse.move(356, 256);
  const marker = page.locator('.grid-snap-indicator');
  await expect(marker).toHaveAttribute('cx', '36');
  await expect(marker).toHaveAttribute('cy', '26');
  await page.mouse.up();
  const outline = page.locator('.selection-outline');
  expect(Number(await outline.getAttribute('x'))).toBeCloseTo(21, 8);
  expect(Number(await outline.getAttribute('y'))).toBeCloseTo(21, 8);
  expect(Number(await outline.getAttribute('width'))).toBeCloseTo(15, 8);
  expect(Number(await outline.getAttribute('height'))).toBeCloseTo(5, 8);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(shapes.first()).toHaveAttribute('x', '21');
  await expect(shapes.last()).toHaveAttribute('x', '31');
});

test('snaps line, polyline, freehand and arc creation to the same points', async ({
  page,
}) => {
  await page.goto('/');
  const dialog = await gridSettings(page);
  await dialog.getByRole('button', { name: 'Snapping', exact: true }).click();
  await dialog.getByRole('checkbox', { name: 'Snap to grid' }).check();
  await dialog.getByRole('button', { name: 'Close settings' }).click();
  await page.getByRole('button', { name: 'Lines', exact: true }).click();
  await page.getByRole('button', { name: 'Line', exact: true }).click();
  await page.mouse.move(203, 204);
  await page.mouse.down();
  await page.mouse.move(244, 204);
  await page.mouse.up();
  const line = page.locator('.artwork line');
  await expect(line).toHaveAttribute('x1', '20');
  await expect(line).toHaveAttribute('x2', '24');
  await page.getByRole('button', { name: 'Lines', exact: true }).click();
  await page.getByRole('button', { name: 'Polyline', exact: true }).click();
  await page.mouse.click(303, 204);
  await page.mouse.click(344, 204);
  await page.mouse.click(364, 244);
  await page.keyboard.press('Enter');
  await expect(page.locator('.artwork path').first()).toHaveAttribute(
    'd',
    'M 30 20 L 34 20 L 36 24',
  );
  await page.getByRole('button', { name: 'Lines', exact: true }).click();
  await page.getByRole('button', { name: 'Free hand', exact: true }).click();
  await page.mouse.move(403, 204);
  await page.mouse.down();
  await page.mouse.move(444, 224, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator('.artwork path').last()).toHaveAttribute(
    'd',
    /^M 40 20 .*L 44 22$/,
  );
  await page.getByRole('button', { name: 'Arcs', exact: true }).click();
  await page.getByRole('button', { name: 'Centre arc', exact: true }).click();
  await page.mouse.move(503, 204);
  await page.mouse.down();
  await page.mouse.move(544, 204);
  await page.mouse.up();
  await expect(page.locator('.artwork path')).toHaveCount(3);
});

test('commits a constrained square exactly as the snapped preview', async ({
  page,
}) => {
  await page.goto('/');
  const dialog = await gridSettings(page);
  await dialog.getByRole('button', { name: 'Snapping', exact: true }).click();
  await dialog.getByRole('checkbox', { name: 'Snap to grid' }).check();
  await dialog.getByRole('button', { name: 'Close settings' }).click();
  await rectangle(page);
  await page.mouse.move(203, 184);
  await page.mouse.down();
  await page.mouse.move(304, 284);
  await page.keyboard.down('Shift');
  const preview = page.locator('.rectangle-preview:visible');
  await expect(preview).toHaveAttribute('width', '10');
  await expect(preview).toHaveAttribute('height', '10');
  await expect(page.locator('.grid-snap-indicator')).toBeVisible();
  await page.mouse.up();
  await page.keyboard.up('Shift');
  const shape = page.locator('.artwork rect');
  await expect(shape).toHaveAttribute('x', '20');
  await expect(shape).toHaveAttribute('y', '18');
  await expect(shape).toHaveAttribute('width', '10');
  await expect(shape).toHaveAttribute('height', '10');
});

test('does not show a misleading snap marker for a constrained arc guide', async ({
  page,
}) => {
  await page.goto('/');
  const dialog = await gridSettings(page);
  await dialog.getByRole('button', { name: 'Snapping', exact: true }).click();
  await dialog.getByRole('checkbox', { name: 'Snap to grid' }).check();
  await dialog.getByRole('button', { name: 'Close settings' }).click();
  await page.getByRole('button', { name: 'Arcs', exact: true }).click();
  await page
    .getByRole('button', { name: 'Start–end arc', exact: true })
    .click();
  await page.mouse.click(203, 204);
  await page.mouse.click(304, 204);
  await page.keyboard.down('Shift');
  await page.mouse.move(254, 244);
  await expect(page.locator('.shape-preview path:visible')).toBeVisible();
  await expect(page.locator('.grid-snap-indicator')).toBeHidden();
  await page.mouse.click(254, 244);
  await page.keyboard.up('Shift');
  await expect(page.locator('.artwork path')).toHaveCount(1);
});

// Exercises all three arc gestures and editable project persistence in a browser.
import { expect, test, type Page } from '@playwright/test';
import { activateSelect } from './select-tool-helper';
import {
  installMockFileSystem,
  saveAndRead,
  type MockFileState,
} from './file-system-helper';

/** Selects one arc workflow from the shared menu. */
async function activate(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Arcs', exact: true }).click();
  await page.getByRole('button', { name, exact: true }).click();
}
/** Drags between screen points. */
async function drag(
  page: Page,
  x: number,
  y: number,
  endX: number,
  endY: number,
): Promise<void> {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(endX, endY, { steps: 5 });
  await page.mouse.up();
}

test('draws each arc gesture, previews and cancels, and repeats drawing', async ({
  page,
}) => {
  await page.goto('/');
  await activate(page, 'Centre arc');
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(350, 270);
  const preview = page.locator('.shape-preview path');
  await expect(preview).toBeVisible();
  const before = await preview.getAttribute('d');
  await page.keyboard.down('Shift');
  expect(await preview.getAttribute('d')).not.toBe(before);
  await page.keyboard.up('Shift');
  await page.mouse.up();
  await expect(page.locator('.artwork [data-object-type="arc"]')).toHaveCount(
    1,
  );
  await drag(page, 450, 250, 480, 250);
  await expect(page.locator('.artwork [data-object-type="arc"]')).toHaveCount(
    2,
  );
  await page.mouse.move(600, 250);
  await page.mouse.down();
  await page.mouse.move(630, 260);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(page.locator('.artwork [data-object-type="arc"]')).toHaveCount(
    2,
  );
  await activate(page, 'Three-point arc');
  await page.mouse.click(300, 400);
  await page.mouse.click(350, 350);
  await page.mouse.move(400, 400);
  await expect(preview).toBeVisible();
  await page.mouse.click(400, 400);
  await expect(page.locator('.artwork [data-object-type="arc"]')).toHaveCount(
    3,
  );
  await activate(page, 'Start–end arc');
  await page.mouse.click(500, 400);
  await page.mouse.click(600, 400);
  await page.mouse.move(550, 450);
  await expect(preview).toBeVisible();
  await page.mouse.click(550, 450);
  await expect(page.locator('.artwork [data-object-type="arc"]')).toHaveCount(
    4,
  );
  await activateSelect(page);
  await page.mouse.click(550, 450);
  await expect(page.locator('.selection-overlay')).toBeVisible();
  await expect(page.locator('.arc-control')).toHaveCount(4);
  const selectedArc = page.locator('.artwork [data-object-type="arc"]').last();
  const originalPath = await selectedArc.getAttribute('d');
  const handle = await page
    .locator('.arc-control[data-arc-handle="radius"]')
    .boundingBox();
  if (!handle) throw new Error('Missing arc resize handle');
  const hx = handle.x + handle.width / 2,
    hy = handle.y + handle.height / 2;
  await drag(page, hx, hy, hx + 30, hy + 15);
  expect(await selectedArc.getAttribute('d')).not.toBe(originalPath);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(selectedArc).toHaveAttribute('d', originalPath!);
});

test('saves and reopens an editable arc after viewport navigation', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  await activate(page, 'Centre arc');
  await page.mouse.move(700, 400);
  await page.mouse.wheel(0, -120);
  await page.keyboard.down('Space');
  await drag(page, 700, 400, 720, 420);
  await page.keyboard.up('Space');
  await drag(page, 300, 250, 350, 250);
  const { filename, contents } = await saveAndRead(page);
  const project = JSON.parse(contents);
  expect(project.version).toBe(10);
  expect(project.objects[0]).toMatchObject({ type: 'arc', arcSweep: 180 });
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
  await expect(opened.locator('.artwork [data-object-type="arc"]')).toHaveCount(
    1,
  );
  await activateSelect(page);
  const path = opened.locator('.artwork [data-object-type="arc"]');
  const pathBox = await path.boundingBox();
  if (!pathBox) throw new Error('Arc is not visible');
  await page.mouse.click(pathBox.x + pathBox.width / 2, pathBox.y + 1);
  await expect(opened.locator('.selection-overlay')).toBeVisible();
});

test('keeps chosen arc points through a pan and discards them when switching tools', async ({
  page,
}) => {
  await page.goto('/');
  await activate(page, 'Three-point arc');
  await page.mouse.click(300, 400);
  await page.mouse.click(350, 350);
  await page.keyboard.down('Space');
  await drag(page, 700, 400, 720, 420);
  await page.keyboard.up('Space');
  await page.mouse.click(420, 420);
  await expect(page.locator('.artwork [data-object-type="arc"]')).toHaveCount(
    1,
  );
  await page.mouse.click(500, 400);
  await activate(page, 'Start–end arc');
  await page.mouse.click(550, 400);
  await page.mouse.click(650, 400);
  await page.mouse.click(600, 450);
  await expect(page.locator('.artwork [data-object-type="arc"]')).toHaveCount(
    2,
  );
});

/** Returns the screen centre of a circular arc's named handle. */
async function arcControl(page: Page, name: string): Promise<[number, number]> {
  const box = await page
    .locator(`.arc-control[data-arc-handle="${name}"]`)
    .boundingBox();
  if (!box) throw new Error(`Missing ${name} handle`);
  return [box.x + box.width / 2, box.y + box.height / 2];
}

test('edits circular arcs with direct controls and restores cancelled gestures', async ({
  page,
}) => {
  await page.goto('/');
  await activate(page, 'Centre arc');
  await drag(page, 300, 250, 350, 250);
  await activateSelect(page);
  await page.mouse.click(300, 200);
  await expect(page.locator('.arc-control:visible')).toHaveCount(4);
  await expect(page.locator('.arc-control-label:visible')).toHaveText([
    'Move',
    'Rotate',
    'Sweep',
    'Radius',
  ]);
  const shape = page.locator('.artwork [data-object-type="arc"]');
  const original = await shape.getAttribute('d');
  let [x, y] = await arcControl(page, 'move');
  await drag(page, x, y, x + 20, y + 15);
  expect(await shape.getAttribute('d')).not.toBe(original);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(shape).toHaveAttribute('d', original!);
  [x, y] = await arcControl(page, 'radius');
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y - 30);
  expect(await shape.getAttribute('d')).not.toBe(original);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(shape).toHaveAttribute('d', original!);
  [x, y] = await arcControl(page, 'rotate');
  await page.keyboard.down('Shift');
  await drag(page, x, y, 300, 200);
  await page.keyboard.up('Shift');
  await page.getByRole('button', { name: 'Properties', exact: true }).click();
  await expect(page.getByLabel('Start angle (°)')).toHaveValue('270');
  await page.getByRole('button', { name: 'Properties', exact: true }).click();
  [x, y] = await arcControl(page, 'sweep');
  const beforeSweep = await shape.getAttribute('d');
  await drag(page, x, y, 350, 250);
  expect(await shape.getAttribute('d')).not.toBe(beforeSweep);
});

test('edits exact arc properties and undoes sweep changes', async ({
  page,
}) => {
  await page.goto('/');
  await activate(page, 'Centre arc');
  await drag(page, 300, 250, 350, 250);
  await activateSelect(page);
  await page.mouse.click(300, 200);
  await page.getByRole('button', { name: 'Properties', exact: true }).click();
  const radius = page.getByLabel('Arc radius (mm)');
  await expect(radius).toHaveValue('5');
  await radius.fill('80.125');
  await radius.dispatchEvent('change');
  const start = page.getByLabel('Start angle (°)');
  await start.fill('45');
  await start.dispatchEvent('change');
  const sweep = page.getByLabel('Sweep (°)');
  await sweep.fill('120');
  await sweep.dispatchEvent('change');
  await expect(page.getByLabel('Centre X')).toHaveValue('30');
  await expect(page.getByLabel('Centre Y')).toHaveValue('25');
  await expect(
    page.getByRole('button', { name: 'Semicircle 180°' }),
  ).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Flip arc' })).toHaveCount(0);
  await sweep.fill('-120');
  await sweep.dispatchEvent('change');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await page.getByRole('button', { name: 'Properties', exact: true }).click();
  await expect(page.getByLabel('Sweep (°)')).toHaveValue('120');
  await expect(page.getByLabel('Arc radius (mm)')).toHaveValue('80.125');
  await expect(page.getByLabel('Start angle (°)')).toHaveValue('45');
  const width = page.getByLabel('Width', { exact: true });
  await width.fill('120');
  await width.dispatchEvent('change');
  await expect(page.locator('.selection-overlay')).toBeVisible();
  await expect(page.getByLabel('Arc radius (mm)')).not.toHaveValue('80.125');
});

test('keeps arc handles screen-sized and usable after pan and zoom', async ({
  page,
}) => {
  await page.goto('/');
  await activate(page, 'Centre arc');
  await drag(page, 300, 250, 350, 250);
  await activateSelect(page);
  await page.mouse.click(300, 200);
  await page.locator('.workspace').focus();
  const move = page.locator('.arc-control[data-arc-handle="move"]');
  const before = await move.boundingBox();
  await page.mouse.move(600, 400);
  await page.mouse.wheel(0, -180);
  await page.keyboard.down('Space');
  await drag(page, 600, 400, 625, 415);
  await page.keyboard.up('Space');
  const after = await move.boundingBox();
  expect(after!.width).toBeCloseTo(before!.width, 1);
  const [x, y] = await arcControl(page, 'move');
  const shape = page.locator('.artwork [data-object-type="arc"]');
  const original = await shape.getAttribute('d');
  await drag(page, x, y, x + 20, y + 10);
  expect(await shape.getAttribute('d')).not.toBe(original);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(shape).toHaveAttribute('d', original!);
});

test('keeps arc handles at fixed screen angles as the arc rotates and the view zooms', async ({
  page,
}) => {
  await page.goto('/');
  await activate(page, 'Centre arc');
  await drag(page, 300, 250, 350, 250);
  await activateSelect(page);
  await page.mouse.click(300, 200);
  /** Measures each handle's screen-space rotation from its SVG transform. */
  async function angle(name: string): Promise<number> {
    return page
      .locator(`.arc-control[data-arc-handle="${name}"]`)
      .evaluate((element) => {
        const matrix = (element as SVGGraphicsElement).getScreenCTM();
        if (!matrix) throw new Error('Missing handle transform');
        return (Math.atan2(matrix.b, matrix.a) * 180) / Math.PI;
      });
  }
  const start = await arcControl(page, 'rotate');
  await drag(page, ...start, 330, 205);
  expect(await angle('rotate')).toBeCloseTo(0, 6);
  expect(await angle('sweep')).toBeCloseTo(0, 6);
  expect(await angle('radius')).toBeCloseTo(45, 6);
  await page.mouse.move(600, 400);
  await page.mouse.wheel(0, -150);
  expect(await angle('rotate')).toBeCloseTo(0, 6);
  expect(await angle('sweep')).toBeCloseTo(0, 6);
  expect(await angle('radius')).toBeCloseTo(45, 6);
});

test('keeps each arc handle attached to the same point as the arc rotates', async ({
  page,
}) => {
  await page.goto('/');
  await activate(page, 'Centre arc');
  await drag(page, 300, 250, 350, 250);
  await activateSelect(page);
  await page.mouse.click(300, 200);
  const names = ['rotate', 'sweep', 'radius'] as const;
  const centre = await arcControl(page, 'move');
  const before = await Promise.all(names.map((name) => arcControl(page, name)));
  await drag(page, ...before[0], 300, 200);
  const centreAfter = await arcControl(page, 'move');
  const after = await Promise.all(names.map((name) => arcControl(page, name)));
  expect(centreAfter[0]).toBeCloseTo(centre[0], 3);
  expect(centreAfter[1]).toBeCloseTo(centre[1], 3);
  // A quarter turn applies the same rotation to each point on the arc.
  for (let i = 0; i < names.length; i++) {
    const dx = before[i][0] - centre[0],
      dy = before[i][1] - centre[1];
    expect(after[i][0] - centre[0]).toBeCloseTo(-dy, 3);
    expect(after[i][1] - centre[1]).toBeCloseTo(dx, 3);
  }
});

test('double-clicking the centre enters full transform mode without an edit', async ({
  page,
}) => {
  await page.goto('/');
  await activate(page, 'Centre arc');
  await drag(page, 300, 250, 350, 250);
  await expect(page.locator('.selection-overlay')).toBeHidden();
  await activateSelect(page);
  await page.mouse.click(300, 200);
  await expect(page.locator('.arc-control:visible')).toHaveCount(4);
  const shape = page.locator('.artwork [data-object-type="arc"]');
  const original = await shape.getAttribute('d');
  const centre = await arcControl(page, 'move');
  await page.mouse.dblclick(...centre);
  await expect(
    page.getByRole('button', { name: 'Select', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.arc-control:visible')).toHaveCount(0);
  await expect(page.locator('.selection-handle:visible')).toHaveCount(9);
  await expect(shape).toHaveAttribute('d', original!);
  await page.keyboard.press('Escape');
  await expect(page.locator('.arc-control:visible')).toHaveCount(4);
  await expect(page.locator('.selection-handle:visible')).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(shape).toHaveCount(0);
});

test('full arc transform mode resizes, cancels and undoes without losing arc geometry', async ({
  page,
}) => {
  await page.goto('/');
  await activate(page, 'Centre arc');
  await drag(page, 300, 250, 350, 250);
  await activateSelect(page);
  await page.mouse.click(300, 200);
  const shape = page.locator('.artwork [data-object-type="arc"]');
  const original = await shape.getAttribute('d');
  const centre = await arcControl(page, 'move');
  await page.mouse.click(...centre);
  await expect(page.locator('.arc-control:visible')).toHaveCount(4);
  await page.mouse.dblclick(500, 200);
  await expect(page.locator('.selection-handle:visible')).toHaveCount(0);
  // Reselect the outline after the empty-canvas click and double-click the centre.
  await page.mouse.click(300, 200);
  const selectedCentre = await arcControl(page, 'move');
  await page.mouse.dblclick(...selectedCentre);
  const handle = page.locator('.selection-handle:nth-of-type(6)');
  const box = await handle.boundingBox();
  if (!box) throw new Error('Missing full transform handle');
  const hx = box.x + box.width / 2,
    hy = box.y + box.height / 2;
  await page.mouse.move(hx, hy);
  await page.mouse.down();
  await page.mouse.move(hx + 30, hy + 20);
  expect(await shape.getAttribute('d')).not.toBe(original);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(shape).toHaveAttribute('d', original!);
  await drag(page, hx, hy, hx + 30, hy + 20);
  expect(await shape.getAttribute('d')).not.toBe(original);
  await expect(shape).toHaveAttribute('d', / A /);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(shape).toHaveAttribute('d', original!);
});

test('full arc transform mode uses the normal rotation handle', async ({
  page,
}) => {
  await page.goto('/');
  await activate(page, 'Centre arc');
  await drag(page, 300, 250, 350, 250);
  await activateSelect(page);
  await page.mouse.click(300, 200);
  await page.mouse.dblclick(...(await arcControl(page, 'move')));
  const shape = page.locator('.artwork [data-object-type="arc"]');
  const original = await shape.getAttribute('transform');
  const knob = await page
    .locator('.selection-handle:is(circle):visible')
    .boundingBox();
  const frame = await page.locator('.selection-outline:visible').boundingBox();
  if (!knob || !frame)
    throw new Error('Missing full transform rotation control');
  const kx = knob.x + knob.width / 2,
    ky = knob.y + knob.height / 2;
  const cx = frame.x + frame.width / 2,
    cy = frame.y + frame.height / 2;
  await drag(page, kx, ky, cx + 60, cy);
  expect(await shape.getAttribute('transform')).not.toBe(original);
  await page.keyboard.press('Escape');
  await expect(page.locator('.arc-control:visible')).toHaveCount(4);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(shape).toHaveAttribute('transform', original!);
});

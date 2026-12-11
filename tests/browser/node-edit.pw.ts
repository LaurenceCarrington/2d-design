// Exercises node gestures, history and precise Bézier handles in a real browser.
import { expect, test, type Page } from '@playwright/test';
import { installMockFileSystem } from './file-system-helper';
import { editablePath, cubicAt } from '../../src/geometry/node-edit';
import type { RectangleObject } from '../../src/document/document';
/** Drags one canvas point with pointer movement. */
async function drag(
  page: Page,
  x: number,
  y: number,
  tx: number,
  ty: number,
): Promise<void> {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(tx, ty, { steps: 5 });
  await page.mouse.up();
}
/** Returns the screen centre of a node decoration. */
async function centre(
  page: Page,
  selector: string,
): Promise<{ x: number; y: number }> {
  const box = await page.locator(selector).boundingBox();
  if (!box) throw new Error('Missing node');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Checks screen-space node coordinates without requiring exact SVG float rounding. */
async function expectCentre(
  page: Page,
  selector: string,
  x: number,
  y: number,
): Promise<void> {
  const actual = await centre(page, selector);
  expect(actual.x).toBeCloseTo(x, 3);
  expect(actual.y).toBeCloseTo(y, 3);
}

test('moves, inserts and removes rectangle nodes with cancellation and history', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await drag(page, 300, 250, 400, 350);
  const rectangle = page.locator('.artwork rect');
  const id = await rectangle.getAttribute('data-object-id');
  await page.getByRole('button', { name: 'Select', exact: true }).click();
  await page.getByRole('button', { name: 'Node Editing', exact: true }).click();
  await page.mouse.click(350, 250);
  await expect(page.locator('.node-edit-handle')).toHaveCount(4);
  await drag(page, 300, 250, 280, 220);
  const path = page.locator('.artwork [data-object-type="path"]');
  await expect(path).toHaveCount(1);
  await expect(path).toHaveAttribute('data-object-id', id!);
  const after = await path.getAttribute('d');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(page.locator('.artwork rect')).toHaveCount(1);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect(path).toHaveAttribute('d', after!);
  await page.mouse.dblclick(350, 350);
  await expect(page.locator('.node-edit-handle')).toHaveCount(5);
  await page.keyboard.press('Backspace');
  await expect(page.locator('.node-edit-handle')).toHaveCount(4);
  const original = await path.getAttribute('d');
  const n = await centre(page, '.node-edit-handle[data-node="0"]');
  await page.mouse.move(n.x, n.y);
  await page.mouse.down();
  await page.mouse.move(n.x - 25, n.y - 15);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(path).toHaveAttribute('d', original!);
  await page.mouse.move(650, 400);
  await page.keyboard.down('Space');
  await page.mouse.down();
  await page.mouse.move(700, 430);
  await page.mouse.up();
  await page.keyboard.up('Space');
  await page.mouse.wheel(0, -200);
  const moved = await centre(page, '.node-edit-handle[data-node="0"]');
  await drag(page, moved.x, moved.y, moved.x + 20, moved.y + 20);
  expect(await path.getAttribute('d')).not.toBe(original);
});

test('edits a legacy Bézier heart without approximating its curves', async ({
  page,
}) => {
  await installMockFileSystem(page, false);
  await page.goto('/');
  const project = {
    format: '2d-design',
    version: 10,
    name: 'Curves',
    unit: 'mm',
    activeLayerId: 'layer-1',
    layers: [{ id: 'layer-1', name: 'Layer 1', type: 'artwork' }],
    objects: [
      {
        id: 'heart',
        type: 'heart',
        layerId: 'layer-1',
        name: 'Heart 1',
        x: 30,
        y: 20,
        width: 20,
        height: 20,
        rotation: 0,
      },
    ],
  };
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Open', exact: true }).click(),
  ]);
  await chooser.setFiles({
    name: 'curve.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(project)),
  });
  const opened = page.getByRole('region', { name: 'Curves', exact: true });
  await expect(opened).toBeVisible();
  await opened.getByRole('button', { name: 'Select', exact: true }).click();
  await opened
    .getByRole('button', { name: 'Node Editing', exact: true })
    .click();
  // The bottom point is on the exact heart outline.
  await page.mouse.click(400, 400);
  await expect(
    page.locator('.document-editor:not([hidden]) .node-edit-handle'),
  ).toHaveCount(6);
  const node = await centre(
    page,
    '.document-editor:not([hidden]) .node-edit-handle[data-node="3"]',
  );
  await page.mouse.click(node.x, node.y);
  const control = page.locator(
    '.document-editor:not([hidden]) .node-control-handle[data-node-control="in"]',
  );
  await expect(control).toBeVisible();
  const pos = await centre(
    page,
    '.document-editor:not([hidden]) .node-control-handle[data-node-control="in"]',
  );
  await drag(page, pos.x, pos.y, pos.x + 15, pos.y - 10);
  const shape = page.locator(
    '.document-editor:not([hidden]) .artwork [data-object-type="path"]',
  );
  await expect(shape).toHaveCount(1);
  await expect(shape).toHaveAttribute('d', /C /);
  const source = editablePath(project.objects[0] as RectangleObject)!;
  const first = source.nodes[0],
    second = source.nodes[1];
  const middle = cubicAt([first, first.out!, second.in!, second], 0.5);
  await page.mouse.dblclick(middle.x * 10, middle.y * 10);
  await expect(
    page.locator('.document-editor:not([hidden]) .node-edit-handle'),
  ).toHaveCount(7);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(
    page.locator('.document-editor:not([hidden]) .node-edit-handle'),
  ).toHaveCount(6);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(
    page.locator(
      '.document-editor:not([hidden]) .artwork [data-object-type="heart"]',
    ),
  ).toHaveCount(1);
});

test('snaps a dragged node to another object without snapping to itself', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await settings.getByRole('button', { name: 'Snapping', exact: true }).click();
  await settings.getByRole('checkbox', { name: 'Snap to grid' }).uncheck();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await drag(page, 400, 300, 500, 400);
  await drag(page, 200, 200, 250, 250);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await settings.getByRole('button', { name: 'Snapping', exact: true }).click();
  await settings.getByRole('checkbox', { name: 'Snap to objects' }).check();
  await settings
    .getByRole('checkbox', { name: 'Nearest', exact: true })
    .uncheck();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Select', exact: true }).click();
  await page.getByRole('button', { name: 'Node Editing', exact: true }).click();
  await page.mouse.click(225, 200);
  await page.mouse.move(250, 250);
  await page.mouse.down();
  await page.mouse.move(398, 302);
  const marker = page.locator('.grid-snap-indicator');
  await expect(marker).toHaveAttribute('cx', '40');
  await expect(marker).toHaveAttribute('cy', '30');
  await page.mouse.up();
  const node = await centre(page, '.node-edit-handle[data-node="2"]');
  expect(node.x).toBeCloseTo(400);
  expect(node.y).toBeCloseTo(300);
});

test('shift-selects nodes and moves them together with one undo', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await drag(page, 300, 250, 400, 350);
  await page.getByRole('button', { name: 'Select', exact: true }).click();
  await page.getByRole('button', { name: 'Node Editing', exact: true }).click();
  await page.mouse.click(350, 250);
  await page.mouse.click(300, 250);
  await page.keyboard.down('Shift');
  await page.mouse.click(400, 250);
  await page.keyboard.up('Shift');
  const selected = page.locator('.node-edit-handle.is-active');
  await expect(selected).toHaveCount(2);
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(323, 278);
  const marker = page.locator('.grid-snap-indicator');
  await expect(marker).toHaveAttribute('cx', '32');
  await expect(marker).toHaveAttribute('cy', '28');
  await page.mouse.up();
  await expectCentre(page, '.node-edit-handle[data-node="0"]', 320, 280);
  await expectCentre(page, '.node-edit-handle[data-node="1"]', 420, 280);
  await expectCentre(page, '.node-edit-handle[data-node="2"]', 400, 350);
  await expect(selected).toHaveCount(2);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(page.locator('.artwork rect')).toHaveCount(1);
  await expectCentre(page, '.node-edit-handle[data-node="0"]', 300, 250);
  await expectCentre(page, '.node-edit-handle[data-node="1"]', 400, 250);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expectCentre(page, '.node-edit-handle[data-node="0"]', 320, 280);
  await page.keyboard.down('Shift');
  await page.mouse.click(420, 280);
  await page.keyboard.up('Shift');
  await expect(selected).toHaveCount(1);
  await expect(page.locator('.node-edit-handle[data-node="0"]')).toHaveClass(
    /is-active/,
  );
});

test('selects nodes with a marquee, adds to it with Shift and cancels a group drag', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await drag(page, 300, 250, 400, 350);
  await page.getByRole('button', { name: 'Select', exact: true }).click();
  await page.getByRole('button', { name: 'Node Editing', exact: true }).click();
  await page.mouse.click(350, 250);
  await page.mouse.move(275, 225);
  await page.mouse.down();
  await page.mouse.move(425, 275);
  await expect(page.locator('.node-edit-marquee')).toBeVisible();
  await expect(page.locator('.node-edit-handle.is-active')).toHaveCount(2);
  await page.mouse.up();
  await expect(page.locator('.node-edit-marquee')).toBeHidden();
  await page.keyboard.down('Shift');
  await drag(page, 375, 325, 425, 375);
  await page.keyboard.up('Shift');
  await expect(page.locator('.node-edit-handle.is-active')).toHaveCount(3);
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(320, 270);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(page.locator('.artwork rect')).toHaveCount(1);
  await expectCentre(page, '.node-edit-handle[data-node="0"]', 300, 250);
  await expect(page.locator('.node-edit-handle.is-active')).toHaveCount(3);
  await page.mouse.move(275, 225);
  await page.mouse.down();
  await page.mouse.move(325, 275);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(page.locator('.node-edit-marquee')).toBeHidden();
  await expect(page.locator('.node-edit-handle.is-active')).toHaveCount(3);
});

test('deletes selected nodes together and refuses to invalidate a path', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Polygon', exact: true }).click();
  await drag(page, 400, 350, 500, 350);
  await page.getByRole('button', { name: 'Select', exact: true }).click();
  await page.getByRole('button', { name: 'Node Editing', exact: true }).click();
  await page.mouse.click(475, 307);
  await expect(page.locator('.node-edit-handle')).toHaveCount(6);
  await drag(page, 430, 325, 520, 455);
  await expect(page.locator('.node-edit-handle.is-active')).toHaveCount(2);
  await page.keyboard.press('Delete');
  await expect(page.locator('.node-edit-handle')).toHaveCount(4);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(page.locator('.node-edit-handle')).toHaveCount(6);
  await drag(page, 280, 230, 520, 470);
  await expect(page.locator('.node-edit-handle.is-active')).toHaveCount(6);
  await page.keyboard.press('Delete');
  await expect(page.locator('.node-edit-handle')).toHaveCount(6);
  await expect(page.locator('.artwork [data-object-id]')).toHaveCount(1);
});

// Exercises node-type and path actions in the contextual selection bar.
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  installMockFileSystem,
  saveAndRead,
  type MockFileState,
} from './file-system-helper';

/** Opens node editing on a freshly drawn rectangle. */
async function editRectangle(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(400, 350);
  await page.mouse.up();
  await page.getByRole('button', { name: 'Select', exact: true }).click();
  await page.getByRole('button', { name: 'Node Editing', exact: true }).click();
  await page.mouse.click(350, 250);
}

/** Gets the screen centre of a rendered node or control. */
async function centre(locator: Locator): Promise<{ x: number; y: number }> {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test('shows common node options and preserves symmetric handles through save and reopen', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  await editRectangle(page);
  const bar = page.getByRole('group', { name: 'Selection bar' });
  const corner = bar.getByRole('button', { name: 'Make nodes corner' });
  const smooth = bar.getByRole('button', { name: 'Make nodes smooth' });
  const lastAction = bar.getByRole('button', { name: 'Select all nodes' });
  await expect(corner).toBeDisabled();
  await expect(smooth).toBeDisabled();
  await page.mouse.click(300, 250);
  await expect(corner).toHaveAttribute('aria-pressed', 'true');
  await smooth.click();
  await expect(smooth).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.node-control-handle')).toHaveCount(2);
  await expect(bar.getByRole('button', { name: 'Close path' })).toHaveCount(0);
  expect(
    await bar
      .locator('button:visible')
      .evaluateAll((buttons) =>
        buttons.map((button) => button.getAttribute('aria-label')),
      ),
  ).toEqual([
    'Make nodes corner',
    'Make nodes smooth',
    'Chamfer',
    'Fillet',
    'Split path',
    'Delete node',
    'Make nodes symmetric',
    'Straighten selected segments',
    'Reverse path direction',
    'Select all nodes',
  ]);
  const icons = await bar
    .locator('.selection-bar-node-options > button svg')
    .evaluateAll((elements) =>
      elements.map((element) => ({
        viewBox: element.getAttribute('viewBox'),
        width: element.getAttribute('width'),
        height: element.getAttribute('height'),
        decorative: element.getAttribute('aria-hidden'),
        geometry: element.innerHTML,
      })),
    );
  expect(icons).toHaveLength(10);
  expect(new Set(icons.map((icon) => icon.geometry)).size).toBe(10);
  expect(
    icons.every(
      (icon) =>
        icon.viewBox === '0 0 256 256' &&
        icon.width === '16' &&
        icon.height === '16' &&
        icon.decorative === 'true',
    ),
  ).toBe(true);
  const bounds = (await bar.boundingBox())!;
  const region = bar.locator('.selection-bar-node-options');
  const overflow = await region.evaluate(
    (element) => element.scrollWidth - element.clientWidth,
  );
  expect(overflow).toBe(0);
  const grip = (await bar.locator('.selection-bar-grip').boundingBox())!;
  const first = (await corner.boundingBox())!;
  const middle = (await smooth.boundingBox())!;
  const last = (await lastAction.boundingBox())!;
  expect(grip.x - bounds.x).toBe(4);
  expect(first.y - bounds.y).toBe(4);
  expect(bounds.y + bounds.height - first.y - first.height).toBe(4);
  expect(bounds.x + bounds.width - last.x - last.width).toBe(4);
  expect(first.x - (grip.x + grip.width)).toBe(4);
  expect(middle.x - (first.x + first.width)).toBe(4);
  const third = (await bar
    .getByRole('button', { name: 'Chamfer' })
    .boundingBox())!;
  expect(third.x - (middle.x + middle.width)).toBe(4);
  for (const button of [corner, smooth, lastAction]) {
    const box = (await button.boundingBox())!;
    const icon = (await button.locator('svg').boundingBox())!;
    expect(box.width).toBe(24);
    expect(box.height).toBe(24);
    expect(icon.x - box.x).toBe(4);
    expect(icon.y - box.y).toBe(4);
    expect(box.x + box.width - icon.x - icon.width).toBe(4);
    expect(box.y + box.height - icon.y - icon.height).toBe(4);
  }
  expect(
    await lastAction.evaluate(
      (element) => getComputedStyle(element).borderRadius,
    ),
  ).toBe('8px');
  expect(
    await smooth.evaluate(
      (element) => getComputedStyle(element).backgroundColor,
    ),
  ).not.toBe('rgba(0, 0, 0, 0)');
  await lastAction.hover();
  expect(
    await lastAction.evaluate(
      (element) => getComputedStyle(element).backgroundColor,
    ),
  ).not.toBe('rgba(0, 0, 0, 0)');
  await corner.click();
  await expect(corner).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.node-control-handle')).toHaveCount(0);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(smooth).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.node-control-handle')).toHaveCount(2);
  await bar.getByRole('button', { name: 'Make nodes symmetric' }).click();
  const node = page.locator('.node-edit-handle[data-node="0"]');
  const outgoing = page.locator(
    '.node-control-handle[data-node-control="out"]',
  );
  const incoming = page.locator('.node-control-handle[data-node-control="in"]');
  const pos = await centre(outgoing);
  await page.mouse.move(pos.x, pos.y);
  await page.mouse.down();
  await page.mouse.move(350, 220);
  await page.mouse.up();
  const anchor = await centre(node),
    a = await centre(outgoing),
    b = await centre(incoming);
  expect(a.x + b.x).toBeCloseTo(2 * anchor.x, 3);
  expect(a.y + b.y).toBeCloseTo(2 * anchor.y, 3);
  const saved = await saveAndRead(page);
  const project = JSON.parse(saved.contents);
  expect(project.version).toBe(21);
  expect(project.objects[0].nodes[0].kind).toBe('symmetric');
  await page.evaluate((file) => {
    (
      window as unknown as { __projectTestFiles: MockFileState }
    ).__projectTestFiles.nextOpen = {
      name: file.filename,
      contents: file.contents,
    };
  }, saved);
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  const active = page.locator('#document-panel-2');
  await expect(active).toBeVisible();
  await active.getByRole('button', { name: 'Select', exact: true }).click();
  await active
    .getByRole('button', { name: 'Node Editing', exact: true })
    .click();
  await page.mouse.click(anchor.x, anchor.y);
  await page.mouse.click(anchor.x, anchor.y);
  const out2 = active.locator('.node-control-handle[data-node-control="out"]');
  const in2 = active.locator('.node-control-handle[data-node-control="in"]');
  await expect(out2).toBeVisible();
  const start = await centre(out2);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(360, 210);
  await page.mouse.up();
  const outPos = await centre(out2),
    inPos = await centre(in2);
  expect(outPos.x + inPos.x).toBeCloseTo(2 * anchor.x, 3);
  expect(outPos.y + inPos.y).toBeCloseTo(2 * anchor.y, 3);
});

test('keeps node actions accessible with keyboard and in narrow windows', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Not now' }).click();
  await editRectangle(page);
  const bar = page.getByRole('group', { name: 'Selection bar' });
  const reverse = bar.getByRole('button', { name: 'Reverse path direction' });
  const selectAll = bar.getByRole('button', { name: 'Select all nodes' });
  const straighten = bar.getByRole('button', {
    name: 'Straighten selected segments',
  });
  await expect(
    bar.getByRole('button', { name: 'Make nodes symmetric' }),
  ).toBeDisabled();
  await expect(straighten).toBeDisabled();
  await expect(
    bar.getByRole('button', { name: 'More node options' }),
  ).toHaveCount(0);
  await reverse.focus();
  await page.keyboard.press('Tab');
  await expect(selectAll).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.node-edit-handle.is-active')).toHaveCount(4);
  await bar.getByRole('button', { name: 'Make nodes smooth' }).click();
  await expect(straighten).toBeEnabled();
  await straighten.click();
  const path = page.locator('.artwork [data-object-type="path"]');
  await expect(path).not.toHaveAttribute('d', / C /);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(path).toHaveAttribute('d', / C /);
  await page.setViewportSize({ width: 200, height: 400 });
  await expect
    .poll(async () => {
      const rect = await bar.boundingBox();
      return rect ? rect.x + rect.width : Infinity;
    })
    .toBeLessThanOrEqual(200);
  const bounds = (await bar.boundingBox())!;
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  for (const control of ['.top-controls', '.top-right-controls']) {
    const other = (await page
      .locator(`.document-editor:not([hidden]) ${control}`)
      .boundingBox())!;
    const overlap =
      bounds.x < other.x + other.width &&
      bounds.x + bounds.width > other.x &&
      bounds.y < other.y + other.height &&
      bounds.y + bounds.height > other.y;
    expect(overlap).toBe(false);
  }
  await selectAll.focus();
  const region = bar.locator('.selection-bar-node-options');
  await expect
    .poll(async () => region.evaluate((element) => element.scrollLeft))
    .toBeGreaterThan(0);
  const regionBox = (await region.boundingBox())!;
  const lastBox = (await selectAll.boundingBox())!;
  expect(lastBox.x + lastBox.width).toBeLessThanOrEqual(
    regionBox.x + regionBox.width + 0.5,
  );
  await region.evaluate((element) => {
    element.scrollLeft = 0;
  });
  const viewBox = await page.locator('.workspace').getAttribute('viewBox');
  await page.mouse.move(
    regionBox.x + regionBox.width / 2,
    regionBox.y + regionBox.height / 2,
  );
  await page.mouse.wheel(0, 120);
  await expect
    .poll(async () => region.evaluate((element) => element.scrollLeft))
    .toBeGreaterThan(0);
  await expect(page.locator('.workspace')).toHaveAttribute('viewBox', viewBox!);
});

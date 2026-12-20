// Exercises shape creation and canvas-aligned transformations in a real browser.
import { expect, test, type Page } from '@playwright/test';
import { disableGridSnap } from './grid-helper';
import { activateSelect } from './select-tool-helper';

/** Activates a named Shapes menu tool. */
async function tool(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Shapes' }).click();
  await page.getByRole('button', { name, exact: true }).click();
}
/** Draws with the pointer in CSS screen pixels. */
async function drag(
  page: Page,
  from: [number, number],
  to: [number, number],
): Promise<void> {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 5 });
  await page.mouse.up();
}
/** Returns the on-screen centre of an SVG decoration. */
async function centre(page: Page, selector: string): Promise<[number, number]> {
  const box = await page.locator(selector).boundingBox();
  if (!box) throw new Error(`Missing ${selector}`);
  return [box.x + box.width / 2, box.y + box.height / 2];
}

test('Shift drawing and polygon properties', async ({ page }) => {
  await disableGridSnap(page);
  await page.goto('/');
  await tool(page, 'Ellipse');
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(380, 290);
  await page.keyboard.down('Shift');
  const preview = page.locator('.shape-preview ellipse');
  await expect(preview).toHaveAttribute(
    'rx',
    (await preview.getAttribute('ry')) as string,
  );
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await expect(page.locator('.artwork ellipse')).toHaveCount(1);
  await tool(page, 'Polygon');
  await page.keyboard.press('ArrowUp');
  await page.getByRole('button', { name: 'Properties', exact: true }).click();
  await expect(page.getByText('No object selected')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add to canvas' })).toHaveCount(
    0,
  );
  await drag(page, [220, 145], [270, 145]);
  await expect(page.locator('.artwork path')).toHaveCount(1);
  await activateSelect(page);
  await page.mouse.click(270, 145);
  await expect(
    page.getByRole('region', { name: 'Properties menu' }),
  ).toBeVisible();
  await expect(page.getByLabel('Sides / points')).toHaveValue('7');
  await page.getByLabel('Sides / points').fill('8');
  await page.getByLabel('Sides / points').blur();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(
    page.getByRole('region', { name: 'Properties menu' }),
  ).toBeVisible();
  await expect(page.getByLabel('Sides / points')).toHaveValue('7');
});

test('rotate then resize one shape and resize a mixed group after zoom and pan', async ({
  page,
}) => {
  await page.goto('/');
  await tool(page, 'Rectangle');
  await drag(page, [300, 250], [400, 310]);
  await activateSelect(page);
  await page.mouse.click(350, 250);
  await expect(page.locator('.selection-object-outline')).toHaveCount(0);
  const rotation = await centre(page, '.selection-overlay circle');
  const box = await page.locator('.selection-outline').boundingBox();
  if (!box) throw new Error('Missing selection bounds');
  await drag(page, rotation, [
    box.x + box.width / 2 + 80 / Math.SQRT2,
    box.y + box.height / 2 - 80 / Math.SQRT2,
  ]);
  const afterRotation = await page.locator('.selection-outline').boundingBox();
  if (!afterRotation) throw new Error('Missing rotated bounds');
  // The visible bounding box includes its one-pixel stroke.
  expect(afterRotation.width).toBeCloseTo(160 / Math.SQRT2 + 1, 0);
  const corner = await centre(page, '.selection-handle:nth-of-type(6)');
  await drag(page, corner, [corner[0] + 20, corner[1] + 10]);
  await expect(page.locator('.artwork rect')).toHaveAttribute(
    'transform',
    /matrix\(1 0/,
  );
  await tool(page, 'Rectangle');
  await drag(page, [500, 300], [580, 350]);
  await activateSelect(page);
  await drag(page, [240, 180], [650, 450]);
  await expect(page.locator('.selection-handle')).toHaveCount(9);
  const individualBoxes = page.locator('.selection-object-outline');
  await expect(individualBoxes).toHaveCount(2);
  await expect(individualBoxes.first()).toHaveCSS('opacity', '0.35');
  await expect(individualBoxes.first()).toHaveCSS(
    'vector-effect',
    'non-scaling-stroke',
  );
  const firstBounds = await individualBoxes
    .first()
    .evaluate((box) =>
      ['x', 'y', 'width', 'height'].map((name) =>
        Number(box.getAttribute(name)),
      ),
    );
  const groupBefore = await page.locator('.selection-outline').boundingBox();
  if (!groupBefore) throw new Error('Missing group bounds');
  expect(groupBefore.width).toBeGreaterThan(250);
  const objectsBefore = await page
    .locator('.artwork rect')
    .evaluateAll((items) =>
      items.map((item) => item.getAttribute('transform')),
    );
  const anchorBefore = [
    Number(await page.locator('.selection-outline').getAttribute('x')),
    Number(await page.locator('.selection-outline').getAttribute('y')),
  ];
  await page.mouse.move(700, 400);
  await page.mouse.wheel(0, -100);
  await page.keyboard.down('Space');
  await drag(page, [700, 400], [720, 420]);
  await page.keyboard.up('Space');
  expect(
    await individualBoxes
      .first()
      .evaluate((box) =>
        ['x', 'y', 'width', 'height'].map((name) =>
          Number(box.getAttribute(name)),
        ),
      ),
  ).toEqual(firstBounds);
  const handle = await centre(page, '.selection-handle:nth-of-type(6)');
  const handleBox = await page
    .locator('.selection-handle')
    .first()
    .boundingBox();
  expect(handleBox!.width).toBeCloseTo(9, 0);
  await drag(page, handle, [handle[0] + 35, handle[1] + 15]);
  const groupAfter = await page.locator('.selection-outline').boundingBox();
  expect(groupAfter!.width).toBeGreaterThan(groupBefore.width);
  const objectsAfter = await page
    .locator('.artwork rect')
    .evaluateAll((items) =>
      items.map((item) => item.getAttribute('transform')),
    );
  expect(objectsAfter[0]).not.toBe(objectsBefore[0]);
  expect(objectsAfter[1]).not.toBe(objectsBefore[1]);
  expect(
    await individualBoxes
      .first()
      .evaluate((box) =>
        ['x', 'y', 'width', 'height'].map((name) =>
          Number(box.getAttribute(name)),
        ),
      ),
  ).not.toEqual(firstBounds);
  expect(
    Number(await page.locator('.selection-outline').getAttribute('x')),
  ).toBeCloseTo(anchorBefore[0], 8);
  expect(
    Number(await page.locator('.selection-outline').getAttribute('y')),
  ).toBeCloseTo(anchorBefore[1], 8);
  await page.getByRole('button', { name: 'Undo' }).click();
});

test('shows individual bounds for selected horizontal and vertical lines', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Lines', exact: true }).click();
  await page.getByRole('button', { name: 'Line', exact: true }).click();
  await drag(page, [300, 250], [400, 250]);
  await drag(page, [500, 250], [500, 350]);
  await activateSelect(page);
  await drag(page, [250, 200], [550, 400]);
  const outlines = page.locator('.selection-object-outline');
  await expect(outlines).toHaveCount(2);
  await expect(outlines.first()).toHaveAttribute(
    'y1',
    (await outlines.first().getAttribute('y2')) as string,
  );
  await expect(outlines.last()).toHaveAttribute(
    'x1',
    (await outlines.last().getAttribute('x2')) as string,
  );
  await page.keyboard.press('Escape');
  await expect(outlines).toHaveCount(0);
});

test('centre gestures create circles, polygons and stars', async ({ page }) => {
  await page.goto('/');
  await tool(page, 'Circle');
  await drag(page, [300, 200], [330, 240]);
  const circle = page.locator('.artwork ellipse').first();
  await expect(circle).toHaveAttribute('cx', '30');
  await expect(circle).toHaveAttribute('cy', '20');
  await expect(circle).toHaveAttribute('rx', '5');
  await tool(page, 'Polygon');
  await drag(page, [450, 220], [490, 220]);
  await tool(page, 'Star');
  await drag(page, [550, 220], [590, 220]);
  await expect(page.locator('.artwork path')).toHaveCount(2);
  await page.getByRole('button', { name: 'Shapes' }).click();
  await expect(
    page.getByRole('button', { name: 'Heart', exact: true }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Shapes' }).click();
  await expect(page.getByRole('button', { name: 'Shapes' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('.selection-overlay')).toBeHidden();
});

test('Shift selection and Escape restore a shared live transform', async ({
  page,
}) => {
  await page.goto('/');
  await tool(page, 'Rectangle');
  await drag(page, [250, 250], [350, 310]);
  await drag(page, [450, 250], [550, 310]);
  await activateSelect(page);
  await page.mouse.click(280, 250);
  await page.keyboard.down('Shift');
  await page.mouse.click(480, 250);
  await page.keyboard.up('Shift');
  const first = page.locator('.artwork rect').first(),
    second = page.locator('.artwork rect').last();
  const before = [
    await first.getAttribute('transform'),
    await second.getAttribute('transform'),
  ];
  const handle = await centre(page, '.selection-handle:nth-of-type(6)');
  await page.mouse.move(...handle);
  await page.mouse.down();
  await page.mouse.move(handle[0] + 40, handle[1] + 20);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect(await first.getAttribute('transform')).toBe(before[0]);
  expect(await second.getAttribute('transform')).toBe(before[1]);
  await expect(page.locator('.selection-handle')).toHaveCount(9);
});

test('circle properties appear after selecting the drawn circle', async ({
  page,
}) => {
  await disableGridSnap(page);
  await page.goto('/');
  await tool(page, 'Circle');
  await page.getByRole('button', { name: 'Properties', exact: true }).click();
  await expect(page.getByText('No object selected')).toBeVisible();
  await drag(page, [360, 250], [396, 250]);
  expect(
    Number(await page.locator('.artwork ellipse').getAttribute('rx')),
  ).toBeCloseTo(3.6, 10);
  expect(
    Number(await page.locator('.artwork ellipse').getAttribute('ry')),
  ).toBeCloseTo(3.6, 10);
  await activateSelect(page);
  await page.mouse.click(396, 250);
  await expect(
    page.getByRole('region', { name: 'Properties menu' }),
  ).toBeVisible();
  await expect
    .poll(async () =>
      Number(await page.getByLabel('Width', { exact: true }).inputValue()),
    )
    .toBeCloseTo(7.2, 10);
  await expect
    .poll(async () =>
      Number(await page.getByLabel('Height', { exact: true }).inputValue()),
    )
    .toBeCloseTo(7.2, 10);
});

test('arrow keys change polygon sides and star points during drawing', async ({
  page,
}) => {
  await page.goto('/');
  for (const [name, initial, expected] of [
    ['Polygon', 6, 7],
    ['Star', 5, 6],
  ] as const) {
    await tool(page, name);
    await page.mouse.move(300, 300);
    await page.mouse.down();
    await page.mouse.move(350, 300);
    const preview = page.locator('.shape-preview path');
    /** Counts vertices represented by the live SVG path. */
    const vertices = async (): Promise<number> => {
      const path = await preview.getAttribute('d');
      return (path?.match(/\bL\b/g)?.length ?? 0) + 1;
    };
    expect(await vertices()).toBe(name === 'Star' ? initial * 2 : initial);
    await page.keyboard.press('ArrowUp');
    expect(await vertices()).toBe(name === 'Star' ? expected * 2 : expected);
    await page.keyboard.press('ArrowDown');
    expect(await vertices()).toBe(name === 'Star' ? initial * 2 : initial);
    await page.keyboard.press('ArrowUp');
    await page.mouse.up();
    const committed = page.locator('.artwork path').last();
    const path = await committed.getAttribute('d');
    expect((path?.match(/\bL\b/g)?.length ?? 0) + 1).toBe(
      name === 'Star' ? expected * 2 : expected,
    );
  }
});

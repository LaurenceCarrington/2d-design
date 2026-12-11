// Exercises grid-style choices and document-space snapping in the editor.
import { expect, test } from '@playwright/test';

test('renders, persists and snaps to each new grid style', async ({ page }) => {
  await page.goto('/');
  const canvas = page.locator('.workspace');
  const grid = canvas.locator('.canvas-grid');
  const marker = canvas.locator('.grid-snap-indicator');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await dialog.getByLabel('Grid spacing (mm)').fill('4');
  await dialog.getByLabel('Major interval (grid steps)').fill('3');
  await dialog.getByRole('button', { name: 'Snapping', exact: true }).click();
  await dialog.getByRole('checkbox', { name: 'Snap to grid' }).check();
  await dialog.getByRole('button', { name: 'Grid', exact: true }).click();
  const choices = [
    { name: 'Crosses', point: { x: 24, y: 20 }, width: 4, height: 4 },
    {
      name: 'Diagonal',
      point: { x: 5 * Math.SQRT2 * 4, y: 3 * Math.SQRT2 * 4 },
      width: Math.SQRT2 * 4,
      height: Math.SQRT2 * 4,
    },
    {
      name: 'Isometric',
      point: { x: 4 * Math.sqrt(3) * 4, y: 12 },
      width: Math.sqrt(3) * 4,
      height: 4,
    },
    {
      name: 'Triangular',
      point: { x: 24, y: 3 * Math.sqrt(3) * 4 },
      width: 4,
      height: Math.sqrt(3) * 4,
    },
    {
      name: 'Hexagonal',
      point: { x: 24, y: 3 * Math.sqrt(3) * 4 },
      width: 12,
      height: Math.sqrt(3) * 4,
    },
  ];
  for (const choice of choices) {
    await dialog.getByRole('button', { name: /^Appearance:/ }).click();
    await dialog
      .getByRole('option', { name: choice.name, exact: true })
      .click();
    const minor = grid.locator('pattern[data-grid-level="minor"]');
    expect(Number(await minor.getAttribute('width'))).toBeCloseTo(
      choice.width,
      10,
    );
    expect(Number(await minor.getAttribute('height'))).toBeCloseTo(
      choice.height,
      10,
    );
    await expect(minor.locator('path')).toHaveCount(1);
    await expect(
      grid.locator('pattern[data-grid-level="major"]'),
    ).toBeAttached();
    await dialog.getByRole('button', { name: 'Close settings' }).click();
    await page.getByRole('button', { name: 'Shapes', exact: true }).click();
    await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
    const view = (await canvas.getAttribute('viewBox'))!
      .split(/\s+/)
      .map(Number);
    const bounds = (await canvas.boundingBox())!;
    const scale = bounds.width / view[2];
    await page.mouse.move(
      bounds.x + (choice.point.x - view[0]) * scale + 1,
      bounds.y + (choice.point.y - view[1]) * scale + 1,
    );
    await expect(marker).toBeVisible();
    expect(Number(await marker.getAttribute('cx'))).toBeCloseTo(
      choice.point.x,
      8,
    );
    expect(Number(await marker.getAttribute('cy'))).toBeCloseTo(
      choice.point.y,
      8,
    );
    await page.mouse.down();
    await page.mouse.move(
      bounds.x + (choice.point.x + choice.width - view[0]) * scale + 1,
      bounds.y + (choice.point.y + choice.height - view[1]) * scale + 1,
    );
    await page.mouse.up();
    const rectangle = canvas.locator('.artwork rect');
    await expect(rectangle).toHaveCount(1);
    expect(Number(await rectangle.getAttribute('x'))).toBeCloseTo(
      choice.point.x,
      8,
    );
    expect(Number(await rectangle.getAttribute('y'))).toBeCloseTo(
      choice.point.y,
      8,
    );
    expect(Number(await rectangle.getAttribute('width'))).toBeCloseTo(
      choice.width,
      8,
    );
    expect(Number(await rectangle.getAttribute('height'))).toBeCloseTo(
      choice.height,
      8,
    );
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    await expect(rectangle).toHaveCount(0);
    // Zoom about the document origin and ensure the physical grid tile remains fixed.
    await canvas.evaluate((svg) =>
      svg.dispatchEvent(
        new WheelEvent('wheel', {
          clientX: 0,
          clientY: 0,
          deltaY: -Math.log(1.5) / 0.002,
          bubbles: true,
          cancelable: true,
        }),
      ),
    );
    expect(Number(await minor.getAttribute('width'))).toBeCloseTo(
      choice.width,
      10,
    );
    expect(Number(await minor.getAttribute('height'))).toBeCloseTo(
      choice.height,
      10,
    );
    await canvas.evaluate((svg) =>
      svg.dispatchEvent(
        new WheelEvent('wheel', {
          clientX: 0,
          clientY: 0,
          deltaY: Math.log(1.5) / 0.002,
          bubbles: true,
          cancelable: true,
        }),
      ),
    );
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await expect(
      dialog.getByRole('button', { name: `Appearance: ${choice.name}` }),
    ).toBeVisible();
  }
  await page.reload();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(
    dialog.getByRole('button', { name: 'Appearance: Hexagonal' }),
  ).toBeVisible();
  await expect(dialog.getByLabel('Grid spacing (mm)')).toHaveValue('4');
  await expect(dialog.getByLabel('Major interval (grid steps)')).toHaveValue(
    '3',
  );
});

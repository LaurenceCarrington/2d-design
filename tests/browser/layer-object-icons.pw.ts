// Checks compact layer object rows and their icons against the drawing tools.
import { expect, test, type Page } from '@playwright/test';

/** Activates a drawing tool and returns its SVG contents for comparison. */
async function activate(
  page: Page,
  menu: string,
  tool: string,
): Promise<string> {
  await page.getByRole('button', { name: menu, exact: true }).click();
  const entry = page.getByRole('button', { name: tool, exact: true });
  const icon = await entry.locator('svg').innerHTML();
  await entry.click();
  return icon;
}

/** Draws using screen positions without changing document-space measurements. */
async function drag(
  page: Page,
  x: number,
  y: number,
  endX: number,
  endY: number,
): Promise<void> {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(endX, endY);
  await page.mouse.up();
}

test('shows the matching icon for each stored shape and updates it when its type changes', async ({
  page,
}) => {
  await page.goto('/');
  const rectangle = await activate(page, 'Shapes', 'Rectangle');
  await drag(page, 300, 250, 400, 310);
  const circle = await activate(page, 'Shapes', 'Circle');
  await drag(page, 500, 250, 540, 250);
  const line = await activate(page, 'Lines', 'Line');
  await drag(page, 600, 250, 650, 280);
  const polyline = await activate(page, 'Lines', 'Polyline');
  const arc = await activate(page, 'Arcs', 'Centre arc');
  await drag(page, 700, 250, 740, 250);
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await page
    .getByRole('button', { name: 'Toggle objects for Layer 1' })
    .click();
  for (const [name, expected] of [
    ['Rectangle 1', rectangle],
    ['Circle 1', circle],
    ['Line 1', line],
    ['Arc 1', arc],
  ] as const) {
    const row = page.getByRole('button', { name, exact: true });
    await expect(row.locator('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(await row.locator('svg').innerHTML()).toBe(expected);
  }
  await activate(page, 'Delete', 'Line Delete');
  await page.mouse.click(350, 250);
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  const edited = page.getByRole('button', { name: 'Rectangle 1', exact: true });
  await expect(edited).toHaveAttribute('data-object-type', 'polyline');
  expect(await edited.locator('svg').innerHTML()).toBe(polyline);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(edited).toHaveAttribute('data-object-type', 'rectangle');
  expect(await edited.locator('svg').innerHTML()).toBe(rectangle);
});

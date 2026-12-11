// Checks that menu highlights span the full width of their popout.
import { expect, test, type Locator } from '@playwright/test';

/** Compares the last highlight's edges with the containing menu's edges. */
async function expectFullWidthHighlight(
  menu: Locator,
  row: Locator,
): Promise<void> {
  await expect(menu).toBeVisible();
  await row.hover();
  const inset = await row.evaluate((element) => {
    const menu = element.closest<HTMLElement>('.floating-menu')!;
    const menuBox = menu.getBoundingClientRect();
    const rowBox = element.getBoundingClientRect();
    const highlight = getComputedStyle(element, '::before');
    return {
      left: rowBox.left + parseFloat(highlight.left) - menuBox.left,
      right: menuBox.right - (rowBox.right - parseFloat(highlight.right)),
      bottom: menuBox.bottom - (rowBox.bottom - parseFloat(highlight.bottom)),
    };
  });
  expect(inset.left).toBeCloseTo(0, 1);
  expect(inset.right).toBeCloseTo(0, 1);
  expect(inset.bottom).toBeCloseTo(0, 1);
}

test('extends tool menu and dropdown highlights to both edges', async ({
  page,
}) => {
  await page.goto('/');
  for (const name of ['File', 'Shapes', 'Lines', 'Arcs', 'Delete']) {
    await page.getByRole('button', { name, exact: true }).click();
    const menu = page.getByRole('region', { name: `${name} menu` });
    await expectFullWidthHighlight(menu, menu.locator('.menu-entry').last());
    const rows = menu.locator('.menu-entry');
    const firstBox = (await rows.nth(0).boundingBox())!;
    const secondBox = (await rows.nth(1).boundingBox())!;
    expect(secondBox.y - (firstBox.y + firstBox.height)).toBeCloseTo(0, 1);
    const topInset = await menu.locator('.menu-entry').first().evaluate((row) => {
      const menu = row.closest<HTMLElement>('.floating-menu')!;
      return row.getBoundingClientRect().top +
        parseFloat(getComputedStyle(row, '::before').top) - menu.getBoundingClientRect().top;
    });
    expect(topInset).toBeCloseTo(0, 1);
    await page.keyboard.press('Escape');
  }
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await page.getByRole('button', { name: 'Properties for Layer 1' }).click();
  const dialog = page.getByRole('dialog', { name: 'Layer properties' });
  await dialog.getByRole('button', { name: /^Layer type:/ }).click();
  const menu = dialog.getByRole('listbox', { name: 'Layer type options' });
  await expectFullWidthHighlight(menu, menu.getByRole('option', { name: 'Score' }));
});

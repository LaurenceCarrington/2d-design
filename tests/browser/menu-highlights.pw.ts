// Checks that menu hover highlights use the same screen-space height.
import { expect, test, type Locator } from '@playwright/test';

/** Reads a visible hover highlight, including backgrounds drawn by a pseudo-element. */
async function highlightHeight(
  control: Locator,
  pseudo: boolean,
): Promise<number> {
  await control.hover();
  return control.evaluate((element, usePseudo) => {
    const style = getComputedStyle(element, usePseudo ? '::before' : null);
    return Number.parseFloat(style.height);
  }, pseudo);
}

test('row actions have inset hover highlights while preserving their click targets', async ({
  page,
}) => {
  await page.goto('/');
  for (const [trigger, entry] of [
    ['File', 'New'],
    ['Shapes', 'Rectangle'],
    ['Lines', 'Line'],
  ] as const) {
    await page.getByRole('button', { name: trigger, exact: true }).click();
    expect(
      await highlightHeight(
        page.getByRole('button', { name: entry, exact: true }),
        true,
      ),
    ).toBe(32);
    await page.getByRole('button', { name: trigger, exact: true }).click();
  }
  await page
    .getByRole('button', { name: 'Current document: Untitled 1' })
    .click();
  const documents = page.getByRole('region', { name: 'Open documents' });
  expect(
    await highlightHeight(
      documents.getByRole('button', { name: 'Untitled 1', exact: true }),
      true,
    ),
  ).toBe(32);
  expect(
    await highlightHeight(
      documents.getByRole('button', { name: 'Rename Untitled 1' }),
      true,
    ),
  ).toBe(24);
  expect(
    await highlightHeight(
      documents.getByRole('button', { name: 'Delete Untitled 1' }),
      true,
    ),
  ).toBe(24);
  const documentRow = documents
    .getByRole('button', { name: 'Untitled 1', exact: true })
    .locator('..');
  await expect(documentRow).toHaveAttribute('data-active', 'true');
  const documentHighlight = await documentRow.evaluate((element) => {
    const highlight = getComputedStyle(element, '::before');
    return {
      width: Number.parseFloat(highlight.width),
      rowWidth: element.getBoundingClientRect().width,
      height: Number.parseFloat(highlight.height),
    };
  });
  expect(documentHighlight.width).toBeCloseTo(documentHighlight.rowWidth, 2);
  expect(documentHighlight.height).toBe(32);
  const renameDocument = documents.getByRole('button', {
    name: 'Rename Untitled 1',
  });
  await expect(renameDocument).toHaveCSS('width', '26px');
  await expect(renameDocument.locator('svg')).toHaveCSS('width', '16px');
  const documentRenameBox = (await renameDocument.boundingBox())!;
  const documentDeleteBox = (await documents
    .getByRole('button', { name: 'Delete Untitled 1' })
    .boundingBox())!;
  expect(
    documentDeleteBox.x - (documentRenameBox.x + documentRenameBox.width),
  ).toBe(0);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Shapes' }).click();
  await page.getByRole('button', { name: 'Rectangle' }).click();
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(380, 310);
  await page.mouse.up();
  await page.getByRole('button', { name: 'Layers' }).click();
  expect(
    await highlightHeight(
      page.getByRole('button', { name: 'Toggle objects for Layer 1' }),
      true,
    ),
  ).toBe(24);
  expect(
    await highlightHeight(
      page.getByRole('button', { name: 'Rename Layer 1' }),
      true,
    ),
  ).toBe(32);
  expect(
    await highlightHeight(
      page.getByRole('button', { name: 'Hide Layer 1' }),
      true,
    ),
  ).toBe(24);
  const visibility = page.getByRole('button', { name: 'Hide Layer 1' });
  await expect(visibility).toHaveCSS('width', '26px');
  await expect(visibility.locator('svg')).toHaveCSS('width', '16px');
  const propertyBox = (await page
    .getByRole('button', { name: 'Properties for Layer 1' })
    .boundingBox())!;
  const visibilityBox = (await visibility.boundingBox())!;
  expect(visibilityBox.x - (propertyBox.x + propertyBox.width)).toBe(0);
  await page
    .getByRole('button', { name: 'Toggle objects for Layer 1' })
    .click();
  expect(
    await highlightHeight(
      page.getByRole('button', { name: 'Rectangle 1' }),
      true,
    ),
  ).toBe(22);
  const layerName = page.getByRole('button', { name: 'Rename Layer 1' });
  const objectName = page.getByRole('button', { name: 'Rectangle 1' });
  await expect(objectName).toHaveCSS('height', '26px');
  await expect(objectName).toHaveCSS('font-size', '10px');
  await expect(objectName.locator('svg')).toHaveCSS('width', '14px');
  await expect(objectName.locator('svg')).toHaveAttribute(
    'aria-hidden',
    'true',
  );
  const objectBox = (await objectName.boundingBox())!;
  const layerBox = (await layerName.locator('..').boundingBox())!;
  expect(objectBox.x + objectBox.width).toBeCloseTo(
    layerBox.x + layerBox.width,
    2,
  );
  await objectName.click();
  await page.mouse.move(700, 100);
  const layerRow = layerName.locator('..');
  const selectedColour = (control: Locator) =>
    control.evaluate(
      (element) => getComputedStyle(element, '::before').backgroundColor,
    );
  expect(await selectedColour(objectName)).toBe(await selectedColour(layerRow));
  await expect(layerRow).toHaveAttribute('data-active', 'true');
  const rowHighlight = await layerRow.evaluate((element) => {
    const highlight = getComputedStyle(element, '::before');
    return {
      width: Number.parseFloat(highlight.width),
      rowWidth: element.getBoundingClientRect().width,
      height: Number.parseFloat(highlight.height),
    };
  });
  expect(rowHighlight.width).toBeCloseTo(rowHighlight.rowWidth, 2);
  expect(rowHighlight.height).toBe(32);
});

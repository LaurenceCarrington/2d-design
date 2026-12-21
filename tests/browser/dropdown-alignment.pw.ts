// Checks that each shared dropdown aligns its displayed value with its options.
import { expect, type Locator } from '@playwright/test';
import { test } from './editor-test';

/** Returns the screen-space left edge of a control's visible text. */
async function textLeft(element: Locator): Promise<number> {
  return element.evaluate((node) => {
    const range = document.createRange();
    range.selectNodeContents(node);
    return range.getBoundingClientRect().left;
  });
}

/** Opens a dropdown and compares its value with every option label. */
async function checkAlignment(trigger: Locator, list: Locator): Promise<void> {
  await trigger.click({ timeout: 5000 });
  await expect(list).toBeVisible();
  const triggerBox = (await trigger.boundingBox())!;
  const listBox = (await list.boundingBox())!;
  const gap =
    listBox.y >= triggerBox.y + triggerBox.height
      ? listBox.y - (triggerBox.y + triggerBox.height)
      : triggerBox.y - (listBox.y + listBox.height);
  expect(gap).toBeCloseTo(8, 1);
  await expect(list).toHaveCSS('border-radius', '12px');
  const compact = await trigger.evaluate(
    (element) => !!element.closest('.selection-bar'),
  );
  await expect(trigger).toHaveCSS('border-radius', compact ? '8px' : '12px');
  const valueLeft = await textLeft(trigger.locator('span'));
  for (const option of await list.getByRole('option').all()) {
    expect(await textLeft(option)).toBeCloseTo(valueLeft, 1);
  }
}

/** Compares the text inset of an input with the adjacent dropdown field. */
async function checkInputInset(
  input: Locator,
  trigger: Locator,
): Promise<void> {
  const fieldInset = await trigger.evaluate(
    (node) => getComputedStyle(node).paddingLeft,
  );
  await expect(input).toHaveCSS('padding-left', fieldInset);
}

test('aligns Settings, layer and Export dropdown labels', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  let dialog = page.getByRole('dialog', { name: 'Settings' });
  const appearance = dialog.getByRole('button', { name: /^Appearance:/ });
  await checkInputInset(dialog.getByLabel('Grid spacing (mm)'), appearance);
  await checkInputInset(
    dialog.getByLabel('Major interval (grid steps)'),
    appearance,
  );
  await checkAlignment(
    appearance,
    dialog.getByRole('listbox', { name: 'Appearance options' }),
  );
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await page.getByRole('button', { name: 'Properties for Layer 1' }).click();
  dialog = page.getByRole('dialog', { name: 'Layer properties' });
  await checkInputInset(
    dialog.getByLabel('Layer name'),
    dialog.getByRole('button', { name: /^Layer type:/ }),
  );
  await checkAlignment(
    dialog.getByRole('button', { name: /^Layer type:/ }),
    dialog.getByRole('listbox', { name: 'Layer type options' }),
  );
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  dialog = page.getByRole('dialog', { name: 'Export' });
  const format = dialog.getByRole('button', { name: /^Format:/ });
  await checkInputInset(dialog.getByLabel('File name'), format);
  await checkAlignment(
    format,
    dialog.getByRole('listbox', { name: 'Format options' }),
  );
  await dialog.getByRole('option', { name: 'PNG', exact: true }).click();
  await checkInputInset(dialog.getByLabel('Resolution (DPI)'), format);
});

test('aligns the selection-bar font value and options', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Text', exact: true }).click();
  await page.mouse.click(300, 250);
  const input = page.getByRole('textbox', { name: 'Canvas text' });
  await input.fill('Label');
  await input.press('Enter');
  await expect(input).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Select', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  // Enclose the finished label without relying on a hit at a glyph boundary.
  const label = page.locator('.artwork [data-object-type="text"]');
  await expect(label).toBeVisible();
  const box = (await label.boundingBox())!;
  await page.mouse.move(box.x - 16, box.y - 16);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width + 16, box.y + box.height + 16, {
    steps: 4,
  });
  await page.mouse.up();
  const bar = page.getByRole('group', { name: 'Selection bar' });
  const font = bar.getByRole('button', { name: 'Font: Lato' });
  const options = page.getByRole('listbox', { name: 'Font options' });
  await expect(font).toBeVisible();
  await checkAlignment(font, options);
  await page.keyboard.press('Escape');
  await expect(options).toBeHidden();
  await page.setViewportSize({ width: 360, height: 300 });
  await checkAlignment(font, options);
});

test('hover and selection highlights share their corners in both themes', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Export' });
  await dialog.getByRole('button', { name: /^Format:/ }).click();
  const selected = dialog.getByRole('option', { name: 'SVG', exact: true });
  const hovered = dialog.getByRole('option', { name: 'DXF', exact: true });
  for (const theme of ['light', 'dark']) {
    await page.evaluate((value) => {
      document.documentElement.dataset.theme = value;
    }, theme);
    await hovered.hover();
    const radius = (element: Locator) =>
      element.evaluate(
        (node) => getComputedStyle(node, '::before').borderTopLeftRadius,
      );
    expect(await radius(hovered)).toBe(await radius(selected));
  }
});

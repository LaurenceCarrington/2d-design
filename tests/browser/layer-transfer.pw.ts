// Exercises object selection and transfers through the Layers menu.
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  installMockFileSystem,
  saveAndRead,
  type MockFileState,
} from './file-system-helper';

/** Draws a rectangle, activating its tool if needed. */
async function draw(page: Page, x: number, y: number): Promise<void> {
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y + 40);
  await page.mouse.up();
}
/** Returns a layer group containing its independently named controls. */
function layer(page: Page, label: string): Locator {
  return page.locator('.layer-group').filter({
    has: page.getByRole('button', {
      name: `Toggle objects for ${label}`,
      exact: true,
    }),
  });
}
/** Opens the Layers menu. */
async function openLayers(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
}

test('Shift-selects and drags multiple objects as one undoable transfer', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  await draw(page, 250, 200);
  await draw(page, 400, 200);
  await draw(page, 550, 200);
  const before = await page.locator('.artwork rect').evaluateAll((items) =>
    items.map((item) => ({
      id: item.getAttribute('data-object-id'),
      x: item.getAttribute('x'),
      y: item.getAttribute('y'),
      width: item.getAttribute('width'),
      height: item.getAttribute('height'),
      transform: item.getAttribute('transform'),
    })),
  );
  await openLayers(page);
  await page.getByRole('button', { name: 'Add layer' }).click();
  await page
    .getByRole('button', { name: 'Toggle objects for Layer 1' })
    .click();
  const source = layer(page, 'Layer 1'),
    destination = layer(page, 'Layer 2');
  const first = source.getByRole('button', {
    name: 'Rectangle 1',
    exact: true,
  });
  const second = source.getByRole('button', {
    name: 'Rectangle 2',
    exact: true,
  });
  await expect(first).toHaveCSS('font-size', '10px');
  await expect(source.locator('.layer-name')).toHaveCSS('font-size', '12px');
  await first.click();
  await second.click({ modifiers: ['Shift'] });
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  await expect(second).toHaveAttribute('aria-pressed', 'true');
  await expect(
    source.getByRole('button', { name: 'Rectangle 3', exact: true }),
  ).toHaveAttribute('aria-pressed', 'false');
  await first.dragTo(destination.locator('.layer-row'));
  await expect(
    destination.getByRole('button', { name: 'Rectangle 1', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(
    destination.getByRole('button', { name: 'Rectangle 2', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(
    source.getByRole('button', { name: 'Rectangle 3', exact: true }),
  ).toBeVisible();
  await expect(
    source.getByRole('button', { name: 'Rectangle 1', exact: true }),
  ).toHaveCount(0);
  const after = await page.locator('.artwork rect').evaluateAll((items) =>
    items.map((item) => ({
      id: item.getAttribute('data-object-id'),
      x: item.getAttribute('x'),
      y: item.getAttribute('y'),
      width: item.getAttribute('width'),
      height: item.getAttribute('height'),
      transform: item.getAttribute('transform'),
    })),
  );
  expect(after.sort((a, b) => a.id!.localeCompare(b.id!))).toEqual(
    before.sort((a, b) => a.id!.localeCompare(b.id!)),
  );
  const { filename, contents } = await saveAndRead(page);
  const project = JSON.parse(contents);
  const layer2 = project.layers.find(
    (item: { name: string }) => item.name === 'Layer 2',
  );
  expect(
    project.objects.filter(
      (item: { layerId: string }) => item.layerId === layer2.id,
    ),
  ).toHaveLength(2);
  await page.getByRole('button', { name: 'Undo' }).click();
  await openLayers(page);
  await expect(
    layer(page, 'Layer 1').getByRole('button', {
      name: 'Rectangle 1',
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    layer(page, 'Layer 1').getByRole('button', {
      name: 'Rectangle 2',
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Redo' }).click();
  await openLayers(page);
  await expect(
    layer(page, 'Layer 2').getByRole('button', {
      name: 'Rectangle 1',
      exact: true,
    }),
  ).toBeVisible();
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
  await expect(opened).toBeVisible();
  await openLayers(page);
  await page
    .getByRole('button', { name: 'Toggle objects for Layer 2' })
    .click();
  await expect(
    layer(page, 'Layer 2').getByRole('button', {
      name: 'Rectangle 1',
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    layer(page, 'Layer 2').getByRole('button', {
      name: 'Rectangle 2',
      exact: true,
    }),
  ).toBeVisible();
});

test('does not drop on locked or hidden layers and supports keyboard transfer', async ({
  page,
}) => {
  await page.goto('/');
  await draw(page, 300, 250);
  await draw(page, 450, 250);
  await openLayers(page);
  await page.getByRole('button', { name: 'Add layer' }).click();
  await page
    .getByRole('button', { name: 'Toggle objects for Layer 1' })
    .click();
  const source = layer(page, 'Layer 1'),
    destination = layer(page, 'Layer 2');
  const first = source.getByRole('button', {
    name: 'Rectangle 1',
    exact: true,
  });
  const second = source.getByRole('button', {
    name: 'Rectangle 2',
    exact: true,
  });
  await first.click();
  await second.click({ modifiers: ['Shift'] });
  await second.click({ modifiers: ['Shift'] });
  await expect(second).toHaveAttribute('aria-pressed', 'false');
  await second.click({ modifiers: ['Shift'] });
  await expect(second).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Lock Layer 2' }).click();
  await first.dragTo(destination.locator('.layer-row'));
  await expect(
    source.getByRole('button', { name: 'Rectangle 1', exact: true }),
  ).toBeVisible();
  await expect(
    source.getByRole('button', { name: 'Rectangle 2', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Unlock Layer 2' }).click();
  await page.getByRole('button', { name: 'Hide Layer 2' }).click();
  await first.dragTo(destination.locator('.layer-row'));
  await expect(
    source.getByRole('button', { name: 'Rectangle 1', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Show Layer 2' }).click();
  await first.focus();
  await page.keyboard.press('Alt+ArrowUp');
  await expect(
    destination.getByRole('button', { name: 'Rectangle 1', exact: true }),
  ).toBeFocused();
  await expect(
    destination.getByRole('button', { name: 'Rectangle 2', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Undo' }).click();
  await openLayers(page);
  await expect(
    layer(page, 'Layer 1').getByRole('button', {
      name: 'Rectangle 1',
      exact: true,
    }),
  ).toBeVisible();
});

test('moves a Shift-selected set from different source layers to a third layer', async ({
  page,
}) => {
  await page.goto('/');
  await draw(page, 250, 200);
  await draw(page, 400, 200);
  await openLayers(page);
  await page.getByRole('button', { name: 'Add layer' }).click();
  await draw(page, 550, 200);
  await openLayers(page);
  await page.getByRole('button', { name: 'Add layer' }).click();
  await page
    .getByRole('button', { name: 'Toggle objects for Layer 1' })
    .click();
  await page
    .getByRole('button', { name: 'Toggle objects for Layer 2' })
    .click();
  const first = layer(page, 'Layer 1').getByRole('button', {
    name: 'Rectangle 1',
    exact: true,
  });
  const third = layer(page, 'Layer 2').getByRole('button', {
    name: 'Rectangle 3',
    exact: true,
  });
  await first.click();
  await third.click({ modifiers: ['Shift'] });
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  await expect(third).toHaveAttribute('aria-pressed', 'true');
  const destination = layer(page, 'Layer 3');
  await third.dragTo(destination.locator('.layer-row'));
  await expect(
    destination.getByRole('button', { name: 'Rectangle 1', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(
    destination.getByRole('button', { name: 'Rectangle 3', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(
    layer(page, 'Layer 1').getByRole('button', {
      name: 'Rectangle 2',
      exact: true,
    }),
  ).toBeVisible();
});

test('dragging an unselected object moves only that object', async ({
  page,
}) => {
  await page.goto('/');
  await draw(page, 250, 200);
  await draw(page, 400, 200);
  await openLayers(page);
  await page.getByRole('button', { name: 'Add layer' }).click();
  await page
    .getByRole('button', { name: 'Toggle objects for Layer 1' })
    .click();
  const source = layer(page, 'Layer 1');
  const destination = layer(page, 'Layer 2');
  await source
    .getByRole('button', { name: 'Rectangle 1', exact: true })
    .click();
  await source
    .getByRole('button', { name: 'Rectangle 2', exact: true })
    .dragTo(destination.locator('.layer-row'));
  await expect(
    source.getByRole('button', { name: 'Rectangle 1', exact: true }),
  ).toHaveAttribute('aria-pressed', 'false');
  await expect(
    destination.getByRole('button', { name: 'Rectangle 2', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
});

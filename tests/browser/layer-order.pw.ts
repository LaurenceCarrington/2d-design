// Exercises stacking controls and drag placement in the Layers panel.
import { expect, test, type Page } from '@playwright/test';

/** Draws an overlapping rectangle on the current layer. */
async function draw(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(400, 240);
  await page.mouse.down();
  await page.mouse.move(500, 320);
  await page.mouse.up();
}

/** Returns a layer group by its labelled expand control. */
function layer(page: Page, name: string) {
  return page.locator('.layer-group').filter({
    has: page.getByRole('button', {
      name: `Toggle objects for ${name}`,
      exact: true,
    }),
  });
}

/** Reads object names in visible front-to-back order. */
async function names(page: Page): Promise<string[]> {
  return page.locator('.layer-object-label').allTextContents();
}

test('reorders objects using arrows and drag, with matching canvas and undo order', async ({
  page,
}) => {
  await page.goto('/');
  await draw(page);
  await draw(page);
  await draw(page);
  const initial = await page
    .locator('.artwork rect')
    .evaluateAll((items) =>
      items.map((item) => item.getAttribute('data-object-id')),
    );
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await page
    .getByRole('button', { name: 'Toggle objects for Layer 1' })
    .click();
  await expect
    .poll(() => names(page))
    .toEqual(['Rectangle 3', 'Rectangle 2', 'Rectangle 1']);
  const panel = layer(page, 'Layer 1');
  await expect(
    panel.getByRole('button', { name: 'Bring Rectangle 3 forward' }),
  ).toBeDisabled();
  await panel
    .getByRole('button', { name: 'Bring Rectangle 1 forward' })
    .click();
  await expect
    .poll(() => names(page))
    .toEqual(['Rectangle 3', 'Rectangle 1', 'Rectangle 2']);
  expect(
    await page
      .locator('.artwork rect')
      .evaluateAll((items) =>
        items.map((item) => item.getAttribute('data-object-id')),
      ),
  ).toEqual([initial[1], initial[0], initial[2]]);
  const source = panel.getByRole('button', {
    name: 'Rectangle 2',
    exact: true,
  });
  const target = panel.getByRole('button', {
    name: 'Rectangle 3',
    exact: true,
  });
  await source.dragTo(target, { targetPosition: { x: 10, y: 2 } });
  await expect
    .poll(() => names(page))
    .toEqual(['Rectangle 2', 'Rectangle 3', 'Rectangle 1']);
  expect(
    await page
      .locator('.artwork rect')
      .evaluateAll((items) =>
        items.map((item) => item.getAttribute('data-object-id')),
      ),
  ).toEqual([initial[0], initial[2], initial[1]]);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await expect
    .poll(() => names(page))
    .toEqual(['Rectangle 3', 'Rectangle 1', 'Rectangle 2']);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await expect
    .poll(() => names(page))
    .toEqual(['Rectangle 2', 'Rectangle 3', 'Rectangle 1']);
});

test('reorders layers using arrows and drag without changing their contents', async ({
  page,
}) => {
  await page.goto('/');
  await draw(page);
  const back = await page
    .locator('.artwork rect')
    .first()
    .getAttribute('data-object-id');
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await page.getByRole('button', { name: 'Add layer' }).click();
  await draw(page);
  const front = await page
    .locator('.artwork rect')
    .last()
    .getAttribute('data-object-id');
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await layer(page, 'Layer 1')
    .getByRole('button', { name: 'Bring Layer 1 forward' })
    .click();
  await expect(page.locator('.layer-name-text')).toHaveText([
    'Layer 1',
    'Layer 2',
  ]);
  expect(
    await page
      .locator('.artwork rect')
      .evaluateAll((items) =>
        items.map((item) => item.getAttribute('data-object-id')),
      ),
  ).toEqual([front, back]);
  await layer(page, 'Layer 2')
    .getByRole('button', { name: 'Rename Layer 2' })
    .dragTo(layer(page, 'Layer 1').locator('.layer-row'), {
      targetPosition: { x: 20, y: 2 },
    });
  await expect(page.locator('.layer-name-text')).toHaveText([
    'Layer 2',
    'Layer 1',
  ]);
  expect(
    await page
      .locator('.artwork rect')
      .evaluateAll((items) =>
        items.map((item) => item.getAttribute('data-object-id')),
      ),
  ).toEqual([back, front]);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await expect(page.locator('.layer-name-text')).toHaveText([
    'Layer 1',
    'Layer 2',
  ]);
});

test('drags selected objects together while preserving their relative stacking', async ({
  page,
}) => {
  await page.goto('/');
  await draw(page);
  await draw(page);
  await draw(page);
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await page
    .getByRole('button', { name: 'Toggle objects for Layer 1' })
    .click();
  const panel = layer(page, 'Layer 1');
  const third = panel.getByRole('button', { name: 'Rectangle 3', exact: true });
  const second = panel.getByRole('button', {
    name: 'Rectangle 2',
    exact: true,
  });
  const first = panel.getByRole('button', { name: 'Rectangle 1', exact: true });
  await third.click();
  await second.click({ modifiers: ['Shift'] });
  const targetBox = (await first.boundingBox())!;
  await third.dragTo(first, {
    targetPosition: { x: 10, y: targetBox.height - 2 },
  });
  await expect
    .poll(() => names(page))
    .toEqual(['Rectangle 1', 'Rectangle 3', 'Rectangle 2']);
  await expect(third).toHaveAttribute('aria-pressed', 'true');
  await expect(second).toHaveAttribute('aria-pressed', 'true');
});

test('order arrows stay visible on selected rows when hovered', async ({
  page,
}) => {
  await page.goto('/');
  await draw(page);
  await draw(page);
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await page
    .getByRole('button', { name: 'Toggle objects for Layer 1' })
    .click();
  const panel = layer(page, 'Layer 1');
  await panel.getByRole('button', { name: 'Rectangle 1', exact: true }).click();
  const enabled = panel.getByRole('button', {
    name: 'Bring Rectangle 1 forward',
  });
  const disabled = panel.getByRole('button', {
    name: 'Send Rectangle 1 backward',
  });
  await expect(disabled).toBeDisabled();
  for (const mode of ['light', 'dark']) {
    await page.evaluate((value) => {
      document.documentElement.dataset.mode = value;
    }, mode);
    await enabled.hover();
    const colours = await enabled.evaluate((button) => ({
      foreground: getComputedStyle(button).color,
      background: getComputedStyle(button, '::before').backgroundColor,
      selectedForeground: getComputedStyle(document.documentElement)
        .getPropertyValue('--ui-selected-text')
        .trim(),
      selectedHover: getComputedStyle(document.documentElement)
        .getPropertyValue('--ui-selected-hover')
        .trim(),
    }));
    // Resolve theme variables through the browser before comparing computed colours.
    const expected = await enabled.evaluate((button) => {
      const sample = document.createElement('span');
      sample.style.color = 'var(--ui-selected-text)';
      sample.style.backgroundColor = 'var(--ui-selected-hover)';
      button.append(sample);
      const style = getComputedStyle(sample);
      const result = {
        foreground: style.color,
        background: style.backgroundColor,
      };
      sample.remove();
      return result;
    });
    expect(colours.foreground).toBe(expected.foreground);
    expect(colours.background).toBe(expected.background);
    await disabled.hover();
    const background = await disabled.evaluate(
      (button) => getComputedStyle(button, '::before').backgroundColor,
    );
    expect(background).toBe('rgba(0, 0, 0, 0)');
  }
});

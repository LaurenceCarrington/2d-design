// Checks live UI sizing separately from the document camera.
import { expect, test } from '@playwright/test';

for (const deviceScaleFactor of [1, 1.25, 1.5, 2]) {
  test.describe(`Window scaling at ${deviceScaleFactor}× pixel density`, () => {
    test.use({ deviceScaleFactor });

    test('resizes vector controls and open menus without changing zoom', async ({
      page,
    }) => {
      await page.goto('/');
      const shapes = page.getByRole('button', { name: 'Shapes', exact: true });
      await shapes.click();
      const rectangle = page.getByRole('button', {
        name: 'Rectangle',
        exact: true,
      });
      for (const [width, height, scale] of [
        [1920, 1080, 1.15],
        [2560, 1440, 1.45],
        [3840, 2160, 2],
        [2560, 800, 1],
        [1000, 700, 1],
      ]) {
        await page.setViewportSize({ width, height });
        await expect(rectangle).toHaveCSS(
          'font-size',
          `${Number((12 * scale).toFixed(2))}px`,
        );
        const icon = shapes.locator('svg[viewBox]');
        // Layout engines quantize CSS coordinates. Allow a small fraction of
        // a physical pixel and either rounding direction at exact half pixels.
        for (const [control, base] of [
          [shapes, 40],
          [icon, 18],
        ] as const) {
          const box = (await control.boundingBox())!;
          const pixels = box.width * deviceScaleFactor;
          expect(pixels).toBeCloseTo(Math.round(pixels), 1);
          expect(
            Math.abs(pixels - base * scale * deviceScaleFactor),
          ).toBeLessThan(0.54);
          expect(box.height).toBeCloseTo(box.width, 1);
        }
        await expect(page.locator('.placeholder-buttons')).toHaveCSS(
          'transform',
          'none',
        );
        await expect(rectangle).toBeInViewport({ ratio: 1 });
        await expect(page.locator('.canvas-zoom-value')).toHaveText('100%');
      }
      await rectangle.click();
    });
  });
}

test('keeps saved size preferences when moving from a large window to a small one', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      '2d-design-interface-scale-v1',
      JSON.stringify({ text: 125, icons: 125, menus: 150 }),
    );
  });
  await page.setViewportSize({ width: 3840, height: 2160 });
  await page.goto('/');
  const shapes = page.getByRole('button', { name: 'Shapes', exact: true });
  await expect(shapes).toHaveCSS('width', '120px');
  await expect(shapes.locator('svg')).toHaveCSS('width', '45px');
  await shapes.click();
  const rectangle = page.getByRole('button', {
    name: 'Rectangle',
    exact: true,
  });
  await expect(rectangle).toHaveCSS('font-size', '30px');
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 720, height: 450 });
  await expect(shapes).toHaveCSS('width', '60px');
  await expect(shapes.locator('svg')).toHaveCSS('width', '23px');
  await shapes.click();
  await expect(rectangle).toHaveCSS('font-size', '15px');
  await rectangle.click();
});

test('keeps the tool column scrollable below the top row in short windows', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 300 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Not now' }).click();
  const file = page.getByRole('button', { name: 'File', exact: true });
  const top = (await file.boundingBox())!;
  for (const name of ['Delete', 'Select']) {
    const tool = page.getByRole('button', { name, exact: true });
    await tool.scrollIntoViewIfNeeded();
    await expect(tool).toBeInViewport({ ratio: 1 });
    expect((await tool.boundingBox())!.y).toBeGreaterThanOrEqual(
      top.y + top.height,
    );
    await tool.click({ trial: true });
  }
});

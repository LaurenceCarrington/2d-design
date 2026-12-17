// Checks live UI sizing separately from the document camera.
import { expect, test } from '@playwright/test';

for (const deviceScaleFactor of [1, 2]) {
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
        await expect(shapes).toHaveCSS('width', `${40 * scale}px`);
        await expect(rectangle).toHaveCSS(
          'font-size',
          `${Number((12 * scale).toFixed(2))}px`,
        );
        const icon = shapes.locator('svg[viewBox]');
        expect((await icon.boundingBox())!.width).toBeCloseTo(18 * scale, 1);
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
  await expect(shapes.locator('svg')).toHaveCSS('width', '22.5px');
  await shapes.click();
  await expect(rectangle).toHaveCSS('font-size', '15px');
  await rectangle.click();
});

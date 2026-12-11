// Verifies that filling an engraving changes the rendered 3D surface.
import { expect, test } from '@playwright/test';
import {
  installMockFileSystem,
  type MockFileState,
} from './file-system-helper';

test('a filled engraving appears as a recessed area in the 3D preview', async ({
  page,
}) => {
  test.setTimeout(60000);
  await installMockFileSystem(page);
  await page.goto('/');
  const project = {
    format: '2d-design',
    version: 10,
    name: 'Filled engraving',
    unit: 'mm',
    activeLayerId: 'engrave',
    layers: [
      { id: 'engrave', name: 'Engrave', type: 'engrave' },
      { id: 'cut', name: 'Cut', type: 'cut' },
    ],
    objects: [
      {
        id: 'sheet',
        layerId: 'cut',
        name: 'Sheet',
        type: 'rectangle',
        x: 10,
        y: 10,
        width: 60,
        height: 45,
        rotation: 0,
      },
      {
        id: 'mark',
        layerId: 'engrave',
        name: 'Mark',
        type: 'rectangle',
        x: 25,
        y: 20,
        width: 20,
        height: 20,
        rotation: 0,
      },
    ],
  };
  await page.evaluate((contents) => {
    (
      window as unknown as { __projectTestFiles: MockFileState }
    ).__projectTestFiles.nextOpen = { name: 'filled-engraving.json', contents };
  }, JSON.stringify(project));
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  const region = page.getByRole('region', { name: 'Filled engraving' });
  await expect(region).toBeVisible();
  /** Opens the visualiser and captures its top view. */
  async function preview() {
    await region.getByRole('button', { name: '3D Visualiser' }).click();
    const dialog = page.getByRole('dialog', { name: '3D visualiser' });
    const canvas = dialog.locator('.preview-3d-canvas');
    await expect(canvas).toBeVisible({ timeout: 20000 });
    await dialog.getByRole('button', { name: 'Top view' }).click();
    return { dialog, image: await canvas.screenshot() };
  }
  const outline = await preview();
  await page.keyboard.press('Escape');
  await expect(outline.dialog).toBeHidden();
  await region.getByRole('button', { name: 'Fill', exact: true }).click();
  await region
    .getByRole('button', { name: 'Fill colour', exact: true })
    .click();
  await region.getByRole('button', { name: 'Close Fill colour' }).click();
  await page.mouse.click(350, 300);
  await expect(
    region.locator('.artwork [data-object-type="fill-region"]'),
  ).toHaveAttribute('data-has-fill', 'true');
  const filled = await preview();
  const changed = await page.evaluate(
    async ([first, second]) => {
      /** Decodes screenshot bytes into a canvas pixel buffer. */
      async function pixels(bytes: number[]): Promise<Uint8ClampedArray> {
        const bitmap = await createImageBitmap(
          new Blob([new Uint8Array(bytes)], { type: 'image/png' }),
        );
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const context = canvas.getContext('2d')!;
        context.drawImage(bitmap, 0, 0);
        bitmap.close();
        return context.getImageData(0, 0, canvas.width, canvas.height).data;
      }
      const a = await pixels(first),
        b = await pixels(second);
      let count = 0;
      for (let i = 0; i < a.length; i += 4)
        if (
          Math.abs(a[i] - b[i]) +
            Math.abs(a[i + 1] - b[i + 1]) +
            Math.abs(a[i + 2] - b[i + 2]) >
          10
        )
          count++;
      return count;
    },
    [Array.from(outline.image), Array.from(filled.image)],
  );
  expect(changed).toBeGreaterThan(1000);
  await expect(filled.dialog.locator('.preview-3d-message')).toBeHidden();
});

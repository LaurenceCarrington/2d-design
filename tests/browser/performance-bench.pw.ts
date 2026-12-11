// Measures large-document interaction costs using representative SVG rectangles.
import { expect, test } from '@playwright/test';
import {
  installMockFileSystem,
  type MockFileState,
} from './file-system-helper';

for (const count of [1000, 10000]) {
  test(`benchmarks ${count} objects`, async ({ page }) => {
    test.setTimeout(120000);
    await installMockFileSystem(page);
    await page.goto('/');
    const project = {
      format: '2d-design',
      version: 10,
      name: `Perf ${count}`,
      unit: 'mm',
      activeLayerId: 'layer-1',
      layers: [{ id: 'layer-1', name: 'Layer 1', type: 'artwork' }],
      objects: Array.from({ length: count }, (_, i) => ({
        id: `item-${i}`,
        layerId: 'layer-1',
        name: `Rectangle ${i + 1}`,
        type: 'rectangle',
        x: 180 + (i % 100) * 5,
        y: 100 + Math.floor(i / 100) * 5,
        width: 4,
        height: 4,
        rotation: 0,
      })),
    };
    await page.evaluate((contents) => {
      (
        window as unknown as { __projectTestFiles: MockFileState }
      ).__projectTestFiles.nextOpen = { name: 'perf.json', contents };
    }, JSON.stringify(project));
    await page.getByRole('button', { name: 'File', exact: true }).click();
    const start = Date.now();
    await page.getByRole('button', { name: 'Open', exact: true }).click();
    const region = page.getByRole('region', { name: `Perf ${count}` });
    await expect(region).toBeVisible({ timeout: 90000 });
    const load = Date.now() - start;
    const svg = region.locator('.workspace');
    // Fit the original large benchmark fixture at 10%, anchored to the document origin.
    await svg.evaluate((element) => {
      for (let i = 0; i < 2; i++)
        element.dispatchEvent(
          new WheelEvent('wheel', {
            clientX: 0,
            clientY: 0,
            deltaY: 1000,
            bubbles: true,
            cancelable: true,
          }),
        );
    });
    await page.mouse.move(181, 100);
    await page.mouse.down();
    const samples = await svg.evaluate((element) => {
      const times: number[] = [];
      for (let i = 1; i <= 8; i++) {
        const start = performance.now();
        element.dispatchEvent(
          new PointerEvent('pointermove', {
            pointerId: 1,
            pointerType: 'mouse',
            isPrimary: true,
            buttons: 1,
            clientX: 181 + i * 2,
            clientY: 100 + i * 2,
            bubbles: true,
          }),
        );
        times.push(performance.now() - start);
      }
      return times;
    });
    await page.mouse.up();
    await page.mouse.move(170, 80);
    await page.mouse.down();
    const marquee = await svg.evaluate((element) => {
      const times: number[] = [];
      for (let i = 1; i <= 4; i++) {
        const start = performance.now();
        element.dispatchEvent(
          new PointerEvent('pointermove', {
            pointerId: 1,
            pointerType: 'mouse',
            isPrimary: true,
            buttons: 1,
            clientX: 170 + 130 * i,
            clientY: 80 + 132 * i,
            bubbles: true,
          }),
        );
        times.push(performance.now() - start);
      }
      return times;
    });
    await page.mouse.move(690, 608);
    await page.mouse.up();
    const selectedCount = await region
      .locator('.selection-object-outline')
      .count();
    await page.mouse.move(205, 100);
    await page.mouse.down();
    const group = await svg.evaluate((element) => {
      const times: number[] = [];
      for (let i = 1; i <= 4; i++) {
        const start = performance.now();
        element.dispatchEvent(
          new PointerEvent('pointermove', {
            pointerId: 1,
            pointerType: 'mouse',
            isPrimary: true,
            buttons: 1,
            clientX: 205 + i * 3,
            clientY: 100 + i * 3,
            bubbles: true,
          }),
        );
        times.push(performance.now() - start);
      }
      return times;
    });
    await expect(region.locator('.artwork')).toHaveAttribute(
      'transform',
      'translate(12 12)',
    );
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await expect(region.locator('.artwork')).not.toHaveAttribute(
      'transform',
      /translate/,
    );
    await expect(
      region.locator('.artwork [data-object-id="item-0"]'),
    ).toHaveAttribute('x', '180');
    await page.mouse.move(205, 100);
    await page.mouse.down();
    await page.mouse.move(217, 112);
    await page.mouse.up();
    await expect(region.locator('.artwork')).not.toHaveAttribute(
      'transform',
      /translate/,
    );
    await expect(
      region.locator('.artwork [data-object-id="item-0"]'),
    ).toHaveAttribute('x', '192');
    const originalView = await svg.getAttribute('viewBox');
    await page.mouse.move(800, 600);
    await page.keyboard.down('Space');
    await page.mouse.down();
    const pan = await svg.evaluate((element) => {
      const times: number[] = [];
      for (let i = 1; i <= 4; i++) {
        const start = performance.now();
        element.dispatchEvent(
          new PointerEvent('pointermove', {
            pointerId: 1,
            pointerType: 'mouse',
            isPrimary: true,
            buttons: 1,
            clientX: 800 + i * 5,
            clientY: 600 + i * 5,
            bubbles: true,
          }),
        );
        times.push(performance.now() - start);
      }
      return times;
    });
    await page.mouse.move(800, 600);
    await page.mouse.up();
    await page.keyboard.up('Space');
    await expect(svg).toHaveAttribute('viewBox', originalView!);
    const zoom = await svg.evaluate((element) => {
      const times: number[] = [];
      for (const deltaY of [-25, 25, -25, 25]) {
        const start = performance.now();
        element.dispatchEvent(
          new WheelEvent('wheel', {
            clientX: 800,
            clientY: 600,
            deltaY,
            bubbles: true,
            cancelable: true,
          }),
        );
        times.push(performance.now() - start);
      }
      return times;
    });
    await page.keyboard.press('ControlOrMeta+z');
    await expect(
      region.locator('.artwork [data-object-id="item-0"]'),
    ).toHaveAttribute('x', '180');
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await expect(
      region.locator('.artwork [data-object-id="item-0"]'),
    ).toHaveAttribute('x', '192');
    // A contiguous subset also moves as a temporary group, leaving other objects still.
    await page.keyboard.press('Escape');
    await page.mouse.move(185, 105);
    await page.mouse.down();
    await page.mouse.move(695, 139);
    await page.mouse.up();
    await expect(region.locator('.selection-object-outline')).toHaveCount(500);
    const selectedItem = region.locator('.artwork [data-object-id="item-0"]');
    const untouchedItem = region.locator(
      '.artwork [data-object-id="item-900"]',
    );
    const selectedBefore = await selectedItem.boundingBox();
    const untouchedBefore = await untouchedItem.boundingBox();
    await page.mouse.move(217, 112);
    await page.mouse.down();
    await page.mouse.move(227, 122);
    await expect(
      region.locator('.artwork > g[data-group-preview]'),
    ).toHaveCount(1);
    expect(
      (await selectedItem.boundingBox())!.x - selectedBefore!.x,
    ).toBeCloseTo(10, 3);
    expect((await untouchedItem.boundingBox())!.x).toBeCloseTo(
      untouchedBefore!.x,
      3,
    );
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await expect(
      region.locator('.artwork > g[data-group-preview]'),
    ).toHaveCount(0);
    expect((await selectedItem.boundingBox())!.x).toBeCloseTo(
      selectedBefore!.x,
      3,
    );
    const paintOrder = await region
      .locator('.artwork > *')
      .evaluateAll((items) =>
        items.map((item) => item.getAttribute('data-object-id')),
      );
    await page.mouse.move(217, 112);
    await page.mouse.down();
    await page.mouse.move(227, 122);
    await page.mouse.up();
    await expect(selectedItem).toHaveAttribute('x', '202');
    await expect(untouchedItem).toHaveAttribute('x', '192');
    expect(
      await region
        .locator('.artwork > *')
        .evaluateAll((items) =>
          items.map((item) => item.getAttribute('data-object-id')),
        ),
    ).toEqual(paintOrder);
    await page.keyboard.press('ControlOrMeta+z');
    await expect(selectedItem).toHaveAttribute('x', '192');
    await region.getByRole('button', { name: 'Layers', exact: true }).click();
    const menu = region.getByRole('region', { name: 'Layers menu' });
    await menu
      .getByRole('button', { name: 'Toggle objects for Layer 1' })
      .click();
    await expect(menu.locator('.layer-object').first()).toBeVisible();
    expect(await menu.locator('.layer-object').count()).toBeLessThan(100);
    await menu.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    await expect(
      menu.getByRole('button', { name: 'Rectangle 1', exact: true }),
    ).toBeVisible();
    expect(await menu.locator('.layer-object').count()).toBeLessThan(100);
    await menu.evaluate((element) => {
      element.scrollTop = element.scrollHeight / 2;
    });
    await expect
      .poll(async () => {
        const id = await menu
          .locator('.layer-object:not(.is-parked)')
          .last()
          .getAttribute('data-object-id');
        const index = Number(id?.replace('item-', ''));
        return index > 0 && index < count - 1;
      })
      .toBe(true);
    const lastVisible = menu.locator('.layer-object:not(.is-parked)').last();
    const previousId = Number(
      (await lastVisible.getAttribute('data-object-id'))!.replace('item-', ''),
    );
    await lastVisible.focus();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect
      .poll(() =>
        page.evaluate(
          () => (document.activeElement as HTMLElement)?.dataset.objectId,
        ),
      )
      .toBe(`item-${previousId - 1}`);
    await menu.getByRole('button', { name: 'Add layer' }).click();
    await menu.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    const lastObject = menu.getByRole('button', {
      name: 'Rectangle 1',
      exact: true,
    });
    await expect(lastObject).toBeVisible();
    await lastObject.click();
    await lastObject.press('Alt+ArrowUp');
    const destination = menu.locator('.layer-group').filter({
      has: page.getByRole('button', { name: 'Toggle objects for Layer 2' }),
    });
    await expect(
      destination.getByRole('button', {
        name: 'Rectangle 1',
        exact: true,
      }),
    ).toBeFocused();
    await expect(destination.locator('.layer-object-count')).toHaveText('1');
    console.log(
      JSON.stringify({
        count,
        load,
        moveMs: samples,
        marqueeMs: marquee,
        groupMs: group,
        panMs: pan,
        zoomMs: zoom,
        selectedCount,
        artworkNodes: await region.locator('.artwork > *').count(),
        layerNodes: await region.locator('.layer-object').count(),
      }),
    );
  });
}

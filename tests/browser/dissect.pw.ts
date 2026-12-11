// Verifies section-based Dissect Delete, red preview and one-step undo.
import { expect, test } from '@playwright/test';
import { createDocument } from '../../src/document/document';
import { lineFromPoints } from '../../src/geometry/line-geometry';
import { serializeProject } from '../../src/io/project-json';
import { installMockFileSystem } from './file-system-helper';

test('highlights and deletes only the section between intersections', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Lines', exact: true }).click();
  await page.getByRole('button', { name: 'Line', exact: true }).click();
  for (const [x1, y1, x2, y2] of [
    [300, 300, 500, 300],
    [350, 250, 350, 350],
    [450, 250, 450, 350],
  ]) {
    await page.mouse.move(x1, y1);
    await page.mouse.down();
    await page.mouse.move(x2, y2);
    await page.mouse.up();
  }
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page
    .getByRole('button', { name: 'Dissect Delete', exact: true })
    .click();
  await page.mouse.move(400, 300);
  const highlight = page.locator(
    '.line-delete-preview[data-tool="dissect"] line',
  );
  await expect(highlight).toHaveCount(1);
  await expect(highlight).toHaveCSS('stroke', 'rgb(200, 30, 30)');
  await expect(highlight).toHaveAttribute('x1', '35');
  await expect(highlight).toHaveAttribute('x2', '45');
  await page.mouse.click(400, 300);
  await expect(page.locator('.artwork [data-object-type="line"]')).toHaveCount(
    2,
  );
  await expect(
    page.locator('.artwork [data-object-type="polyline"]'),
  ).toHaveCount(2);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.locator('.artwork [data-object-type="line"]')).toHaveCount(
    3,
  );
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(
    page.locator('.artwork [data-object-type="polyline"]'),
  ).toHaveCount(2);
});

test('highlights and removes a circle section while preserving an exact arc', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Circle', exact: true }).click();
  await page.mouse.move(400, 300);
  await page.mouse.down();
  await page.mouse.move(500, 300);
  await page.mouse.up();
  await page.getByRole('button', { name: 'Lines', exact: true }).click();
  await page.getByRole('button', { name: 'Line', exact: true }).click();
  await page.mouse.move(280, 250);
  await page.mouse.down();
  await page.mouse.move(520, 250);
  await page.mouse.up();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page
    .getByRole('button', { name: 'Dissect Delete', exact: true })
    .click();
  await page.mouse.move(496.59, 274.12);
  const highlight = page.locator(
    '.line-delete-preview[data-tool="dissect"] path',
  );
  await expect(highlight).toHaveCount(1);
  await expect(highlight).toHaveCSS('stroke', 'rgb(200, 30, 30)');
  await expect(highlight).toHaveAttribute('d', / A /);
  await page.mouse.click(496.59, 274.12);
  await expect(page.locator('.artwork [data-object-type="arc"]')).toHaveCount(
    1,
  );
  await expect(page.locator('.artwork [data-object-type="line"]')).toHaveCount(
    1,
  );
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(
    page.locator('.artwork [data-object-type="circle"]'),
  ).toHaveCount(1);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(page.locator('.artwork [data-object-type="arc"]')).toHaveCount(
    1,
  );
});

test('previews and removes a Bézier section while preserving the remaining curves', async ({
  page,
}) => {
  await installMockFileSystem(page, false);
  const template = createDocument();
  template.addShape(
    'line',
    lineFromPoints({ x: 30, y: 30 }, { x: 40, y: 30 }, false),
  );
  const curve = {
    ...template.objects[0],
    type: 'path' as const,
    x: 30,
    y: 30,
    width: 10,
    height: 10,
    rotation: 0,
    basis: { x: 30, y: 30, width: 10, height: 10 },
    nodes: [
      { x: 30, y: 30, out: { x: 30, y: 40 } },
      { x: 40, y: 30, in: { x: 40, y: 40 } },
    ],
    closed: false,
  };
  const doc = createDocument({
    activeLayerId: template.activeLayerId,
    layers: template.layers,
    objects: [curve],
  });
  for (const x of [32, 38])
    doc.addShape('line', lineFromPoints({ x, y: 25 }, { x, y: 42 }, false));
  await page.goto('/');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Open', exact: true }).click(),
  ]);
  await chooser.setFiles({
    name: 'bezier.json',
    mimeType: 'application/json',
    buffer: Buffer.from(serializeProject(doc, 'Bezier')),
  });
  await expect(page.getByRole('region', { name: 'Bezier' })).toBeVisible();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page
    .getByRole('button', { name: 'Dissect Delete', exact: true })
    .click();
  await page.mouse.move(350, 375);
  const preview = page.locator(
    '.line-delete-preview[data-tool="dissect"] path',
  );
  await expect(preview).toHaveAttribute('d', / C /);
  await page.mouse.click(350, 375);
  const curves = page.locator('.artwork [data-object-type="path"]');
  await expect(curves).toHaveCount(2);
  await expect(curves.first()).toHaveAttribute('d', / C /);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(curves).toHaveCount(1);
});

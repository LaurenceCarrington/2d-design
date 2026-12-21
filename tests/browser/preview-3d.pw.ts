// Verifies on-demand 3D rendering, interaction, cleanup and error reporting.
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  installMockFileSystem,
  type MockFileState,
} from './file-system-helper';

/** A project with nested cuts and transformed open cut, engraving and score paths. */
const project = {
  format: '2d-design',
  version: 9,
  name: 'Preview fixture',
  unit: 'mm',
  activeLayerId: 'cut',
  layers: [
    { id: 'cut', name: 'Cut', type: 'cut' },
    { id: 'engrave', name: 'Engrave', type: 'engrave' },
    { id: 'score', name: 'Score', type: 'score' },
  ],
  objects: [
    {
      id: 'outer',
      layerId: 'cut',
      name: 'Outer',
      type: 'rectangle',
      x: 120,
      y: 120,
      width: 140,
      height: 100,
      rotation: 0,
    },
    {
      id: 'inner',
      layerId: 'cut',
      name: 'Hole',
      type: 'rectangle',
      x: 155,
      y: 145,
      width: 40,
      height: 30,
      rotation: 0,
    },
    {
      id: 'open',
      layerId: 'cut',
      name: 'Open cut',
      type: 'line',
      x: 95,
      y: 100,
      width: 60,
      height: 0,
      rotation: 25,
    },
    {
      id: 'engraved',
      layerId: 'engrave',
      name: 'Engraved',
      type: 'line',
      x: 135,
      y: 185,
      width: 65,
      height: 0,
      rotation: 15,
    },
    {
      id: 'scored',
      layerId: 'score',
      name: 'Scored',
      type: 'line',
      x: 135,
      y: 200,
      width: 45,
      height: 0,
      rotation: -10,
    },
  ],
};

/** Waits for a non-empty scene and its material swatches to finish rendering. */
async function openFixturePreview(
  trigger: Locator,
  dialog: Locator,
): Promise<void> {
  await trigger.click();
  await expect(dialog).toBeVisible();
  // Software WebGL on CI can take several seconds. Surface any renderer error.
  await expect(dialog.locator('.preview-3d-message')).toHaveText('', {
    timeout: 20000,
  });
}

/** Marks the initial Artwork layer as Cut for fabrication fixtures. */
async function setInitialCut(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await page.getByRole('button', { name: 'Properties for Layer 1' }).click();
  const dialog = page.getByRole('dialog', { name: 'Layer properties' });
  await dialog.getByRole('button', { name: 'Layer type: Artwork' }).click();
  await dialog.getByRole('option', { name: 'Cut' }).click();
  await dialog.getByRole('button', { name: 'Confirm' }).click();
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
}

test('renders a distinct sphere for each material preset', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '3D Visualiser' }).click();
  const palette = page.getByRole('region', { name: 'Preview materials' });
  /** Reads the RGB average of the centre of a rendered material sphere. */
  async function colour(name: string): Promise<number[]> {
    return palette
      .getByRole('button', { name, exact: true })
      .locator('canvas')
      .evaluate((canvas: HTMLCanvasElement) => {
        const { width, height } = canvas;
        const data = canvas
          .getContext('2d')!
          .getImageData(width / 4, height / 4, width / 2, height / 2).data;
        const sum = [0, 0, 0];
        for (let i = 0; i < data.length; i += 4)
          for (let c = 0; c < 3; c++) sum[c] += data[i + c];
        return sum.map((channel) => channel / (data.length / 4));
      });
  }
  /** Measures the closest pair so every preset in a tab must be distinct. */
  async function closestPair(names: string[]): Promise<number> {
    const colours = await Promise.all(names.map(colour));
    return Math.min(
      ...colours.flatMap((first, index) =>
        colours
          .slice(index + 1)
          .map((second) =>
            Math.hypot(
              ...first.map((value, channel) => value - second[channel]),
            ),
          ),
      ),
    );
  }
  await expect(palette).toBeVisible();
  await expect(
    palette.getByRole('tab', { name: 'All', exact: true }),
  ).toHaveAttribute('aria-selected', 'true');
  await expect(
    palette.getByRole('tabpanel').locator('.preview-material-swatch'),
  ).toHaveCount(24);
  await palette.getByRole('tab', { name: 'Plastics' }).click();
  await expect(
    palette.getByRole('tabpanel').locator('.preview-material-swatch'),
  ).toHaveCount(9);
  await expect
    .poll(
      async () =>
        (await colour('White acrylic'))[0] - (await colour('Black acrylic'))[0],
    )
    .toBeGreaterThan(40);
  await expect
    .poll(() =>
      closestPair([
        'White acrylic',
        'Black acrylic',
        'Blue acrylic',
        'Red acrylic',
        'Green acrylic',
      ]),
    )
    .toBeGreaterThan(5);
  await palette.getByRole('tab', { name: 'Metals' }).click();
  await expect(
    palette.getByRole('tabpanel').locator('.preview-material-swatch'),
  ).toHaveCount(9);
  await expect
    .poll(async () => {
      const aluminium = await colour('Aluminium');
      const copper = await colour('Copper');
      return copper[0] - copper[2] - (aluminium[0] - aluminium[2]);
    })
    .toBeGreaterThan(10);
  await expect
    .poll(() => closestPair(['Aluminium', 'Brass', 'Copper', 'Steel', 'Gold']))
    .toBeGreaterThan(5);
  await palette.getByRole('tab', { name: 'Woods' }).click();
  await expect(
    palette.getByRole('tabpanel').locator('.preview-material-swatch'),
  ).toHaveCount(9);
  await expect
    .poll(async () => (await colour('Birch'))[0] - (await colour('Walnut'))[0])
    .toBeGreaterThan(30);
  await expect
    .poll(() => closestPair(['Birch', 'Oak', 'Walnut', 'MDF', 'Maple']))
    .toBeGreaterThan(5);
  await palette.getByRole('tab', { name: 'All', exact: true }).click();
  const allMaterials = palette.getByRole('tabpanel');
  await expect(allMaterials.getByRole('button')).toHaveCount(24);
  await expect(
    allMaterials.getByRole('button', { name: 'Blue acrylic' }),
  ).toBeVisible();
  await expect(
    allMaterials.getByRole('button', { name: 'Copper' }),
  ).toBeVisible();
  await allMaterials.getByRole('button', { name: 'Walnut' }).click();
  await palette.getByRole('tab', { name: 'Woods' }).click();
  await expect(palette.getByRole('button', { name: 'Walnut' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('offers and applies the additional material presets in each category', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: '3D Visualiser' }).click();
  const palette = page.getByRole('region', { name: 'Preview materials' });
  await expect(palette).toBeVisible();
  for (const [category, names] of [
    ['Woods', ['Cherry', 'Mahogany', 'Ash']],
    ['Plastics', ['Yellow acrylic', 'Purple acrylic', 'Clear acrylic']],
    ['Metals', ['Bronze', 'Titanium', 'Chrome']],
  ] as const) {
    await palette.getByRole('tab', { name: category }).click();
    for (const name of names) {
      const swatch = palette.getByRole('button', { name, exact: true });
      await swatch.click();
      await expect(swatch).toHaveAttribute('aria-pressed', 'true');
    }
  }
  await expect(
    page
      .getByRole('region', { name: 'Material settings' })
      .getByRole('slider', { name: 'Roughness' }),
  ).toHaveValue('10');
  await expect(
    page
      .getByRole('region', { name: 'Material settings' })
      .getByRole('slider', { name: 'Metallic' }),
  ).toHaveValue('90');
  await palette.getByRole('tab', { name: 'Plastics' }).click();
  await palette.getByRole('button', { name: 'Clear acrylic' }).click();
  await expect(
    page
      .getByRole('region', { name: 'Material settings' })
      .getByRole('slider', { name: 'Transparency' }),
  ).toHaveValue('65');
  await palette.getByRole('tab', { name: 'All', exact: true }).click();
  await expect(
    palette.getByRole('button', { name: 'Clear acrylic' }),
  ).toHaveAttribute('aria-pressed', 'true');
});

test('adds uploaded image materials and resets them on close and reload', async ({
  page,
}) => {
  await page.goto('/');
  await setInitialCut(page);
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(400, 310);
  await page.mouse.up();
  await page.getByRole('button', { name: '3D Visualiser' }).click();
  const dialog = page.getByRole('dialog', { name: '3D visualiser' });
  const palette = dialog.getByRole('region', { name: 'Preview materials' });
  await expect(palette).toBeVisible();
  await palette.getByRole('tab', { name: 'Woods' }).click();
  const choices = palette.getByRole('tabpanel');
  await expect(choices.locator('.preview-material-swatch')).toHaveCount(9);
  const initialPalette = await palette.boundingBox();
  const initialChoices = await choices.boundingBox();
  await expect(
    choices.locator('.preview-material-swatch').nth(8),
  ).toHaveAccessibleName('Add custom material to Woods');
  const addMaterial = choices.getByRole('button', {
    name: 'Add custom material to Woods',
  });
  await expect(addMaterial).toHaveCSS('color', 'rgb(181, 181, 181)');
  await expect(addMaterial.locator('svg circle')).toHaveAttribute(
    'stroke-dasharray',
    '18 18',
  );
  await expect(addMaterial.locator('svg path')).toHaveAttribute(
    'stroke-dasharray',
    '14 14',
  );
  await addMaterial.hover();
  await expect(addMaterial).toHaveCSS('color', 'rgb(112, 112, 112)');
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 16;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#c62719';
    context.fillRect(0, 0, 16, 16);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  const chooser = page.waitForEvent('filechooser');
  await addMaterial.click();
  await (
    await chooser
  ).setFiles({
    name: 'Custom red.png',
    mimeType: 'image/png',
    buffer: Buffer.from(image, 'base64'),
  });
  const custom = choices.getByRole('button', {
    name: 'Custom red',
    exact: true,
  });
  await expect(custom).toBeVisible();
  await expect(choices.locator('.preview-material-swatch')).toHaveCount(10);
  await expect(
    choices.locator('.preview-material-swatch').nth(8),
  ).toHaveAccessibleName('Custom red');
  await expect(
    choices.locator('.preview-material-swatch').last(),
  ).toHaveAccessibleName('Add custom material to Woods');
  await expect(palette.locator('.preview-material-status')).toHaveText(
    'Custom material added.',
  );
  expect((await palette.boundingBox())!.height).toBe(initialPalette!.height);
  expect((await choices.boundingBox())!.height).toBe(initialChoices!.height);
  const firstRow = await Promise.all(
    [0, 1, 2].map((index) =>
      choices.locator('.preview-material-swatch').nth(index).boundingBox(),
    ),
  );
  expect(firstRow.every((bounds) => bounds?.y === firstRow[0]?.y)).toBe(true);
  expect(
    await choices.evaluate(
      (element) => element.scrollHeight > element.clientHeight,
    ),
  ).toBe(true);
  await choices.hover();
  await page.mouse.wheel(0, 300);
  await expect
    .poll(() => choices.evaluate((element) => element.scrollTop))
    .toBeGreaterThan(0);
  await expect
    .poll(() =>
      custom.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
        const pixel = canvas
          .getContext('2d')!
          .getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data;
        return pixel[0] - pixel[1];
      }),
    )
    .toBeGreaterThan(40);
  const viewport = dialog.locator('.preview-3d-canvas');
  const original = await viewport.screenshot();
  await custom.click();
  await expect(custom).toHaveAttribute('aria-pressed', 'true');
  await expect
    .poll(async () => original.equals(await viewport.screenshot()))
    .toBe(false);
  await page
    .getByRole('region', { name: 'Material settings' })
    .getByLabel('Material colour')
    .fill('120');
  await page
    .getByRole('region', { name: 'Material settings' })
    .getByRole('button', { name: 'Reset material' })
    .click();
  await expect(
    page
      .getByRole('region', { name: 'Material settings' })
      .getByLabel('Material colour'),
  ).toHaveValue('0');
  await expect(custom).toHaveAttribute('aria-pressed', 'true');
  await page
    .getByRole('region', { name: 'Material settings' })
    .getByLabel('Material colour')
    .fill('120');
  await palette.getByRole('tab', { name: 'All', exact: true }).click();
  await expect(
    palette.getByRole('tabpanel').locator('.preview-material-swatch'),
  ).toHaveCount(25);
  await expect(
    palette.getByRole('button', { name: 'Custom red', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(
    page
      .getByRole('region', { name: 'Material settings' })
      .getByLabel('Material colour'),
  ).toHaveValue('120');
  await palette.getByRole('tab', { name: 'Woods' }).click();
  await expect(
    palette.getByRole('button', { name: 'Custom red', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '3D Visualiser' }).click();
  await expect(palette).toBeVisible();
  await expect(
    palette.getByRole('tab', { name: 'All', exact: true }),
  ).toHaveAttribute('aria-selected', 'true');
  await palette.getByRole('tab', { name: 'Woods' }).click();
  await expect(
    palette.getByRole('button', { name: 'Custom red', exact: true }),
  ).toHaveCount(0);
  await expect(
    palette.getByRole('tabpanel').locator('.preview-material-swatch'),
  ).toHaveCount(9);
  await palette
    .getByRole('tabpanel')
    .locator('input[type=file]')
    .setInputFiles({
      name: 'Custom red.png',
      mimeType: 'image/png',
      buffer: Buffer.from(image, 'base64'),
    });
  await expect(
    palette.getByRole('button', { name: 'Custom red', exact: true }),
  ).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: '3D Visualiser' }).click();
  const restored = page.getByRole('region', { name: 'Preview materials' });
  await expect(restored).toBeVisible();
  await restored.getByRole('tab', { name: 'Woods' }).click();
  await expect(
    restored.getByRole('button', { name: 'Custom red', exact: true }),
  ).toHaveCount(0);
  await expect(
    restored.getByRole('tabpanel').locator('.preview-material-swatch').last(),
  ).toHaveAccessibleName('Add custom material to Woods');
});

test('reports invalid images and allows temporary materials without storage', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', {
      value: {
        open: () => {
          throw new Error('Storage disabled');
        },
      },
    });
  });
  await page.goto('/');
  await page.getByRole('button', { name: '3D Visualiser' }).click();
  const palette = page.getByRole('region', { name: 'Preview materials' });
  await expect(palette).toBeVisible();
  await palette.getByRole('tab', { name: 'Plastics' }).click();
  const input = palette.getByRole('tabpanel').locator('input[type=file]');
  await input.setInputFiles({
    name: 'broken.png',
    mimeType: 'image/png',
    buffer: Buffer.from('not an image'),
  });
  await expect(palette.locator('.preview-material-status')).toHaveText(
    'Could not open that image. Choose a supported image file.',
  );
  await expect(
    palette.getByRole('tabpanel').locator('.preview-material-swatch'),
  ).toHaveCount(9);
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 4;
    canvas.getContext('2d')!.fillRect(0, 0, 4, 4);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await input.setInputFiles({
    name: 'Temporary.png',
    mimeType: 'image/png',
    buffer: Buffer.from(image, 'base64'),
  });
  await expect(
    palette.getByRole('button', { name: 'Temporary', exact: true }),
  ).toBeVisible();
  await input.setInputFiles({
    name: 'Another.png',
    mimeType: 'image/png',
    buffer: Buffer.from(image, 'base64'),
  });
  const buttons = palette
    .getByRole('tabpanel')
    .locator('.preview-material-swatch');
  await expect(buttons).toHaveCount(11);
  await expect(buttons.nth(8)).toHaveAccessibleName('Temporary');
  await expect(buttons.nth(9)).toHaveAccessibleName('Another');
  await expect(buttons.last()).toHaveAccessibleName(
    'Add custom material to Plastics',
  );
});

test('deletes an uploaded material from every tab after confirmation', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: '3D Visualiser' }).click();
  const palette = page.getByRole('region', { name: 'Preview materials' });
  await expect(palette).toBeVisible();
  await palette.getByRole('tab', { name: 'Woods' }).click();
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 4;
    canvas.getContext('2d')!.fillRect(0, 0, 4, 4);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await palette
    .getByRole('tabpanel')
    .locator('input[type=file]')
    .setInputFiles({
      name: 'Custom wood.png',
      mimeType: 'image/png',
      buffer: Buffer.from(image, 'base64'),
    });
  const custom = palette.getByRole('button', {
    name: 'Custom wood',
    exact: true,
  });
  await expect(custom).toBeVisible();
  await custom.click();
  await custom.hover();
  const remove = palette.getByRole('button', { name: 'Delete Custom wood' });
  await expect(remove).toBeVisible();
  await remove.click();
  const confirmation = page.getByRole('alertdialog', { name: 'Are you sure?' });
  await confirmation.getByRole('button', { name: 'Cancel' }).click();
  await expect(custom).toBeVisible();
  await expect(remove).toBeFocused();
  await remove.click();
  await confirmation.getByRole('button', { name: 'Delete' }).click();
  await expect(custom).toHaveCount(0);
  await expect(
    page
      .getByRole('region', { name: 'Material settings' })
      .getByRole('button', { name: 'Reset material' }),
  ).toBeDisabled();
  await palette.getByRole('tab', { name: 'All', exact: true }).click();
  await expect(
    palette.getByRole('button', { name: 'Custom wood', exact: true }),
  ).toHaveCount(0);
  await expect(
    palette.getByRole('button', { name: 'Delete Birch' }),
  ).toHaveCount(0);
});

test('renders wood, metal and plastic on single and separate engraved pieces', async ({
  page,
}) => {
  test.setTimeout(60000);
  await installMockFileSystem(page);
  await page.goto('/');
  for (const multiple of [false, true]) {
    const pieces = multiple
      ? [
          ...project.objects,
          { ...project.objects[0], id: 'second', name: 'Second', x: 300 },
          { ...project.objects[3], id: 'second-engrave', x: 315 },
        ]
      : project.objects;
    await page.evaluate(
      (contents) => {
        (
          window as unknown as { __projectTestFiles: MockFileState }
        ).__projectTestFiles.nextOpen = {
          name: 'preview.json',
          contents,
        };
      },
      JSON.stringify({
        ...project,
        name: multiple ? 'Multiple pieces' : 'Single piece',
        objects: pieces,
      }),
    );
    await page.getByRole('button', { name: 'File', exact: true }).click();
    await page.getByRole('button', { name: 'Open', exact: true }).click();
    await expect(
      page.getByRole('region', {
        name: multiple ? 'Multiple pieces' : 'Single piece',
      }),
    ).toBeVisible();
    await page.getByRole('button', { name: '3D Visualiser' }).click();
    const dialog = page.getByRole('dialog', { name: '3D visualiser' });
    const canvas = dialog.locator('.preview-3d-canvas');
    await expect(canvas).toBeVisible();
    const artwork = await page.locator('.artwork:visible').innerHTML();
    const images: Buffer[] = [];
    for (const [tab, name, texture] of [
      ['Woods', 'Birch', 'birch.jpg'],
      ['Metals', 'Brass', 'metal.jpg'],
      ['Plastics', 'Black acrylic', 'acrylic.jpg'],
    ] as const) {
      await dialog.getByRole('tab', { name: tab }).click();
      const response = multiple
        ? undefined
        : page.waitForResponse((result) => result.url().includes(texture));
      await dialog.getByRole('button', { name, exact: true }).click();
      if (response) await response;
      await expect(dialog.locator('.preview-material-status')).toHaveText('');
      images.push(await canvas.screenshot());
    }
    expect(images[0].equals(images[1])).toBe(false);
    expect(images[1].equals(images[2])).toBe(false);
    const bounds = (await canvas.boundingBox())!;
    await page.mouse.move(
      bounds.x + bounds.width / 2,
      bounds.y + bounds.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(
      bounds.x + bounds.width / 2 + 80,
      bounds.y + bounds.height / 2 + 30,
      { steps: 4 },
    );
    await page.mouse.up();
    expect((await canvas.screenshot()).equals(images[2])).toBe(false);
    await dialog.getByRole('slider', { name: 'Thickness' }).fill('8');
    await page.setViewportSize({ width: 900, height: 600 });
    await expect(canvas).toBeVisible();
    expect(await page.locator('.artwork:visible').innerHTML()).toBe(artwork);
    await page.keyboard.press('Escape');
  }
});

test('clears the previous material cache without touching other databases', async ({
  page,
}) => {
  await page.goto('/');
  await page.evaluate(async () => {
    for (const name of ['2d-design-preview-materials', 'unrelated-user-data'])
      await new Promise<void>((resolve, reject) => {
        const request = indexedDB.open(name, 1);
        request.onupgradeneeded = () =>
          request.result.createObjectStore('items');
        request.onsuccess = () => {
          request.result.close();
          resolve();
        };
        request.onerror = () => reject(request.error);
      });
  });
  await page.reload();
  await expect
    .poll(() =>
      page.evaluate(async () =>
        (await indexedDB.databases()).map((database) => database.name),
      ),
    )
    .not.toContain('2d-design-preview-materials');
  expect(
    await page.evaluate(async () =>
      (await indexedDB.databases()).map((database) => database.name),
    ),
  ).toContain('unrelated-user-data');
});

test('adjusts preview thickness and engraving depth in millimetres without editing the document', async ({
  page,
}) => {
  test.setTimeout(60000); // Two independent scene initialisations.
  await installMockFileSystem(page);
  await page.goto('/');
  await page.evaluate((contents) => {
    (
      window as unknown as { __projectTestFiles: MockFileState }
    ).__projectTestFiles.nextOpen = { name: 'preview.json', contents };
  }, JSON.stringify(project));
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  await expect(
    page.getByRole('region', { name: 'Preview fixture' }),
  ).toBeVisible();
  const artwork = await page.locator('.artwork:visible').innerHTML();
  const trigger = page.getByRole('button', { name: '3D Visualiser' });
  const dialog = page.getByRole('dialog', { name: '3D visualiser' });
  await openFixturePreview(trigger, dialog);
  const properties = dialog.getByRole('region', {
    name: '3D preview properties',
  });
  await expect(properties).toBeVisible();
  await expect(properties.getByRole('heading')).toHaveCount(0);
  const thickness = properties.getByRole('slider', { name: 'Thickness' });
  const depth = properties.getByRole('slider', { name: 'Engrave depth' });
  await expect(thickness).toHaveAttribute('aria-valuetext', '3.0 mm');
  await expect(depth).toHaveAttribute('aria-valuetext', '0.2 mm');
  await dialog.getByRole('button', { name: 'Front view' }).click();
  const canvas = dialog.locator('.preview-3d-canvas');
  const box = await canvas.boundingBox();
  const clip = {
    x: box!.x + box!.width / 2 - 160,
    y: box!.y + box!.height / 2 - 130,
    width: 320,
    height: 260,
  };
  const before = await page.screenshot({ clip });
  await thickness.fill('12');
  await expect(thickness).toHaveAttribute('aria-valuetext', '12.0 mm');
  const after = await page.screenshot({ clip });
  expect(after.equals(before)).toBe(false);
  await depth.fill('5');
  await expect(depth).toHaveAttribute('aria-valuetext', '5.0 mm');
  await thickness.fill('0.3');
  await expect(depth).toHaveValue('0.2');
  await expect(depth).toHaveAttribute('aria-valuetext', '0.2 mm');
  expect(await page.locator('.artwork:visible').innerHTML()).toBe(artwork);
  await depth.focus();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await openFixturePreview(trigger, dialog);
  await expect(properties).toBeVisible();
  await expect(thickness).toHaveAttribute('aria-valuetext', '3.0 mm');
  await expect(depth).toHaveAttribute('aria-valuetext', '0.2 mm');
});

test('edits material colour, brightness and transparency without changing artwork', async ({
  page,
}) => {
  test.setTimeout(60000); // Two independent scene initialisations.
  await installMockFileSystem(page);
  await page.goto('/');
  await page.evaluate((contents) => {
    (
      window as unknown as { __projectTestFiles: MockFileState }
    ).__projectTestFiles.nextOpen = { name: 'preview.json', contents };
  }, JSON.stringify(project));
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  await expect(
    page.getByRole('region', { name: 'Preview fixture' }),
  ).toBeVisible();
  const artwork = await page.locator('.artwork:visible').innerHTML();
  const trigger = page.getByRole('button', { name: '3D Visualiser' });
  const dialog = page.getByRole('dialog', { name: '3D visualiser' });
  await openFixturePreview(trigger, dialog);
  const palette = dialog.getByRole('region', { name: 'Preview materials' });
  await expect(palette).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: 'Material settings' })
      .getByRole('button', { name: 'Reset material' }),
  ).toBeDisabled();
  await palette.getByRole('tab', { name: 'Woods' }).click();
  const walnut = palette.getByRole('button', { name: 'Walnut', exact: true });
  await walnut.click();
  const colour = page
    .getByRole('region', { name: 'Material settings' })
    .getByLabel('Material colour');
  const brightness = page
    .getByRole('region', { name: 'Material settings' })
    .getByRole('slider', { name: 'Brightness' });
  const transparency = page
    .getByRole('region', { name: 'Material settings' })
    .getByRole('slider', { name: 'Transparency' });
  await expect(colour).toHaveValue('0');
  await expect(colour).toHaveCSS('--hue-thumb-color', '#ffffff');
  await expect(brightness).toHaveValue('100');
  await expect(transparency).toHaveValue('0');
  await colour.fill('10');
  await expect(colour).toHaveCSS('--hue-thumb-color', '#ff2a00');
  await expect(colour).toHaveAttribute('aria-valuetext', '10 degrees');
  await brightness.fill('80');
  await transparency.fill('35');
  await expect(brightness).toHaveAttribute('aria-valuetext', '80%');
  await expect(transparency).toHaveAttribute('aria-valuetext', '35%');
  await expect(walnut).toHaveAttribute('data-transparent', '');
  const pixel = await walnut
    .locator('canvas')
    .evaluate((canvas: HTMLCanvasElement) => {
      return [
        ...canvas
          .getContext('2d')!
          .getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data,
      ];
    });
  expect(pixel[0]).toBeGreaterThan(pixel[1]);
  expect(pixel[3]).toBeGreaterThan(0);
  expect(pixel[3]).toBeLessThan(255);
  await palette.getByRole('button', { name: 'Birch', exact: true }).click();
  await walnut.click();
  await expect(colour).toHaveValue('10');
  await expect(brightness).toHaveValue('80');
  await expect(transparency).toHaveValue('35');
  await palette.getByRole('tab', { name: 'All', exact: true }).click();
  const allWalnut = palette.getByRole('button', {
    name: 'Walnut',
    exact: true,
  });
  await expect(allWalnut).toHaveAttribute('aria-pressed', 'true');
  await expect(allWalnut).toHaveAttribute('data-transparent', '');
  const canvas = dialog.locator('.preview-3d-canvas');
  const box = await canvas.boundingBox();
  const clip = {
    x: box!.x + box!.width / 2 - 120,
    y: box!.y + box!.height / 2 - 90,
    width: 240,
    height: 180,
  };
  const before = await page.screenshot({ clip });
  await transparency.fill('100');
  const after = await page.screenshot({ clip });
  expect(after.equals(before)).toBe(false);
  await expect
    .poll(() =>
      allWalnut
        .locator('canvas')
        .evaluate(
          (sphere: HTMLCanvasElement) =>
            sphere
              .getContext('2d')!
              .getImageData(sphere.width / 2, sphere.height / 2, 1, 1).data[3],
        ),
    )
    .toBe(0);
  await palette.getByRole('tab', { name: 'Woods' }).click();
  await palette.getByRole('button', { name: 'Birch', exact: true }).click();
  await brightness.fill('50');
  await walnut.click();
  await expect(transparency).toHaveValue('100');
  const resetMaterial = page
    .getByRole('region', { name: 'Material settings' })
    .getByRole('button', { name: 'Reset material' });
  await expect(resetMaterial).toBeEnabled();
  await resetMaterial.click();
  await expect(walnut).toHaveAttribute('aria-pressed', 'true');
  await expect(walnut).not.toHaveAttribute('data-transparent', '');
  await expect(colour).toHaveValue('0');
  await expect(brightness).toHaveValue('100');
  await expect(transparency).toHaveValue('0');
  await expect(
    page
      .getByRole('region', { name: 'Material settings' })
      .getByRole('slider', { name: 'Roughness' }),
  ).toHaveValue('85');
  await expect(
    page
      .getByRole('region', { name: 'Material settings' })
      .getByRole('slider', { name: 'Metallic' }),
  ).toHaveValue('0');
  await palette.getByRole('button', { name: 'Birch', exact: true }).click();
  await expect(brightness).toHaveValue('50');
  await walnut.click();
  await expect(brightness).toHaveValue('100');
  expect(await page.locator('.artwork:visible').innerHTML()).toBe(artwork);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await openFixturePreview(trigger, dialog);
  await expect(palette).toBeVisible();
  await expect(brightness).toHaveValue('100');
  await expect(transparency).toHaveValue('0');
  await palette.getByRole('tab', { name: 'Woods' }).click();
  await palette.getByRole('button', { name: 'Walnut', exact: true }).click();
  await expect(colour).toHaveValue('0');
  await expect(brightness).toHaveValue('100');
  await expect(transparency).toHaveValue('0');
});

test('loads the current document into a large interactive viewport and releases it on close', async ({
  page,
}) => {
  const errors: string[] = [];
  const requests: string[] = [];
  const responses = new Map<string, boolean>();
  page.on('request', (request) => requests.push(request.url()));
  page.on('response', (response) =>
    responses.set(response.url(), response.ok()),
  );
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await installMockFileSystem(page);
  await page.goto('/');
  await page.evaluate((contents) => {
    (
      window as unknown as { __projectTestFiles: MockFileState }
    ).__projectTestFiles.nextOpen = { name: 'preview.json', contents };
  }, JSON.stringify(project));
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  await expect(
    page.getByRole('region', { name: 'Preview fixture' }),
  ).toBeVisible();
  expect(requests.some((url) => url.includes('clipper2z.wasm'))).toBe(false);
  const trigger = page.getByRole('button', { name: '3D Visualiser' });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: '3D visualiser' });
  const canvas = dialog.locator('.preview-3d-canvas');
  await expect(dialog).toBeVisible();
  await expect(canvas).toBeVisible({ timeout: 20000 });
  expect(requests.some((url) => url.includes('clipper2z.wasm'))).toBe(true);
  await expect(canvas).toBeFocused();
  await expect(
    dialog.getByRole('button', { name: 'Close 3D visualiser' }),
  ).toHaveCount(0);
  await page.keyboard.press('Shift+Tab');
  await expect(
    dialog.getByRole('slider', { name: 'Engrave depth' }),
  ).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(canvas).toBeFocused();
  const box = await canvas.boundingBox();
  expect(box!.width).toBeGreaterThan(800);
  expect(box!.height).toBeGreaterThan(500);
  const artworkBeforeViews = await page.locator('.artwork:visible').innerHTML();
  const before = await canvas.screenshot();
  const viewControls = dialog.getByRole('group', {
    name: '3D view perspectives',
  });
  const resetButton = viewControls.getByRole('button', {
    name: 'Reset camera',
  });
  await expect(resetButton).toBeVisible();
  const viewButtons = viewControls.locator('.preview-view-button');
  await expect(viewButtons).toHaveCount(4);
  await expect(viewButtons.locator('svg[aria-hidden="true"]')).toHaveCount(4);
  expect(
    (await viewButtons.allTextContents()).every((text) => text.trim() === ''),
  ).toBe(true);
  const icons = await viewButtons.locator('svg').evaluateAll((elements) =>
    elements.map((svg) => ({
      viewBox: svg.getAttribute('viewBox'),
      fill: svg.getAttribute('fill'),
      paths: Array.from(svg.querySelectorAll('path'), (path) =>
        path.getAttribute('d'),
      ),
    })),
  );
  expect(
    icons.every(
      (icon) => icon.viewBox === '0 0 256 256' && icon.fill === 'currentColor',
    ),
  ).toBe(true);
  expect(icons.every((icon) => icon.paths[0] === icons[0].paths[0])).toBe(true);
  expect(icons.map((icon) => icon.paths.length)).toEqual([1, 2, 2, 2]);
  expect(new Set(icons.slice(1).map((icon) => icon.paths[1])).size).toBe(3);
  const groupBox = await viewControls.boundingBox();
  const dialogBox = await dialog.boundingBox();
  expect(groupBox!.x - dialogBox!.x).toBeCloseTo(12, 2);
  expect(groupBox!.y + groupBox!.height / 2).toBeCloseTo(
    dialogBox!.y + dialogBox!.height / 2,
    2,
  );
  /** Captures the rendered camera view after moving the pointer off the controls. */
  async function captureView(name: string): Promise<Buffer> {
    await viewControls.getByRole('button', { name }).click();
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
    return canvas.screenshot();
  }
  const topView = await captureView('Top view');
  const frontView = await captureView('Front view');
  const rightView = await captureView('Right view');
  expect(topView.equals(before)).toBe(false);
  expect(frontView.equals(topView)).toBe(false);
  expect(rightView.equals(frontView)).toBe(false);
  const topAgain = await captureView('Top view');
  // GPU antialiasing can vary slightly between identical camera renders.
  /** Compares rendered views while allowing minor GPU antialiasing differences. */
  async function imageDifference(
    first: Buffer,
    second: Buffer,
  ): Promise<number> {
    return page.evaluate(
      async ([first, second]) => {
        const image1 = await createImageBitmap(
          new Blob([new Uint8Array(first)], { type: 'image/png' }),
        );
        const image2 = await createImageBitmap(
          new Blob([new Uint8Array(second)], { type: 'image/png' }),
        );
        const buffer = new OffscreenCanvas(image1.width, image1.height);
        const context = buffer.getContext('2d')!;
        context.drawImage(image1, 0, 0);
        const a = context.getImageData(0, 0, image1.width, image1.height).data;
        context.clearRect(0, 0, image1.width, image1.height);
        context.drawImage(image2, 0, 0);
        const b = context.getImageData(0, 0, image1.width, image1.height).data;
        let changed = 0;
        for (let i = 0; i < a.length; i += 4)
          if (
            Math.max(
              Math.abs(a[i] - b[i]),
              Math.abs(a[i + 1] - b[i + 1]),
              Math.abs(a[i + 2] - b[i + 2]),
            ) > 4
          )
            changed++;
        const total = image1.width * image1.height;
        image1.close();
        image2.close();
        return changed / total;
      },
      [Array.from(first), Array.from(second)],
    );
  }
  expect(await imageDifference(topView, topAgain)).toBeLessThan(0.005);
  await captureView('Isometric view');
  const palette = dialog.getByRole('region', { name: 'Preview materials' });
  const tabs = palette.getByRole('tablist', { name: 'Material types' });
  const plastics = tabs.getByRole('tab', { name: 'Plastics' });
  const metals = tabs.getByRole('tab', { name: 'Metals' });
  const woods = tabs.getByRole('tab', { name: 'Woods' });
  await expect(tabs.getByRole('tab')).toHaveCount(4);
  await expect(tabs.getByRole('tab')).toHaveText([
    'All',
    'Woods',
    'Plastics',
    'Metals',
  ]);
  await expect(palette.getByRole('heading')).toHaveCount(0);
  const paletteBounds = await palette.boundingBox();
  expect(paletteBounds!.y - dialogBox!.y).toBeCloseTo(12, 1);
  await expect(
    tabs.getByRole('tab', { name: 'All', exact: true }),
  ).toHaveAttribute('aria-selected', 'true');
  await expect(
    palette.getByRole('tabpanel').locator('.preview-material-swatch'),
  ).toHaveCount(24);
  await plastics.click();
  await expect(plastics).toHaveAttribute('aria-selected', 'true');
  await expect(palette.getByRole('tabpanel')).toHaveCount(1);
  await expect(
    palette.getByRole('tabpanel').locator('.preview-material-swatch'),
  ).toHaveCount(9);
  const plasticSwatches = await palette
    .getByRole('tabpanel')
    .getByRole('button')
    .all();
  const plasticBounds = await Promise.all(
    plasticSwatches.slice(0, 3).map((swatch) => swatch.boundingBox()),
  );
  expect(
    plasticBounds.every((bounds) => bounds?.y === plasticBounds[0]?.y),
  ).toBe(true);
  const blackAcrylic = palette
    .locator('[role="tabpanel"]')
    .nth(2)
    .locator('button[aria-label="Black acrylic"]');
  const birch = palette.getByRole('button', { name: 'Birch' });
  const roughness = page
    .getByRole('region', { name: 'Material settings' })
    .getByRole('slider', { name: 'Roughness' });
  const metalness = page
    .getByRole('region', { name: 'Material settings' })
    .getByRole('slider', { name: 'Metallic' });
  await expect(roughness).toHaveValue('85');
  await expect(metalness).toHaveValue('0');
  expect(requests.some((url) => url.includes('/textures/acrylic.jpg'))).toBe(
    false,
  );
  // Each accessible swatch contains a transparent, rendered sphere preview.
  const sphere = blackAcrylic.locator('canvas');
  await expect(sphere).toHaveAttribute('aria-hidden', 'true');
  await expect
    .poll(() =>
      sphere.evaluate((element: HTMLCanvasElement) => {
        const { width, height } = element;
        const pixels = element
          .getContext('2d')!
          .getImageData(0, 0, width, height).data;
        return [pixels[3], pixels[((height / 2) * width + width / 2) * 4 + 3]];
      }),
    )
    .toEqual([0, 255]);
  // Partially covered edge pixels demonstrate antialiasing, not a jagged mask.
  await expect
    .poll(() =>
      sphere.evaluate((element: HTMLCanvasElement) => {
        const pixels = element
          .getContext('2d')!
          .getImageData(0, 0, element.width, element.height).data;
        let softened = 0;
        for (let i = 3; i < pixels.length; i += 4)
          if (pixels[i] > 0 && pixels[i] < 255) softened++;
        return softened;
      }),
    )
    .toBeGreaterThan(0);
  await blackAcrylic.click();
  await expect
    .poll(() => requests.some((url) => url.includes('/textures/acrylic.jpg')))
    .toBe(true);
  await expect(blackAcrylic).toHaveAttribute('aria-pressed', 'true');
  await expect(blackAcrylic).toHaveCSS('width', '64px');
  await expect(blackAcrylic).toHaveCSS('height', '64px');
  await expect(blackAcrylic).toHaveCSS('outline-color', 'rgb(0, 0, 0)');
  const blackPreview = await page.screenshot({
    clip: {
      x: box!.x + box!.width / 2 - 50,
      y: box!.y + box!.height / 2 - 50,
      width: 100,
      height: 100,
    },
  });
  await woods.click();
  expect(requests.some((url) => url.includes('/textures/mdf.jpg'))).toBe(false);
  expect(requests.some((url) => url.includes('/textures/birch.jpg'))).toBe(
    false,
  );
  await expect(woods).toHaveAttribute('aria-selected', 'true');
  await expect(blackAcrylic).toBeHidden();
  await expect(roughness).toHaveValue('30');
  await expect(
    palette.getByRole('tabpanel').locator('.preview-material-swatch'),
  ).toHaveCount(9);
  const mdf = palette.getByRole('button', { name: 'MDF' });
  await mdf.click();
  await expect
    .poll(() =>
      [...responses].some(
        ([url, ok]) => ok && url.includes('/textures/mdf.jpg'),
      ),
    )
    .toBe(true);
  await expect(mdf).toHaveAttribute('aria-pressed', 'true');
  await expect(roughness).toHaveValue('90');
  await expect(metalness).toHaveValue('0');
  await birch.click();
  await expect
    .poll(() =>
      [...responses].some(
        ([url, ok]) => ok && url.includes('/textures/birch.jpg'),
      ),
    )
    .toBe(true);
  await expect(birch).toHaveAttribute('aria-pressed', 'true');
  await expect(blackAcrylic).toHaveAttribute('aria-pressed', 'false');
  await expect(roughness).toHaveValue('85');
  await expect(metalness).toHaveValue('0');
  const birchPreview = await page.screenshot({
    clip: {
      x: box!.x + box!.width / 2 - 50,
      y: box!.y + box!.height / 2 - 50,
      width: 100,
      height: 100,
    },
  });
  expect(blackPreview.equals(birchPreview)).toBe(false);
  await metalness.fill('100');
  await expect(metalness).toHaveAttribute('aria-valuetext', '100%');
  expect(
    requests.filter((url) => url.includes('/textures/birch.jpg')),
  ).toHaveLength(1);
  const metalPreview = await page.screenshot({
    clip: {
      x: box!.x + box!.width / 2 - 50,
      y: box!.y + box!.height / 2 - 50,
      width: 100,
      height: 100,
    },
  });
  expect(metalPreview.equals(birchPreview)).toBe(false);
  await roughness.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(roughness).toHaveValue('84');
  await woods.focus();
  await page.keyboard.press('ArrowRight');
  await expect(plastics).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(metals).toBeFocused();
  await expect(metals).toHaveAttribute('aria-selected', 'true');
  expect(requests.some((url) => url.includes('/textures/metal.jpg'))).toBe(
    false,
  );
  await palette.getByRole('button', { name: 'Aluminium' }).click();
  await expect
    .poll(() =>
      [...responses].some(
        ([url, ok]) => ok && url.includes('/textures/metal.jpg'),
      ),
    )
    .toBe(true);
  await expect(roughness).toHaveValue('38');
  await expect(metalness).toHaveValue('70');
  expect(await page.locator('.artwork:visible').innerHTML()).toBe(
    artworkBeforeViews,
  );
  const resetReference = await captureView('Reset camera');
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    box!.x + box!.width / 2 + 100,
    box!.y + box!.height / 2 + 40,
    { steps: 5 },
  );
  await page.mouse.up();
  const orbited = await canvas.screenshot();
  expect(orbited.equals(before)).toBe(false);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(
    box!.x + box!.width / 2 + 140,
    box!.y + box!.height / 2 + 60,
  );
  await page.mouse.up({ button: 'right' });
  const panned = await canvas.screenshot();
  expect(panned.equals(orbited)).toBe(false);
  await dialog.getByRole('slider', { name: 'Engrave depth' }).focus();
  await page.keyboard.press('Tab');
  await expect(canvas).toBeFocused();
  await expect(canvas).toHaveCSS('outline-style', 'solid');
  await page.keyboard.down('Space');
  await expect(canvas).toHaveCSS('cursor', 'grab');
  await expect(canvas).toHaveCSS('outline-style', 'none');
  await page.mouse.down();
  await expect(canvas).toHaveCSS('cursor', 'grabbing');
  await page.mouse.move(
    box!.x + box!.width / 2 + 190,
    box!.y + box!.height / 2 + 90,
    { steps: 5 },
  );
  await page.mouse.up();
  await expect(canvas).toHaveCSS('cursor', 'grab');
  await page.keyboard.up('Space');
  await expect(canvas).toHaveCSS('outline-style', 'none');
  const spacePanned = await canvas.screenshot();
  expect(spacePanned.equals(panned)).toBe(false);
  await page.mouse.down({ button: 'middle' });
  await expect(canvas).toHaveCSS('cursor', 'grabbing');
  await page.mouse.move(
    box!.x + box!.width / 2 + 220,
    box!.y + box!.height / 2 + 110,
    { steps: 5 },
  );
  await page.mouse.up({ button: 'middle' });
  const middlePanned = await canvas.screenshot();
  expect(middlePanned.equals(spacePanned)).toBe(false);
  await page.keyboard.down('Space');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(canvas).not.toHaveCSS('cursor', 'grab');
  await page.keyboard.up('Space');
  await page.mouse.wheel(0, -250);
  const zoomed = await canvas.screenshot();
  expect(zoomed.equals(middlePanned)).toBe(false);
  const resetView = await captureView('Reset camera');
  expect(await imageDifference(resetReference, resetView)).toBeLessThan(0.005);
  await roughness.focus();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(canvas).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await page.getByRole('button', { name: 'Hide Cut', exact: true }).click();
  await trigger.click();
  await expect(dialog.getByRole('status')).toContainText(
    'visible closed Cut Path',
  );
  await expect(canvas).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(canvas).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('dismisses the 3D preview by clicking the backdrop', async ({ page }) => {
  await page.goto('/');
  const trigger = page.getByRole('button', { name: '3D Visualiser' });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: '3D visualiser' });
  await expect(dialog.locator('.preview-3d-canvas')).toBeVisible();
  await expect(dialog).toHaveCSS('background-color', 'rgb(250, 250, 250)');
  // Sample the actual WebGL image away from the rounded edge and controls.
  await expect
    .poll(async () => {
      const screenshot = await dialog
        .locator('.preview-3d-canvas')
        .screenshot();
      return page.evaluate(async (bytes) => {
        const bitmap = await createImageBitmap(
          new Blob([new Uint8Array(bytes)], { type: 'image/png' }),
        );
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const context = canvas.getContext('2d')!;
        context.drawImage(bitmap, 0, 0);
        const colour = [...context.getImageData(24, 24, 1, 1).data].slice(0, 3);
        bitmap.close();
        return colour;
      }, Array.from(screenshot));
    })
    .toEqual([250, 250, 250]);
  const bounds = await dialog.boundingBox();
  await page.mouse.click(bounds!.x - 4, bounds!.y + 20);
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('reports a missing texture and keeps the preview usable', async ({
  page,
}) => {
  await page.route('**/textures/birch.jpg', (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.goto('/');
  await setInitialCut(page);
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(400, 310);
  await page.mouse.up();
  await page.getByRole('button', { name: '3D Visualiser' }).click();
  const dialog = page.getByRole('dialog', { name: '3D visualiser' });
  await expect(dialog.locator('.preview-3d-canvas')).toBeVisible();
  const palette = dialog.getByRole('region', { name: 'Preview materials' });
  await palette.getByRole('tab', { name: 'Woods' }).click();
  await palette.getByRole('button', { name: 'Birch' }).click();
  const status = palette.locator('.preview-material-status');
  await expect(status).toHaveText('Material texture could not be loaded.');
  await expect(dialog.locator('.preview-3d-canvas')).toBeVisible();
  await palette.getByRole('tab', { name: 'Plastics' }).click();
  await palette.getByRole('button', { name: 'Black acrylic' }).click();
  await expect(status).toBeEmpty();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('keeps preview controls available on an empty document without constructing a sheet', async ({
  page,
}) => {
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.goto('/');
  await page.getByRole('button', { name: '3D Visualiser' }).click();
  const dialog = page.getByRole('dialog', { name: '3D visualiser' });
  await expect(dialog.locator('.preview-3d-message')).toHaveText(
    'There is no visible cut, engraving or score geometry to preview.',
  );
  await expect(dialog.locator('.preview-3d-canvas')).toBeVisible();
  // Vite loads a URL module, but the WebAssembly binary is not fetched for an empty scene.
  expect(
    requests.some(
      (url) =>
        url.includes('clipper2z.wasm') &&
        !new URL(url).searchParams.has('import'),
    ),
  ).toBe(false);
  const perspectives = dialog.getByRole('group', {
    name: '3D view perspectives',
  });
  await expect(perspectives.getByRole('button')).toHaveCount(5);
  await perspectives.getByRole('button', { name: 'Top view' }).click();
  await perspectives.getByRole('button', { name: 'Reset camera' }).click();
  const materials = dialog.getByRole('region', { name: 'Preview materials' });
  const materialSettings = dialog.getByRole('region', {
    name: 'Material settings',
  });
  await expect(materials).toHaveCSS('padding', '16px 12px');
  await expect(materialSettings).toHaveCSS('padding', '16px 12px');
  await expect(
    dialog.getByRole('region', { name: '3D preview properties' }),
  ).toHaveCSS('padding', '16px 12px');
  const materialBox = (await materials.boundingBox())!;
  const settingsBox = (await materialSettings.boundingBox())!;
  expect(settingsBox.y - (materialBox.y + materialBox.height)).toBe(8);
  expect(settingsBox.width).toBe(materialBox.width);
  await expect(materialSettings.getByLabel('Material colour')).toBeVisible();
  const sliderEdges = await materialSettings
    .locator('.preview-material-slider')
    .first()
    .evaluate((row) => {
      const label = row.querySelector('span')!.getBoundingClientRect();
      const value = row.querySelector('output')!.getBoundingClientRect();
      const track = row.querySelector('input')!.getBoundingClientRect();
      return {
        labelLeft: label.left,
        valueRight: value.right,
        trackLeft: track.left,
        trackRight: track.right,
      };
    });
  expect(sliderEdges.labelLeft).toBeCloseTo(sliderEdges.trackLeft, 1);
  expect(sliderEdges.valueRight).toBeCloseTo(sliderEdges.trackRight, 1);
  await materials.getByRole('tab', { name: 'Woods' }).click();
  await materials.getByRole('button', { name: 'MDF' }).click();
  await expect(materials.getByRole('button', { name: 'MDF' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page
    .getByRole('region', { name: 'Material settings' })
    .getByRole('slider', { name: 'Roughness' })
    .fill('50');
  await expect(
    page
      .getByRole('region', { name: 'Material settings' })
      .getByRole('slider', { name: 'Roughness' }),
  ).toHaveValue('50');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(dialog.locator('.preview-3d-canvas')).toHaveCount(0);
});

test('closing while WebAssembly loads cannot leave a stale renderer', async ({
  page,
}) => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/*clipper2z.wasm*', async (route) => {
    await gate;
    await route.continue();
  });
  try {
    await page.goto('/');
    await setInitialCut(page);
    await page.getByRole('button', { name: 'Shapes', exact: true }).click();
    await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
    await page.mouse.move(300, 250);
    await page.mouse.down();
    await page.mouse.move(400, 310);
    await page.mouse.up();
    const trigger = page.getByRole('button', { name: '3D Visualiser' });
    const request = page.waitForRequest((item) =>
      item.url().includes('clipper2z.wasm'),
    );
    await trigger.click();
    await request;
    const dialog = page.getByRole('dialog', { name: '3D visualiser' });
    await page.keyboard.press('Escape');
    await trigger.click();
    release();
    await expect(dialog.locator('.preview-3d-canvas')).toHaveCount(1, {
      timeout: 20000,
    });
    await page.keyboard.press('Escape');
    await expect(dialog.locator('.preview-3d-canvas')).toHaveCount(0);
  } finally {
    release();
  }
});

test('explains when cut geometry cannot be previewed reliably', async ({
  page,
}) => {
  await page.goto('/');
  await setInitialCut(page);
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  for (let i = 0; i < 2; i++) {
    await page.mouse.move(300, 250);
    await page.mouse.down();
    await page.mouse.move(400, 310);
    await page.mouse.up();
  }
  await page.getByRole('button', { name: '3D Visualiser' }).click();
  const dialog = page.getByRole('dialog', { name: '3D visualiser' });
  await expect(dialog.getByRole('status')).toContainText(
    'duplicates another cut contour',
  );
  await expect(dialog.locator('.preview-3d-canvas')).toHaveCount(0);
});

for (const [label, circles] of [
  ['single circle', [{ x: 100, y: 100, width: 100 }]],
  [
    'two circles',
    [
      { x: 80, y: 100, width: 80 },
      { x: 200, y: 100, width: 80 },
    ],
  ],
  [
    'circle with hole',
    [
      { x: 100, y: 100, width: 100 },
      { x: 130, y: 130, width: 40 },
    ],
  ],
] as const) {
  test(`renders ${label} as finished pieces`, async ({ page }) => {
    await installMockFileSystem(page);
    await page.goto('/');
    const fixture = {
      format: '2d-design',
      version: 9,
      name: label,
      unit: 'mm',
      activeLayerId: 'cut',
      layers: [{ id: 'cut', name: 'Cut', type: 'cut' }],
      objects: circles.map((circle, index) => ({
        id: `circle-${index}`,
        name: `Circle ${index + 1}`,
        layerId: 'cut',
        type: 'circle',
        x: circle.x,
        y: circle.y,
        width: circle.width,
        height: circle.width,
        rotation: 0,
      })),
    };
    await page.evaluate((contents) => {
      (
        window as unknown as { __projectTestFiles: MockFileState }
      ).__projectTestFiles.nextOpen = { name: 'circles.json', contents };
    }, JSON.stringify(fixture));
    await page.getByRole('button', { name: 'File', exact: true }).click();
    await page.getByRole('button', { name: 'Open', exact: true }).click();
    await expect(page.getByRole('region', { name: label })).toBeVisible();
    await page.getByRole('button', { name: '3D Visualiser' }).click();
    const dialog = page.getByRole('dialog', { name: '3D visualiser' });
    const canvas = dialog.locator('.preview-3d-canvas');
    await expect(canvas).toBeVisible({ timeout: 20000 });
    await page.keyboard.press('Escape');
    await expect(canvas).toHaveCount(0);
  });
}

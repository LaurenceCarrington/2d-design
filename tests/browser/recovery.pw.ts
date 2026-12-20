// Exercises opt-in recovery, completed edits, failures, and multiple documents.
import { installMockFileSystem, saveAndRead } from './file-system-helper';
import { expect, test, type Page } from '@playwright/test';

/** Draws one rectangle through the normal canvas interaction. */
async function drawRectangle(page: Page, x = 300): Promise<void> {
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(x, 250);
  await page.mouse.down();
  await page.mouse.move(x + 80, 320, { steps: 4 });
  await page.mouse.up();
}

/** Waits for IndexedDB's actual committed recovery transaction. */
async function waitForSaved(page: Page, count: number): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
          const request = indexedDB.open('2d-design-project-recovery');
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        const rows = await new Promise<
          { projects: string[]; activeIndex: number }[]
        >((resolve, reject) => {
          const request = db
            .transaction('workspaces')
            .objectStore('workspaces')
            .getAll();
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        db.close();
        return rows.map(
          (row) => JSON.parse(row.projects[row.activeIndex]).objects.length,
        );
      }),
    )
    .toContain(count);
}

/** Waits for a history checkpoint to finish its IndexedDB transaction. */
async function waitForVersions(page: Page, count: number): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const db = await new Promise<IDBDatabase>((resolve) => {
          const request = indexedDB.open('2d-design-project-recovery');
          request.onsuccess = () => resolve(request.result);
        });
        const records = await new Promise<{ versions?: unknown[] }[]>(
          (resolve) => {
            const request = db
              .transaction('workspaces')
              .objectStore('workspaces')
              .getAll();
            request.onsuccess = () => resolve(request.result);
          },
        );
        db.close();
        return Math.max(
          0,
          ...records.map((record) => record.versions?.length ?? 0),
        );
      }),
    )
    .toBe(count);
}

test('offers recovery on first load and restores completed edits after reload', async ({
  page,
}) => {
  await page.goto('/');
  const prompt = page.getByRole('region', {
    name: 'Keep a local backup?',
  });
  await expect(prompt).toBeVisible();
  const promptBounds = (await prompt.boundingBox())!;
  expect(1000 - promptBounds.x - promptBounds.width).toBeCloseTo(
    700 - promptBounds.y - promptBounds.height,
    1,
  );
  await expect(prompt).toContainText(
    'Automatically save your edits in this browser so you can recover them after a crash or work offline.',
  );
  await expect(prompt).toContainText(
    'Your work stays on this device. Browser data can be cleared, so remember to save your project files too.',
  );
  await prompt.getByRole('button', { name: 'Enable local recovery' }).click();
  await expect(prompt).toHaveCount(0);
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(380, 320);
  await page.mouse.up();
  const rectangle = page.locator('.artwork rect');
  const before = await rectangle.evaluate((el) =>
    ['x', 'y', 'width', 'height'].map((key) => el.getAttribute(key)),
  );
  await waitForSaved(page, 1);
  await page.reload();
  await expect(page.locator('.artwork rect')).toHaveCount(1);
  expect(
    await page
      .locator('.artwork rect')
      .evaluate((el) =>
        ['x', 'y', 'width', 'height'].map((key) => el.getAttribute(key)),
      ),
  ).toEqual(before);
  await expect(prompt).toHaveCount(0);
});

test('keeps the prompt and its actions accessible on a small window', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 300 });
  await page.goto('/');
  const prompt = page.getByRole('region', { name: 'Keep a local backup?' });
  await expect(prompt).toBeVisible();
  const bounds = (await prompt.boundingBox())!;
  expect(360 - bounds.x - bounds.width).toBeCloseTo(
    300 - bounds.y - bounds.height,
    1,
  );
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.y).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(360);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(300);
  await expect(
    prompt.getByRole('button', { name: 'Not now' }),
  ).toBeInViewport();
  await expect(
    prompt.getByRole('button', { name: 'Enable local recovery' }),
  ).toBeInViewport();
});

test('remembers a decline and can be enabled later in Settings', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Not now' }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await expect(
    page.getByRole('region', { name: 'Keep a local backup?' }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await settings.getByRole('button', { name: 'Recovery', exact: true }).click();
  await settings.getByLabel('Local recovery').check();
  await expect(settings.getByLabel('Local recovery')).toBeChecked();
  await settings.getByRole('button', { name: 'Close settings' }).click();
  await drawRectangle(page);
  await waitForSaved(page, 1);
  await page.reload();
  await expect(page.locator('.artwork rect')).toHaveCount(1);
});

test('keeps all open projects recoverable and lets users switch between them', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Enable local recovery' }).click();
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(380, 320);
  await page.mouse.up();
  await waitForSaved(page, 1);
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await drawRectangle(page, 450);
  await waitForSaved(page, 1);
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const db = await new Promise<IDBDatabase>((resolve) => {
          const r = indexedDB.open('2d-design-project-recovery');
          r.onsuccess = () => resolve(r.result);
        });
        const values = await new Promise<{ projects: string[] }[]>(
          (resolve) => {
            const r = db
              .transaction('workspaces')
              .objectStore('workspaces')
              .getAll();
            r.onsuccess = () => resolve(r.result);
          },
        );
        db.close();
        return Math.max(...values.map((v) => v.projects.length));
      }),
    )
    .toBe(2);
  await page.reload();
  await expect(page.getByRole('region', { name: 'Untitled 2' })).toBeVisible();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await settings.getByRole('button', { name: 'Recovery', exact: true }).click();
  await settings
    .getByRole('button', { name: 'Untitled 1', exact: true })
    .click();
  await expect(page.getByRole('region', { name: 'Untitled 1' })).toBeVisible();
  await expect(
    page.locator('.document-editor:not([hidden]) .artwork rect'),
  ).toHaveCount(1);
});

test('reports unavailable storage without enabling recovery', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', {
      value: {
        open() {
          throw new DOMException('Storage blocked', 'SecurityError');
        },
      },
    });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  const prompt = page.getByRole('region', {
    name: 'Keep a local backup?',
  });
  await prompt.getByRole('button', { name: 'Enable local recovery' }).click();
  await expect(prompt.getByRole('status')).toBeVisible();
  expect(
    await page.evaluate(() =>
      localStorage.getItem('2d-design-local-recovery-choice-v1'),
    ),
  ).not.toBe('enabled');
  await prompt.getByRole('button', { name: 'Not now' }).click();
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
});

test('keeps duplicated tabs from overwriting each other', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Enable local recovery' }).click();
  await drawRectangle(page);
  await waitForSaved(page, 1);
  const [other] = await Promise.all([
    page.waitForEvent('popup'),
    page.evaluate(() => window.open(location.href, '_blank')),
  ]);
  await expect(other.locator('.artwork rect')).toHaveCount(1);
  await drawRectangle(other, 500);
  await waitForSaved(other, 2);
  const [third] = await Promise.all([
    other.waitForEvent('popup'),
    other.evaluate(() => window.open(location.href, '_blank')),
  ]);
  await expect(third.locator('.artwork rect')).toHaveCount(2);
  await drawRectangle(third, 650);
  await waitForSaved(third, 3);
  await page.reload();
  await expect(page.locator('.artwork rect')).toHaveCount(1);
  await other.reload();
  await expect(other.locator('.artwork rect')).toHaveCount(2);
});

test('preserves an unreadable recovery record when the user retries', async ({
  page,
}) => {
  await page.goto('/');
  await page.evaluate(async () => {
    localStorage.setItem('2d-design-local-recovery-choice-v1', 'enabled');
    sessionStorage.setItem(
      '2d-design-local-recovery-session-v1',
      'damaged-record',
    );
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('2d-design-project-recovery', 1);
      request.onupgradeneeded = () =>
        request.result.createObjectStore('workspaces', { keyPath: 'id' });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('workspaces', 'readwrite');
      tx.objectStore('workspaces').put({
        id: 'damaged-record',
        updatedAt: Date.now(),
        projects: ['invalid'],
        activeIndex: 0,
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await page.reload();
  const warning = page.getByRole('region', {
    name: 'Local recovery needs attention',
  });
  await expect(warning.getByRole('status')).toContainText(
    'could not be opened',
  );
  await warning.getByRole('button', { name: 'Try again' }).click();
  await expect(warning).toHaveCount(0);
  const preserved = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('2d-design-project-recovery');
      request.onsuccess = () => resolve(request.result);
    });
    const value = await new Promise<{ projects: string[] }>((resolve) => {
      const request = db
        .transaction('workspaces')
        .objectStore('workspaces')
        .get('damaged-record');
      request.onsuccess = () => resolve(request.result);
    });
    db.close();
    return value.projects[0];
  });
  expect(preserved).toBe('invalid');
});

test('saves at the selected interval and remembers the preference', async ({
  page,
}) => {
  await page.clock.install();
  await page.goto('/');
  await page.getByRole('button', { name: 'Enable local recovery' }).click();
  await expect(
    page.getByRole('region', { name: 'Keep a local backup?' }),
  ).toHaveCount(0);
  await waitForSaved(page, 0);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  let settings = page.getByRole('dialog', { name: 'Settings' });
  await settings.getByRole('button', { name: 'Recovery', exact: true }).click();
  await settings
    .getByRole('button', { name: 'Save frequency: Immediately' })
    .click();
  await settings.getByRole('option', { name: 'Every 10 seconds' }).click();
  await settings.getByRole('button', { name: 'Close settings' }).click();
  await drawRectangle(page);
  await page.clock.runFor(9000);
  await waitForSaved(page, 0);
  // A second, uncommitted gesture must not enter the scheduled snapshot.
  await page.mouse.move(500, 250);
  await page.mouse.down();
  await page.mouse.move(580, 340);
  await page.clock.runFor(1000);
  await waitForSaved(page, 1);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await page.reload();
  await expect(page.locator('.artwork rect')).toHaveCount(1);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  settings = page.getByRole('dialog', { name: 'Settings' });
  await settings.getByRole('button', { name: 'Recovery', exact: true }).click();
  await expect(
    settings.getByRole('button', { name: 'Save frequency: Every 10 seconds' }),
  ).toBeVisible();
});

test('opens an earlier cached version as a separate project and shows usage', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Enable local recovery' }).click();
  await expect(
    page.getByRole('region', { name: 'Keep a local backup?' }),
  ).toHaveCount(0);
  await waitForSaved(page, 0);
  await drawRectangle(page);
  await waitForSaved(page, 1);
  await waitForVersions(page, 1);
  await drawRectangle(page, 500);
  await waitForSaved(page, 2);
  await waitForVersions(page, 2);
  await page.reload();
  await expect(page.locator('.artwork rect')).toHaveCount(2);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await settings.getByRole('button', { name: 'Recovery', exact: true }).click();
  const section = settings.getByRole('region', { name: 'Version history' });
  await expect(
    section.getByRole('button', { name: /Open Untitled 1/ }),
  ).toHaveCount(3);
  const usage = settings.getByRole('progressbar', {
    name: 'Browser storage used',
  });
  await expect(usage).toBeVisible();
  await expect(usage).toHaveAttribute('aria-valuetext', / of /);
  await section
    .getByRole('button', { name: /Open Untitled 1/ })
    .nth(1)
    .click();
  await expect(page.getByRole('dialog', { name: 'Settings' })).toHaveCount(0);
  await expect(
    page.locator('.document-editor:not([hidden]) .artwork rect'),
  ).toHaveCount(1);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const next = page.getByRole('dialog', { name: 'Settings' });
  await next.getByRole('button', { name: 'Recovery', exact: true }).click();
  await next.getByRole('button', { name: 'Untitled 1', exact: true }).click();
  await expect(
    page.locator('.document-editor:not([hidden]) .artwork rect'),
  ).toHaveCount(2);
});

test('reports when a storage estimate is unavailable without inventing a quota', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.storage, 'estimate', {
      value: async () => {
        throw new Error('unavailable');
      },
    });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Not now' }).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await settings.getByRole('button', { name: 'Recovery', exact: true }).click();
  await expect(settings.getByText('Estimate unavailable')).toBeVisible();
  await expect(
    settings.getByRole('progressbar', { name: 'Browser storage used' }),
  ).toHaveCount(0);
  await expect(settings.getByText('No saved versions yet.')).toBeVisible();
});

test('keeps the latest project when an additional history checkpoint exceeds storage', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Enable local recovery' }).click();
  await expect(
    page.getByRole('region', { name: 'Keep a local backup?' }),
  ).toHaveCount(0);
  await drawRectangle(page);
  await waitForSaved(page, 1);
  await waitForVersions(page, 1);
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (
      value: unknown,
      key?: IDBValidKey,
    ) {
      const item = value as { versions?: unknown[] };
      if (item.versions && item.versions.length > 1)
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      return key === undefined
        ? original.call(this, value)
        : original.call(this, value, key);
    };
  });
  await drawRectangle(page, 500);
  await waitForSaved(page, 2);
  await expect(
    page
      .getByRole('region', { name: 'Local recovery needs attention' })
      .getByRole('status'),
  ).toContainText('latest project was saved');
  await page.reload();
  await expect(page.locator('.artwork rect')).toHaveCount(2);
});

test('reuses a closed workspace on restart without duplicating its recovery history', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Enable local recovery' }).click();
  await drawRectangle(page);
  await waitForSaved(page, 1);
  const key = '2d-design-local-recovery-session-v1';
  const id = await page.evaluate((k) => sessionStorage.getItem(k), key);
  expect(id).toBeTruthy();
  await page.close();
  const restarted = await context.newPage();
  await restarted.goto('/');
  await expect(restarted.locator('.artwork rect')).toHaveCount(1);
  expect(await restarted.evaluate((k) => sessionStorage.getItem(k), key)).toBe(
    id,
  );
});

test('warns on reload only while a project has unprotected edits', async ({
  page,
}) => {
  await installMockFileSystem(page);
  await page.goto('/');
  /** Inspect the warning request without dismissing an actual browser prompt. */
  const warned = () =>
    page.evaluate(
      () =>
        !window.dispatchEvent(new Event('beforeunload', { cancelable: true })),
    );
  await expect(page.getByRole('region', { name: 'Untitled 1' })).toBeVisible();
  expect(await warned()).toBe(false);
  await drawRectangle(page);
  expect(await warned()).toBe(true);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect(await warned()).toBe(false);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await saveAndRead(page);
  expect(await warned()).toBe(false);
  await drawRectangle(page, 500);
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  expect(await warned()).toBe(true);
});

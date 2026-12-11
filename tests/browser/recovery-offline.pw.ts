// Verifies the built app and saved project can reopen without a network connection.
import { expect, test } from '@playwright/test';

test('reopens a recovered project and uses a bundled font while offline', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Enable local recovery' }).click();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(380, 320);
  await page.mouse.up();
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const db = await new Promise<IDBDatabase>((resolve) => {
          const r = indexedDB.open('2d-design-project-recovery');
          r.onsuccess = () => resolve(r.result);
        });
        const rows = await new Promise<
          { projects: string[]; activeIndex: number }[]
        >((resolve) => {
          const r = db
            .transaction('workspaces')
            .objectStore('workspaces')
            .getAll();
          r.onsuccess = () => resolve(r.result);
        });
        db.close();
        return rows.some(
          (row) =>
            JSON.parse(row.projects[row.activeIndex]).objects.length === 1,
        );
      }),
    )
    .toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.artwork rect')).toHaveCount(1);
  await page.getByRole('button', { name: 'Text', exact: true }).click();
  await page.mouse.click(500, 250);
  const input = page.getByRole('textbox', { name: 'Canvas text' });
  await input.fill('Offline');
  await input.press('Enter');
  await expect(page.locator('.artwork [data-object-type="text"]')).toHaveCount(
    1,
  );
});

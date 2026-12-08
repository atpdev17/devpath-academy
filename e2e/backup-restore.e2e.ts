import { expect, Page, test } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import {
  DATABASE_NAME,
  listDatabaseNames,
  readAllTables,
  replaceRows,
  SeedRows,
  TableSnapshot,
  waitForDatabase,
} from './support/indexed-db';

const MIB = 1024 * 1024;

const ORIGINAL: SeedRows = {
  profiles: [
    {
      id: 'primary',
      displayName: 'Ada Original',
      locale: 'ca',
      timeZone: 'Europe/Andorra',
      onboardingCompleted: true,
      createdAt: '2026-01-01T10:00:00.000Z',
      updatedAt: '2026-02-01T10:00:00.000Z',
    },
  ],
  settings: [
    { key: 'theme', value: 'dark', updatedAt: '2026-02-01T10:00:00.000Z' },
    {
      key: 'e2e.marker',
      value: { original: true, items: [1, 2, 3] },
      updatedAt: '2026-02-01T10:00:00.000Z',
    },
  ],
  backupRecords: [
    {
      id: 'seed-export',
      operation: 'export',
      fileName: 'seed.devpath-backup.json',
      size: 123,
      checksumSha256: 'a'.repeat(64),
      schemaVersion: 1,
      createdAt: '2026-02-01T10:00:00.000Z',
    },
  ],
  contentVersions: [
    { id: 'content-1', version: '1.0.0', importedAt: '2026-01-15T10:00:00.000Z' },
    { id: 'content-2', version: '1.1.0', importedAt: '2026-01-20T10:00:00.000Z' },
  ],
};

const MUTATED: SeedRows = {
  profiles: [
    {
      id: 'primary',
      displayName: 'Perfil Mutat',
      locale: 'ca',
      timeZone: 'UTC',
      onboardingCompleted: true,
      createdAt: '2026-03-01T10:00:00.000Z',
      updatedAt: '2026-03-01T10:00:00.000Z',
    },
  ],
  settings: [
    { key: 'theme', value: 'light', updatedAt: '2026-03-01T10:00:00.000Z' },
    {
      key: 'e2e.only-after',
      value: 'no hauria de sobreviure',
      updatedAt: '2026-03-01T10:00:00.000Z',
    },
  ],
  backupRecords: [],
  contentVersions: [{ id: 'content-9', version: '9.0.0', importedAt: '2026-03-01T10:00:00.000Z' }],
};

function byKey(rows: Array<Record<string, unknown>>, key: string): Array<Record<string, unknown>> {
  return [...rows].sort((a, b) => String(a[key]).localeCompare(String(b[key])));
}

async function openDataPage(page: Page): Promise<void> {
  await page.goto('/data');
  await waitForDatabase(page);
}

async function seedAndReload(page: Page, rows: SeedRows): Promise<void> {
  await replaceRows(page, rows);
  await page.reload();
  await waitForDatabase(page);
}

async function exportToFile(page: Page, path: string): Promise<void> {
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar backup' }).click();
  const download = await downloadPromise;
  await download.saveAs(path);
  await expect(page.getByRole('status')).toContainText('Backup generat');
}

async function selectAndInspect(page: Page, path: string): Promise<void> {
  await page.getByLabel('Fitxer de backup JSON').setInputFiles(path);
  await expect(page.getByRole('heading', { name: 'Resum inspeccionat' })).toBeVisible({
    timeout: 30_000,
  });
}

async function confirmRestore(page: Page): Promise<void> {
  await page.getByRole('checkbox', { name: /substituirà totes les dades/ }).check();
  await page.getByRole('button', { name: 'Confirmar i restaurar' }).click();
}

/** Rows the app adds itself when it loads the content packages (`package@version`). */
function isLoadedPackageVersion(row: Record<string, unknown>): boolean {
  return /^[a-z0-9-]+@\d+\.\d+\.\d+$/.test(String(row['version']));
}

function expectTablesMatch(actual: TableSnapshot, expected: SeedRows): void {
  expect(byKey(actual.profiles, 'id')).toEqual(byKey(expected.profiles ?? [], 'id'));
  expect(byKey(actual.settings, 'key')).toEqual(byKey(expected.settings ?? [], 'key'));
  const seededVersions = actual.contentVersions.filter((row) => !isLoadedPackageVersion(row));
  expect(byKey(seededVersions, 'id')).toEqual(byKey(expected.contentVersions ?? [], 'id'));
  // The four shipped packages are recorded exactly once each.
  expect(
    actual.contentVersions
      .filter(isLoadedPackageVersion)
      .map((row) => String(row['version']))
      .sort(),
  ).toEqual(['core@1.0.0', 'cybersecurity@1.0.0', 'resources@1.0.0', 'software-development@1.0.0']);
}

test.describe('Data & Backups: restauració', () => {
  test('restaura les taules, actualitza la UI i elimina la base temporal', async ({
    page,
  }, testInfo) => {
    const file = testInfo.outputPath('roundtrip.devpath-backup.json');
    await openDataPage(page);
    await seedAndReload(page, ORIGINAL);
    await exportToFile(page, file);

    await seedAndReload(page, MUTATED);
    await selectAndInspect(page, file);
    const summary = page.locator('.table-summary');
    await expect(summary.getByText('profiles', { exact: true })).toBeVisible();
    // Schema v2: the 4 original tables plus 9 learning tables.
    await expect(summary.locator('li')).toHaveCount(13);
    await confirmRestore(page);

    await expect(page.getByRole('status')).toContainText('Backup restaurat correctament');
    await expect(page.getByRole('heading', { name: 'Resum inspeccionat' })).toBeHidden();
    await expect(page.getByLabel('Fitxer de backup JSON')).toHaveValue('');

    const tables = await readAllTables(page);
    expectTablesMatch(tables, ORIGINAL);
    const operations = tables.backupRecords.map((record) => record['operation']).sort();
    // The export record is stored after the blob is generated, so it is not part of the backup.
    expect(operations).toEqual(['export', 'restore']);
    expect(tables.backupRecords.map((record) => record['id'])).toContain('seed-export');
    const restoreRecord = tables.backupRecords.find((record) => record['operation'] === 'restore');
    expect(restoreRecord?.['fileName']).toBe('roundtrip.devpath-backup.json');

    expect(await listDatabaseNames(page)).toEqual([DATABASE_NAME]);
  });

  test('fa rollback complet si falla l’alta del registre de restauració', async ({
    page,
  }, testInfo) => {
    const file = testInfo.outputPath('rollback.devpath-backup.json');
    await openDataPage(page);
    await seedAndReload(page, ORIGINAL);
    await exportToFile(page, file);
    await seedAndReload(page, MUTATED);
    await selectAndInspect(page, file);

    await page.evaluate(() => {
      const originalAdd = IDBObjectStore.prototype.add;
      IDBObjectStore.prototype.add = function (value: unknown, key?: IDBValidKey) {
        const candidate = value as { operation?: unknown } | null;
        if (this.name === 'backupRecords' && candidate?.operation === 'restore') {
          throw new DOMException('Fallada forçada per a la prova E2E', 'DataError');
        }
        return originalAdd.call(this, value, key);
      };
    });
    await confirmRestore(page);

    await expect(page.getByRole('alert')).toContainText('La restauració no');
    const tables = await readAllTables(page);
    expectTablesMatch(tables, MUTATED);
    expect(tables.backupRecords).toEqual([]);
    expect(await listDatabaseNames(page)).toEqual([DATABASE_NAME]);
  });
});

test.describe('Data & Backups: backups grans', () => {
  test('rebutja la selecció d’un fitxer de més de 50 MiB', async ({ page }, testInfo) => {
    const file = testInfo.outputPath('massa-gran.devpath-backup.json');
    await writeFile(file, Buffer.alloc(50 * MIB + 1, 0x20));
    await openDataPage(page);
    await page.getByLabel('Fitxer de backup JSON').setInputFiles(file);

    await expect(page.getByRole('alert')).toContainText('50 MiB');
    await expect(page.getByRole('heading', { name: 'Resum inspeccionat' })).toBeHidden();
    expect(await listDatabaseNames(page)).toEqual([DATABASE_NAME]);
  });

  test('restaura un backup gran per sota del límit', async ({ page }, testInfo) => {
    const file = testInfo.outputPath('gran.devpath-backup.json');
    await openDataPage(page);
    await seedAndReload(page, ORIGINAL);
    await page.evaluate(
      async ({ name, rows, bytes }) => {
        const database = await new Promise<IDBDatabase>((resolve, reject) => {
          const request = indexedDB.open(name);
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        await new Promise<void>((resolve, reject) => {
          const transaction = database.transaction('settings', 'readwrite');
          const store = transaction.objectStore('settings');
          for (let index = 0; index < rows; index += 1) {
            store.put({
              key: `e2e.large.${index}`,
              value: String(index).padEnd(bytes, 'x'),
              updatedAt: new Date(),
            });
          }
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
        });
        database.close();
      },
      // Many 1 MiB rows: dexie-export-import cannot parse a single JSON string above ~10 MiB.
      { name: DATABASE_NAME, rows: 20, bytes: MIB },
    );
    await page.reload();
    await exportToFile(page, file);

    await seedAndReload(page, MUTATED);
    await selectAndInspect(page, file);
    await confirmRestore(page);

    await expect(page.getByRole('status')).toContainText('Backup restaurat correctament', {
      timeout: 60_000,
    });
    const tables = await readAllTables(page);
    const large = tables.settings.filter((setting) =>
      String(setting['key']).startsWith('e2e.large.'),
    );
    expect(large).toHaveLength(20);
    expect(large.every((setting) => String(setting['value']).length === MIB)).toBe(true);
    expect(tables.settings.some((setting) => setting['key'] === 'e2e.only-after')).toBe(false);
    expect(tables.profiles[0]?.['displayName']).toBe('Ada Original');
    expect(await listDatabaseNames(page)).toEqual([DATABASE_NAME]);
  });

  test('no exporta ni registra un backup que superaria els 50 MiB', async ({ page }) => {
    await openDataPage(page);
    await seedAndReload(page, { ...ORIGINAL, backupRecords: [] });
    await page.evaluate(
      async ({ name, bytes }) => {
        const database = await new Promise<IDBDatabase>((resolve, reject) => {
          const request = indexedDB.open(name);
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        await new Promise<void>((resolve, reject) => {
          const transaction = database.transaction('settings', 'readwrite');
          const store = transaction.objectStore('settings');
          for (let index = 0; index < 3; index += 1) {
            store.put({
              key: `e2e.huge.${index}`,
              value: 'x'.repeat(bytes),
              updatedAt: new Date(),
            });
          }
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
        });
        database.close();
      },
      { name: DATABASE_NAME, bytes: 18 * MIB },
    );
    await page.reload();

    let downloaded = false;
    page.on('download', () => {
      downloaded = true;
    });
    await page.getByRole('button', { name: 'Exportar backup' }).click();

    await expect(page.getByRole('alert')).toContainText('50 MiB', { timeout: 60_000 });
    expect(downloaded).toBe(false);
    expect((await readAllTables(page)).backupRecords).toEqual([]);
  });
});

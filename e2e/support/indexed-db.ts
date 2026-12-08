import { Page } from '@playwright/test';

export const DATABASE_NAME = 'devpath-academy';
export const TABLE_NAMES = ['profiles', 'settings', 'backupRecords', 'contentVersions'] as const;

export type TableName = (typeof TABLE_NAMES)[number];
export type SeedRows = Partial<Record<TableName, Array<Record<string, unknown>>>>;
export type TableSnapshot = Record<TableName, Array<Record<string, unknown>>>;

/** Waits until the app has created the Dexie database in the browser. */
export async function waitForDatabase(page: Page): Promise<void> {
  await page.waitForFunction(async (name) => {
    const databases = await indexedDB.databases();
    return databases.some((database) => database.name === name);
  }, DATABASE_NAME);
}

export async function listDatabaseNames(page: Page): Promise<string[]> {
  return page.evaluate(async () =>
    (await indexedDB.databases()).map((database) => database.name ?? '').sort(),
  );
}

/** Replaces every row of the given tables. Date fields are passed as ISO strings and revived. */
export async function replaceRows(page: Page, rows: SeedRows): Promise<void> {
  await page.evaluate(
    async ({ name, rows: input }) => {
      const dateFields = new Set(['createdAt', 'updatedAt', 'importedAt']);
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(name);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      try {
        const tableNames = Object.keys(input);
        await new Promise<void>((resolve, reject) => {
          const transaction = database.transaction(tableNames, 'readwrite');
          for (const tableName of tableNames) {
            const store = transaction.objectStore(tableName);
            store.clear();
            for (const row of input[tableName as keyof typeof input] ?? []) {
              const revived = Object.fromEntries(
                Object.entries(row).map(([key, value]) => [
                  key,
                  dateFields.has(key) && typeof value === 'string' ? new Date(value) : value,
                ]),
              );
              store.put(revived);
            }
          }
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
          transaction.onabort = () => reject(transaction.error);
        });
      } finally {
        database.close();
      }
    },
    { name: DATABASE_NAME, rows },
  );
}

/** Reads the four tables, converting dates to ISO strings so they can be compared. */
export async function readAllTables(page: Page): Promise<TableSnapshot> {
  return page.evaluate(
    async ({ name, tableNames }) => {
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(name);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      try {
        const transaction = database.transaction(tableNames, 'readonly');
        const entries = await Promise.all(
          tableNames.map(
            (tableName) =>
              new Promise<[string, Array<Record<string, unknown>>]>((resolve, reject) => {
                const request = transaction.objectStore(tableName).getAll();
                request.onsuccess = () =>
                  resolve([
                    tableName,
                    (request.result as Array<Record<string, unknown>>).map((row) =>
                      Object.fromEntries(
                        Object.entries(row).map(([key, value]) => [
                          key,
                          value instanceof Date ? value.toISOString() : value,
                        ]),
                      ),
                    ),
                  ]);
                request.onerror = () => reject(request.error);
              }),
          ),
        );
        return Object.fromEntries(entries) as Record<string, Array<Record<string, unknown>>>;
      } finally {
        database.close();
      }
    },
    { name: DATABASE_NAME, tableNames: [...TABLE_NAMES] },
  ) as Promise<TableSnapshot>;
}

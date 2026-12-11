import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { DB_SCHEMA_VERSION, DevPathDatabase, declareSchemas } from './dev-path-database';

describe('DevPathDatabase connection issues', () => {
  let name: string;

  beforeEach(() => {
    name = `connection-${crypto.randomUUID()}`;
  });

  afterEach(async () => {
    await Dexie.delete(name);
  });

  it('marks the tab as outdated when another connection upgrades the schema', async () => {
    const database = new DevPathDatabase(name);
    await database.open();
    expect(database.connectionIssue()).toBeNull();

    const newerTab = new Dexie(name);
    declareSchemas(newerTab);
    newerTab.version(DB_SCHEMA_VERSION + 1).stores({ extra: '&id' });
    await newerTab.open();

    expect(database.connectionIssue()).toBe('outdated');
    expect(database.isOpen()).toBe(false);
    newerTab.close();
  });

  it('reports a blocked upgrade while an older tab keeps the database open', async () => {
    // A raw connection with no versionchange handler, like a tab that ignores upgrade requests.
    const olderTab = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

    const database = new DevPathDatabase(name);
    const opening = database.open();
    await vi.waitFor(() => expect(database.connectionIssue()).toBe('blocked'));

    olderTab.close();
    await opening;
    await vi.waitFor(() => expect(database.connectionIssue()).toBeNull());
    database.close();
  });
});

import 'fake-indexeddb/auto';
import { DevPathDatabase } from './dev-path-database';
import { ProfileRepository } from './profile.repository';

function databaseName(): string {
  return `devpath-profile-test-${crypto.randomUUID()}`;
}

describe('ProfileRepository', () => {
  const databases: DevPathDatabase[] = [];

  afterEach(async () => {
    await Promise.all(
      databases.splice(0).map(async (database) => {
        database.close();
        await database.delete();
      }),
    );
  });

  it('persisteix un perfil després de tancar i reobrir la mateixa base', async () => {
    const name = databaseName();
    const firstDatabase = new DevPathDatabase(name);
    databases.push(firstDatabase);
    await new ProfileRepository(firstDatabase).savePrimary({
      displayName: 'Ada Lovelace',
      timeZone: 'Europe/Andorra',
    });
    firstDatabase.close();

    const reopenedDatabase = new DevPathDatabase(name);
    databases.push(reopenedDatabase);
    const profile = await new ProfileRepository(reopenedDatabase).getPrimary();

    expect(profile?.displayName).toBe('Ada Lovelace');
    expect(profile?.timeZone).toBe('Europe/Andorra');
    expect(profile?.locale).toBe('ca');
    expect(profile?.onboardingCompleted).toBe(true);
  });

  it('valida el nom visible i la zona horària abans d’escriure', async () => {
    const database = new DevPathDatabase(databaseName());
    databases.push(database);
    const repository = new ProfileRepository(database);

    await expect(
      repository.savePrimary({ displayName: ' ', timeZone: 'Europe/Andorra' }),
    ).rejects.toThrow('entre 2 i 80');
    await expect(
      repository.savePrimary({ displayName: 'Ada', timeZone: 'Mars/Olympus' }),
    ).rejects.toThrow('IANA');
    await expect(repository.getPrimary()).resolves.toBeUndefined();
  });
});

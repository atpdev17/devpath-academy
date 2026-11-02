import { TestBed } from '@angular/core/testing';
import 'fake-indexeddb/auto';
import { BackupError, BackupService } from './backup.service';
import { DEV_PATH_DATABASE_NAME, DevPathDatabase } from '../storage/dev-path-database';
import { ProfileRepository } from '../storage/profile.repository';
import { SettingsRepository } from '../storage/settings.repository';

function databaseName(prefix = 'devpath-backup-test'): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

async function changeTableSchema(blob: Blob, tableName: string): Promise<Blob> {
  const document = JSON.parse(await blob.text()) as {
    data: { tables: Array<{ name: string; schema: string }> };
  };
  const table = document.data.tables.find(({ name }) => name === tableName);
  if (!table) {
    throw new Error(`No s’ha trobat la taula ${tableName}.`);
  }
  table.schema = `${table.schema},unexpectedIndex`;
  return new Blob([JSON.stringify(document)], { type: 'application/json' });
}

describe('BackupService', () => {
  const databases: DevPathDatabase[] = [];

  afterEach(async () => {
    TestBed.resetTestingModule();
    await Promise.all(
      databases.splice(0).map(async (database) => {
        database.close();
        await database.delete();
      }),
    );
  });

  it('exporta i restaura un round-trip complet, i registra la restauració', async () => {
    const database = new DevPathDatabase(databaseName());
    databases.push(database);
    const profiles = new ProfileRepository(database);
    const settings = new SettingsRepository(database);
    const backups = new BackupService(database);

    await profiles.savePrimary({ displayName: 'Ada Original', timeZone: 'Europe/Andorra' });
    await settings.set('theme', 'dark');
    const exported = await backups.exportBackup();
    const inspection = await backups.inspectBackup(exported.blob, exported.fileName);

    expect(inspection.checksumSha256).toBe(exported.checksumSha256);
    await profiles.savePrimary({ displayName: 'Perfil Mutat', timeZone: 'UTC' });
    await settings.set('theme', 'light');
    await backups.restoreBackup(exported.blob, exported.fileName);

    expect((await profiles.getPrimary())?.displayName).toBe('Ada Original');
    expect(await settings.get('theme')).toBe('dark');
    const records = await database.backupRecords.toArray();
    expect(records).toHaveLength(1);
    expect(records[0]?.operation).toBe('restore');
    expect(records[0]?.checksumSha256).toBe(exported.checksumSha256);
  });

  it('rebutja un fitxer invàlid sense canviar les dades existents', async () => {
    const database = new DevPathDatabase(databaseName());
    databases.push(database);
    const profiles = new ProfileRepository(database);
    const backups = new BackupService(database);
    await profiles.savePrimary({ displayName: 'Perfil Segur', timeZone: 'UTC' });

    await expect(backups.restoreBackup(new Blob(['no és JSON']))).rejects.toBeInstanceOf(
      BackupError,
    );
    expect((await profiles.getPrimary())?.displayName).toBe('Perfil Segur');
  });

  it('rebutja un backup d’una altra base sense canviar les dades existents', async () => {
    const target = new DevPathDatabase(databaseName('target'));
    const foreign = new DevPathDatabase(databaseName('foreign'));
    databases.push(target, foreign);
    const targetProfiles = new ProfileRepository(target);
    await targetProfiles.savePrimary({ displayName: 'Perfil Destí', timeZone: 'UTC' });
    await new ProfileRepository(foreign).savePrimary({
      displayName: 'Perfil Extern',
      timeZone: 'Europe/Andorra',
    });
    const foreignExport = await new BackupService(foreign).exportBackup();

    await expect(new BackupService(target).restoreBackup(foreignExport.blob)).rejects.toMatchObject(
      {
        code: 'database-name-mismatch',
      },
    );
    expect((await targetProfiles.getPrimary())?.displayName).toBe('Perfil Destí');
  });

  it('rebutja un esquema de taula manipulat sense canviar les dades existents', async () => {
    const database = new DevPathDatabase(databaseName());
    databases.push(database);
    const profiles = new ProfileRepository(database);
    const backups = new BackupService(database);
    await profiles.savePrimary({ displayName: 'Perfil A', timeZone: 'UTC' });
    const exported = await backups.exportBackup();
    const altered = await changeTableSchema(exported.blob, 'profiles');
    await profiles.savePrimary({ displayName: 'Perfil B', timeZone: 'Europe/Andorra' });

    await expect(backups.restoreBackup(altered, exported.fileName)).rejects.toMatchObject({
      code: 'table-schema-mismatch',
    });
    expect(await profiles.getPrimary()).toMatchObject({
      displayName: 'Perfil B',
      timeZone: 'Europe/Andorra',
    });
  });

  it('reverteix tota la restauració si falla l’alta del registre restore', async () => {
    const database = new DevPathDatabase(databaseName());
    databases.push(database);
    const profiles = new ProfileRepository(database);
    const settings = new SettingsRepository(database);
    const backups = new BackupService(database);
    await profiles.savePrimary({ displayName: 'Perfil A', timeZone: 'UTC' });
    await settings.set('theme', 'dark');
    const exported = await backups.exportBackup();

    await profiles.savePrimary({ displayName: 'Perfil B', timeZone: 'Europe/Andorra' });
    await settings.set('theme', 'light');
    const addSpy = vi
      .spyOn(database.backupRecords, 'add')
      .mockRejectedValueOnce(new Error('fallada de registre forçada'));

    await expect(backups.restoreBackup(exported.blob, exported.fileName)).rejects.toMatchObject({
      code: 'restore-failed',
    });
    expect(addSpy).toHaveBeenCalledOnce();
    expect(await profiles.getPrimary()).toMatchObject({
      displayName: 'Perfil B',
      timeZone: 'Europe/Andorra',
    });
    expect(await settings.get('theme')).toBe('light');
    expect(await database.backupRecords.count()).toBe(1);
  });

  it('resol DevPathDatabase i BackupService amb el contenidor Angular', () => {
    const name = databaseName('testbed');
    TestBed.configureTestingModule({
      providers: [{ provide: DEV_PATH_DATABASE_NAME, useValue: name }],
    });

    const database = TestBed.inject(DevPathDatabase);
    databases.push(database);
    expect(database.name).toBe(name);
    expect(TestBed.inject(BackupService)).toBeInstanceOf(BackupService);
  });
});

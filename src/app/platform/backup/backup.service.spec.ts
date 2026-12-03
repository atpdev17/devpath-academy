import { TestBed } from '@angular/core/testing';
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { BackupError, BackupService, MAX_BACKUP_BYTES } from './backup.service';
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

  it('restaura les quatre taules des de la base temporal i l’elimina', async () => {
    const name = databaseName();
    const database = new DevPathDatabase(name);
    databases.push(database);
    const profiles = new ProfileRepository(database);
    const settings = new SettingsRepository(database);
    const backups = new BackupService(database);
    await profiles.savePrimary({ displayName: 'Ada Original', timeZone: 'Europe/Andorra' });
    await settings.set('theme', 'dark');
    await database.contentVersions.bulkAdd([
      { id: 'content-1', version: '1.0.0', importedAt: new Date('2026-01-01T00:00:00Z') },
      { id: 'content-2', version: '1.1.0', importedAt: new Date('2026-01-02T00:00:00Z') },
    ]);
    const exported = await backups.exportBackup();

    await profiles.savePrimary({ displayName: 'Perfil Mutat', timeZone: 'UTC' });
    await settings.set('theme', 'light');
    await settings.set('nomes-despres', true);
    await database.contentVersions.clear();
    await database.contentVersions.add({
      id: 'content-9',
      version: '9.0.0',
      importedAt: new Date(),
    });
    await database.backupRecords.clear();

    await backups.restoreBackup(exported.blob, exported.fileName);

    expect((await profiles.getPrimary())?.displayName).toBe('Ada Original');
    expect((await database.settings.toArray()).map(({ key, value }) => [key, value])).toEqual([
      ['theme', 'dark'],
    ]);
    expect((await database.contentVersions.orderBy('id').primaryKeys()).sort()).toEqual([
      'content-1',
      'content-2',
    ]);
    const operations = (await database.backupRecords.toArray()).map(({ operation }) => operation);
    expect(operations).toEqual(['restore']);
    expect(
      (await Dexie.getDatabaseNames()).filter((n) => n.startsWith(`${name}-inspect-`)),
    ).toEqual([]);
  });

  it('reverteix totes les taules si falla l’escriptura d’una taula intermèdia', async () => {
    const name = databaseName();
    const database = new DevPathDatabase(name);
    databases.push(database);
    const profiles = new ProfileRepository(database);
    const settings = new SettingsRepository(database);
    const backups = new BackupService(database);
    await profiles.savePrimary({ displayName: 'Perfil A', timeZone: 'UTC' });
    await settings.set('theme', 'dark');
    const exported = await backups.exportBackup();
    await profiles.savePrimary({ displayName: 'Perfil B', timeZone: 'Europe/Andorra' });
    await settings.set('theme', 'light');
    const bulkAddSpy = vi
      .spyOn(database.table('settings'), 'bulkAdd')
      .mockRejectedValueOnce(new Error('fallada forçada'));

    await expect(backups.restoreBackup(exported.blob, exported.fileName)).rejects.toMatchObject({
      code: 'restore-failed',
    });
    expect(bulkAddSpy).toHaveBeenCalledOnce();
    expect((await profiles.getPrimary())?.displayName).toBe('Perfil B');
    expect(await settings.get('theme')).toBe('light');
    expect((await database.backupRecords.toArray()).map(({ operation }) => operation)).toEqual([
      'export',
    ]);
    expect(
      (await Dexie.getDatabaseNames()).filter((n) => n.startsWith(`${name}-inspect-`)),
    ).toEqual([]);
  });

  it('elimina la base temporal quan la validació falla', async () => {
    const name = databaseName();
    const database = new DevPathDatabase(name);
    databases.push(database);
    const backups = new BackupService(database);
    await new ProfileRepository(database).savePrimary({ displayName: 'Perfil', timeZone: 'UTC' });
    const exported = await backups.exportBackup();
    const document = JSON.parse(await exported.blob.text()) as {
      data: { data: Array<{ tableName: string; rows: Array<Record<string, unknown>> }> };
    };
    const profileRows = document.data.data.find(({ tableName }) => tableName === 'profiles');
    if (!profileRows?.rows[0]) {
      throw new Error('El backup no conté el perfil esperat.');
    }
    profileRows.rows[0]['locale'] = 'en';
    const tampered = new Blob([JSON.stringify(document)], { type: 'application/json' });

    await expect(backups.inspectBackup(tampered)).rejects.toMatchObject({ code: 'invalid-data' });
    expect(
      (await Dexie.getDatabaseNames()).filter((n) => n.startsWith(`${name}-inspect-`)),
    ).toEqual([]);
  });

  it('no exporta ni registra un backup que supera el límit de mida', async () => {
    const database = new DevPathDatabase(databaseName());
    databases.push(database);
    const backups = new BackupService(database);
    await database.settings.bulkAdd(
      [0, 1, 2].map((index) => ({
        key: `gran-${index}`,
        value: 'x'.repeat(18 * 1024 * 1024),
        updatedAt: new Date(),
      })),
    );

    await expect(backups.exportBackup()).rejects.toMatchObject({ code: 'file-too-large' });
    expect(MAX_BACKUP_BYTES).toBe(50 * 1024 * 1024);
    expect(await database.backupRecords.count()).toBe(0);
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

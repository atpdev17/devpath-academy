import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { exportDB } from 'dexie-export-import';
import { BackupService } from '../backup/backup.service';
import {
  DB_SCHEMA_VERSION,
  DB_TABLE_NAMES,
  declareSchemas,
  DevPathDatabase,
  SCHEMA_V1,
} from './dev-path-database';

const V1_PROFILE = {
  id: 'primary',
  displayName: 'Ada v1',
  locale: 'ca',
  timeZone: 'Europe/Andorra',
  onboardingCompleted: true,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-02T00:00:00Z'),
};

const V1_RECORD = {
  id: 'record-v1',
  operation: 'export',
  fileName: 'old.devpath-backup.json',
  size: 10,
  checksumSha256: 'b'.repeat(64),
  schemaVersion: 1,
  createdAt: new Date('2026-01-03T00:00:00Z'),
};

async function createV1Database(name: string): Promise<void> {
  const legacy = new Dexie(name);
  declareSchemas(legacy, 1);
  await legacy.open();
  await legacy.table('profiles').put(V1_PROFILE);
  await legacy.table('settings').put({ key: 'theme', value: 'light', updatedAt: new Date() });
  await legacy.table('backupRecords').put(V1_RECORD);
  await legacy.table('contentVersions').put({ id: 'c1', version: '0.1.0', importedAt: new Date() });
  legacy.close();
}

describe('esquema v2 i migracions', () => {
  const names: string[] = [];

  afterEach(async () => {
    await Promise.all(names.splice(0).map((name) => Dexie.delete(name)));
  });

  it('migra una base v1 a v2 sense perdre dades i afegeix les taules noves buides', async () => {
    const name = `migration-${crypto.randomUUID()}`;
    names.push(name);
    await createV1Database(name);

    const database = new DevPathDatabase(name);
    await database.open();
    expect(database.verno).toBe(DB_SCHEMA_VERSION);
    expect(database.tables.map((table) => table.name).sort()).toEqual([...DB_TABLE_NAMES].sort());
    expect(await database.profiles.get('primary')).toEqual(V1_PROFILE);
    expect(await database.settings.get('theme')).toMatchObject({ value: 'light' });
    expect(await database.backupRecords.get('record-v1')).toEqual(V1_RECORD);
    expect(await database.contentVersions.count()).toBe(1);
    for (const table of ['learnerProfiles', 'evidence', 'projects', 'studySessions'] as const) {
      expect(await database[table].count()).toBe(0);
    }
    database.close();
  });

  it('restaura un backup v1 en una base v2 i buida les dades d’aprenentatge', async () => {
    const name = `backup-v1-${crypto.randomUUID()}`;
    names.push(name);
    await createV1Database(name);
    const legacy = new Dexie(name);
    declareSchemas(legacy, 1);
    await legacy.open();
    const v1Backup = await exportDB(legacy);
    legacy.close();

    const database = new DevPathDatabase(name);
    await database.open();
    await database.profiles.update('primary', { displayName: 'Ada v2' });
    await database.evidence.add({
      id: 'ev-1',
      competencyId: 'dev.html',
      kind: 'exercise',
      level: 2,
      sourceType: 'manual',
      sourceId: null,
      note: '',
      link: null,
      createdAt: new Date(),
      supersedesId: null,
      withdrawn: false,
    });

    const backups = new BackupService(database);
    const inspection = await backups.restoreBackup(v1Backup, 'old.devpath-backup.json');

    expect(inspection.schemaVersion).toBe(1);
    expect(inspection.tables.map((table) => table.name).sort()).toEqual(
      Object.keys(SCHEMA_V1).sort(),
    );
    expect((await database.profiles.get('primary'))?.displayName).toBe('Ada v1');
    expect(await database.evidence.count()).toBe(0);
    const records = await database.backupRecords.toArray();
    expect(records.map((record) => record.schemaVersion).sort()).toEqual([1, 2]);
    expect(
      (await Dexie.getDatabaseNames()).filter((candidate) => candidate.startsWith(`${name}-`)),
    ).toEqual([]);
    database.close();
  });

  it('fa un round-trip v2 complet incloent-hi les taules d’aprenentatge', async () => {
    const name = `backup-v2-${crypto.randomUUID()}`;
    names.push(name);
    const database = new DevPathDatabase(name);
    const backups = new BackupService(database);
    const now = new Date('2026-12-08T10:00:00Z');
    await database.learnerProfiles.put({
      id: 'primary',
      goals: ['Ser desenvolupadora full-stack'],
      careerGoal: 'Full-stack',
      specialtyIds: ['software-development'],
      availability: { hoursPerWeek: 6, preferredSessionMinutes: 45 },
      activePathEnrollmentId: 'enr-1',
      diagnosticCompletedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    await database.pathEnrollments.put({
      id: 'enr-1',
      pathId: 'path.web-foundations',
      name: 'Fonaments web',
      goal: 'Web',
      customTargets: [],
      status: 'active',
      startedAt: now,
      updatedAt: now,
      completedAt: null,
    });
    await database.projects.put({
      id: 'p-1',
      activityId: null,
      title: 'Portafolis',
      description: '',
      status: 'in-progress',
      technologies: ['Angular'],
      competencyIds: ['dev.angular'],
      repositoryUrl: 'https://github.com/example/portfolio',
      resultUrl: null,
      reflection: '',
      startedAt: now,
      updatedAt: now,
      completedAt: null,
    });
    const exported = await backups.exportBackup();
    await database.projects.clear();
    await database.learnerProfiles.clear();

    await backups.restoreBackup(exported.blob, exported.fileName);

    expect((await database.projects.get('p-1'))?.repositoryUrl).toBe(
      'https://github.com/example/portfolio',
    );
    expect((await database.learnerProfiles.get('primary'))?.availability.hoursPerWeek).toBe(6);
    expect(await database.pathEnrollments.count()).toBe(1);
    database.close();
  });

  it('rebutja un backup v2 amb dades d’aprenentatge invàlides', async () => {
    const name = `backup-invalid-${crypto.randomUUID()}`;
    names.push(name);
    const database = new DevPathDatabase(name);
    const backups = new BackupService(database);
    await database.projects.put({
      id: 'p-1',
      activityId: null,
      title: 'Projecte',
      description: '',
      status: 'completed',
      technologies: [],
      competencyIds: [],
      repositoryUrl: 'javascript:alert(1)',
      resultUrl: null,
      reflection: '',
      startedAt: new Date(),
      updatedAt: new Date(),
      completedAt: new Date(),
    });
    const exported = await backups.exportBackup();

    await expect(backups.inspectBackup(exported.blob)).rejects.toMatchObject({
      code: 'invalid-data',
    });
    database.close();
  });
});

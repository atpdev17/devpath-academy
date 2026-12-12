import { Injectable } from '@angular/core';
import Dexie from 'dexie';
import { exportDB, importDB, peakImportFile } from 'dexie-export-import';
import { BackupRecord } from '../../core/models';
import {
  assertAppSetting,
  assertBackupRecord,
  assertContentVersion,
  assertDeveloperProfile,
  ValidationError,
} from '../../core/validation';
import {
  assertActivityAttempt,
  assertCompetencyClaim,
  assertCustomResource,
  assertEvidence,
  assertLearnerProfile,
  assertPathEnrollment,
  assertPortfolioProject,
  assertResourceProgress,
  assertStudySession,
  LearnerDataError,
} from '../../domain/learner-validation';
import {
  DB_SCHEMA_VERSION,
  DB_TABLE_NAMES,
  declareSchemas,
  DevPathDatabase,
  SCHEMAS_BY_VERSION,
} from '../storage/dev-path-database';

export const MAX_BACKUP_BYTES = 50 * 1024 * 1024;

export type BackupErrorCode =
  | 'file-too-large'
  | 'invalid-format'
  | 'database-name-mismatch'
  | 'schema-version-mismatch'
  | 'table-set-mismatch'
  | 'table-schema-mismatch'
  | 'invalid-data'
  | 'storage-unavailable'
  | 'crypto-unavailable'
  | 'restore-failed';

export class BackupError extends Error {
  constructor(
    readonly code: BackupErrorCode,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'BackupError';
  }
}

export interface BackupTableSummary {
  name: string;
  rowCount: number;
}

export interface BackupInspection {
  fileName: string;
  size: number;
  checksumSha256: string;
  databaseName: string;
  schemaVersion: number;
  tables: BackupTableSummary[];
}

type ValidatedRows = Map<string, unknown[]>;

interface ValidatedBackup {
  inspection: BackupInspection;
  rowsByTable: ValidatedRows;
}

export interface BackupExport {
  blob: Blob;
  fileName: string;
  size: number;
  checksumSha256: string;
}

@Injectable({ providedIn: 'root' })
export class BackupService {
  constructor(private readonly database: DevPathDatabase) {}

  /** The export record is intentionally stored after generating the blob, so it is not in that blob. */
  async exportBackup(): Promise<BackupExport> {
    const generated = await exportDB(this.database, { prettyJson: true });
    const blob = new Blob([generated], { type: 'application/json' });
    if (blob.size > MAX_BACKUP_BYTES) {
      throw new BackupError(
        'file-too-large',
        'El backup generat supera el límit de 50 MiB i no es podria restaurar. No s’ha exportat.',
      );
    }
    const fileName = `${this.database.name}-${this.fileTimestamp()}.devpath-backup.json`;
    const checksumSha256 = await this.checksum(blob);
    await this.recordOperation('export', fileName, blob.size, checksumSha256);
    return { blob, fileName, size: blob.size, checksumSha256 };
  }

  /**
   * Imports the backup into an isolated temporary database, validates it and passes the
   * validated rows to `use`. The temporary database is always closed and deleted afterwards.
   */
  private async withValidatedBackup<T>(
    blob: Blob,
    suppliedFileName: string | undefined,
    use: (validated: ValidatedBackup) => Promise<T>,
  ): Promise<T> {
    const fileName = suppliedFileName ?? this.blobFileName(blob) ?? 'backup.devpath-backup.json';
    if (blob.size > MAX_BACKUP_BYTES) {
      throw new BackupError('file-too-large', 'El backup supera el límit de 50 MiB.');
    }

    let meta: Awaited<ReturnType<typeof peakImportFile>>;
    try {
      meta = await peakImportFile(blob);
    } catch (cause) {
      if (this.isStorageUnavailable(cause)) {
        throw this.storageUnavailableError(cause);
      }
      throw new BackupError('invalid-format', 'El fitxer no té un format de backup Dexie vàlid.', {
        cause,
      });
    }

    if (meta.formatName !== 'dexie' || meta.formatVersion !== 1) {
      throw new BackupError(
        'invalid-format',
        'El format del fitxer no és un export Dexie compatible.',
      );
    }
    if (meta.data.databaseName !== this.database.name) {
      throw new BackupError(
        'database-name-mismatch',
        `El backup pertany a “${meta.data.databaseName}”, no a “${this.database.name}”.`,
      );
    }
    const backupVersion = meta.data.databaseVersion;
    if (
      !Number.isInteger(backupVersion) ||
      backupVersion < 1 ||
      backupVersion > DB_SCHEMA_VERSION ||
      !SCHEMAS_BY_VERSION[backupVersion]
    ) {
      throw new BackupError(
        'schema-version-mismatch',
        `La versió d’esquema ${backupVersion} no és compatible: s’accepten de la 1 a la ${DB_SCHEMA_VERSION}.`,
      );
    }
    this.assertExactTables(
      meta.data.tables.map((table) => table.name),
      backupVersion,
    );
    this.assertExactTableSchemas(meta.data.tables, backupVersion);

    const temporaryName = `${this.database.name}-inspect-${this.randomId()}`;
    let temporaryDatabase: Dexie | undefined;
    try {
      let rowsByTable: ValidatedRows;
      try {
        temporaryDatabase = await importDB(blob, { name: temporaryName });
        rowsByTable = await this.validateImportedDatabase(
          temporaryDatabase,
          meta.data.tables,
          backupVersion,
        );
      } catch (cause) {
        if (cause instanceof BackupError) {
          throw cause;
        }
        if (this.isStorageUnavailable(cause)) {
          throw this.storageUnavailableError(cause);
        }
        const message =
          cause instanceof ValidationError || cause instanceof LearnerDataError
            ? cause.message
            : 'No s’han pogut validar les dades del backup.';
        throw new BackupError('invalid-data', message, { cause });
      }

      const inspection: BackupInspection = {
        fileName,
        size: blob.size,
        checksumSha256: await this.checksum(blob),
        databaseName: meta.data.databaseName,
        schemaVersion: meta.data.databaseVersion,
        tables: meta.data.tables.map(({ name, rowCount }) => ({ name, rowCount })),
      };
      return await use({ inspection, rowsByTable });
    } finally {
      temporaryDatabase?.close();
      await Dexie.delete(temporaryName).catch(() => undefined);
    }
  }

  async inspectBackup(blob: Blob, suppliedFileName?: string): Promise<BackupInspection> {
    return this.withValidatedBackup(blob, suppliedFileName, async ({ inspection }) => inspection);
  }

  /**
   * Replaces the active data with the rows read from the validated temporary database.
   * Clearing and writing every table and adding the restore record happen in a single
   * transaction, so any failure rolls back to the previous data. Backups from an older
   * schema leave the tables added later empty, which is the state they describe.
   */
  async restoreBackup(blob: Blob, suppliedFileName?: string): Promise<BackupInspection> {
    return this.withValidatedBackup(blob, suppliedFileName, async ({ inspection, rowsByTable }) => {
      const record = this.createOperationRecord(
        'restore',
        inspection.fileName,
        inspection.size,
        inspection.checksumSha256,
      );

      try {
        await this.database.transaction('rw', this.database.tables, async () => {
          for (const tableName of DB_TABLE_NAMES) {
            const table = this.database.table(tableName);
            await table.clear();
            const rows = rowsByTable.get(tableName) ?? [];
            if (rows.length > 0) {
              await table.bulkAdd(rows);
            }
          }
          await this.database.backupRecords.add(record);
        });
        return inspection;
      } catch (cause) {
        throw new BackupError('restore-failed', 'La restauració no s’ha pogut completar.', {
          cause,
        });
      }
    });
  }

  private assertExactTables(actualNames: string[], version: number): void {
    const expected = Object.keys(SCHEMAS_BY_VERSION[version] ?? {}).sort();
    const actual = [...actualNames].sort();
    if (
      expected.length !== actual.length ||
      expected.some((name, index) => name !== actual[index])
    ) {
      throw new BackupError(
        'table-set-mismatch',
        'El backup no conté exactament les taules requerides per aquesta versió.',
      );
    }
  }

  private assertExactTableSchemas(
    tables: Array<{ name: string; schema: string }>,
    version: number,
  ): void {
    // An unopened probe declares the historical schemas without touching any real database.
    const probe = new Dexie(`${this.database.name}-schema-probe`);
    declareSchemas(probe, version);
    for (const table of tables) {
      const schema = probe.table(table.name).schema;
      const expected = [schema.primKey.src, ...schema.indexes.map((index) => index.src)].join(',');
      if (this.normalizeSchema(table.schema) !== this.normalizeSchema(expected)) {
        throw new BackupError(
          'table-schema-mismatch',
          `L’esquema de la taula “${table.name}” no coincideix amb l’esquema requerit.`,
        );
      }
    }
  }

  private normalizeSchema(schema: string): string {
    return schema.replace(/\s+/g, '');
  }

  private async validateImportedDatabase(
    database: Dexie,
    summaries: Array<{ name: string; rowCount: number }>,
    version: number,
  ): Promise<ValidatedRows> {
    const rowsByTable: ValidatedRows = new Map();
    for (const tableName of Object.keys(SCHEMAS_BY_VERSION[version] ?? {})) {
      const rows = (await database.table(tableName).toArray()) as unknown[];
      rowsByTable.set(tableName, rows);
      const declaredCount = summaries.find((table) => table.name === tableName)?.rowCount;
      if (declaredCount !== rows.length) {
        throw new BackupError(
          'invalid-data',
          `El recompte de registres de “${tableName}” no coincideix.`,
        );
      }
    }

    const profiles = rowsByTable.get('profiles') ?? [];
    if (profiles.length > 1) {
      throw new BackupError('invalid-data', 'El backup conté més d’un perfil principal.');
    }
    profiles.forEach(assertDeveloperProfile);
    (rowsByTable.get('settings') ?? []).forEach(assertAppSetting);
    (rowsByTable.get('backupRecords') ?? []).forEach(assertBackupRecord);
    (rowsByTable.get('contentVersions') ?? []).forEach(assertContentVersion);

    const learnerProfiles = rowsByTable.get('learnerProfiles') ?? [];
    if (learnerProfiles.length > 1) {
      throw new BackupError('invalid-data', 'El backup conté més d’un perfil d’aprenentatge.');
    }
    learnerProfiles.forEach(assertLearnerProfile);
    (rowsByTable.get('competencyClaims') ?? []).forEach(assertCompetencyClaim);
    (rowsByTable.get('evidence') ?? []).forEach(assertEvidence);
    (rowsByTable.get('resourceProgress') ?? []).forEach(assertResourceProgress);
    (rowsByTable.get('customResources') ?? []).forEach(assertCustomResource);
    (rowsByTable.get('pathEnrollments') ?? []).forEach(assertPathEnrollment);
    (rowsByTable.get('activityAttempts') ?? []).forEach(assertActivityAttempt);
    (rowsByTable.get('projects') ?? []).forEach(assertPortfolioProject);
    (rowsByTable.get('studySessions') ?? []).forEach(assertStudySession);
    return rowsByTable;
  }

  private async recordOperation(
    operation: BackupRecord['operation'],
    fileName: string,
    size: number,
    checksumSha256: string,
  ): Promise<void> {
    const record = this.createOperationRecord(operation, fileName, size, checksumSha256);
    await this.database.transaction('rw', this.database.backupRecords, () =>
      this.database.backupRecords.add(record),
    );
  }

  private createOperationRecord(
    operation: BackupRecord['operation'],
    fileName: string,
    size: number,
    checksumSha256: string,
  ): BackupRecord {
    return {
      id: this.randomId(),
      operation,
      fileName,
      size,
      checksumSha256,
      schemaVersion: DB_SCHEMA_VERSION,
      createdAt: new Date(),
    };
  }

  private async checksum(blob: Blob): Promise<string> {
    if (!globalThis.crypto?.subtle) {
      throw new BackupError(
        'crypto-unavailable',
        'Aquest navegador no permet calcular l’empremta SHA-256 del backup.',
      );
    }
    const digest = await globalThis.crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
    return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  }

  private isStorageUnavailable(error: unknown): boolean {
    return (
      error instanceof Error && (error.name === 'QuotaExceededError' || error.name === 'AbortError')
    );
  }

  private storageUnavailableError(cause: unknown): BackupError {
    return new BackupError(
      'storage-unavailable',
      'No hi ha emmagatzematge temporal disponible per inspeccionar el backup.',
      { cause },
    );
  }

  private blobFileName(blob: Blob): string | undefined {
    const candidate = blob as Blob & { name?: unknown };
    return typeof candidate.name === 'string' ? candidate.name : undefined;
  }

  private fileTimestamp(): string {
    return new Date().toISOString().replace(/[:.]/g, '-');
  }

  private randomId(): string {
    return (
      globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`
    );
  }
}

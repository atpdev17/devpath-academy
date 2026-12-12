import { Inject, Injectable, InjectionToken, signal } from '@angular/core';
import Dexie, { Table } from 'dexie';
import {
  APP_DATA_SCHEMA_VERSION,
  AppSetting,
  BackupRecord,
  ContentVersion,
  DeveloperProfile,
} from '../../core/models';
import {
  ActivityAttempt,
  CompetencyClaim,
  CustomResource,
  Evidence,
  LearnerProfile,
  PathEnrollment,
  PortfolioProject,
  ResourceProgress,
  StudySession,
} from '../../domain/learner-model';

export const DB_NAME = 'devpath-academy';
export const DB_SCHEMA_VERSION = APP_DATA_SCHEMA_VERSION;
export const DEV_PATH_DATABASE_NAME = new InjectionToken<string>('DEV_PATH_DATABASE_NAME', {
  providedIn: 'root',
  factory: () => DB_NAME,
});

/** v1: initial local-first foundation. Never change a published schema: add a version. */
export const SCHEMA_V1 = {
  profiles: '&id, updatedAt, onboardingCompleted',
  settings: '&key, updatedAt',
  backupRecords: '&id, operation, createdAt, [operation+createdAt]',
  contentVersions: '&id, &version, importedAt',
} as const;

/** v2: learning platform. Only adds tables; v1 data is kept untouched. */
export const SCHEMA_V2 = {
  ...SCHEMA_V1,
  learnerProfiles: '&id, updatedAt',
  competencyClaims: '&id, competencyId, createdAt',
  evidence: '&id, competencyId, kind, createdAt',
  resourceProgress: '&resourceId, status, updatedAt',
  customResources: '&id, createdAt',
  pathEnrollments: '&id, pathId, status, startedAt',
  activityAttempts: '&id, activityId, status, updatedAt',
  projects: '&id, activityId, status, updatedAt',
  studySessions: '&id, startedAt',
} as const;

/**
 * Problems with the IndexedDB connection that only a reload or closing other tabs can solve:
 * - `blocked`: this tab needs to upgrade the schema but another tab keeps the old version open.
 * - `outdated`: another tab upgraded or deleted the database; this tab runs stale code.
 */
export type DatabaseConnectionIssue = 'blocked' | 'outdated';

export const SCHEMAS_BY_VERSION: Readonly<Record<number, Readonly<Record<string, string>>>> = {
  1: SCHEMA_V1,
  2: SCHEMA_V2,
};

export const DB_TABLE_NAMES = Object.keys(SCHEMA_V2) as Array<keyof typeof SCHEMA_V2>;
export type DbTableName = (typeof DB_TABLE_NAMES)[number];

/** Declares every schema version up to `version` on a Dexie instance. */
export function declareSchemas(database: Dexie, version = DB_SCHEMA_VERSION): void {
  for (let current = 1; current <= version; current += 1) {
    const schema = SCHEMAS_BY_VERSION[current];
    if (!schema) {
      throw new Error(`No hi ha esquema per a la versió ${current}.`);
    }
    database.version(current).stores({ ...schema });
  }
}

@Injectable({ providedIn: 'root' })
export class DevPathDatabase extends Dexie {
  profiles!: Table<DeveloperProfile, string>;
  settings!: Table<AppSetting, string>;
  backupRecords!: Table<BackupRecord, string>;
  contentVersions!: Table<ContentVersion, string>;
  learnerProfiles!: Table<LearnerProfile, string>;
  competencyClaims!: Table<CompetencyClaim, string>;
  evidence!: Table<Evidence, string>;
  resourceProgress!: Table<ResourceProgress, string>;
  customResources!: Table<CustomResource, string>;
  pathEnrollments!: Table<PathEnrollment, string>;
  activityAttempts!: Table<ActivityAttempt, string>;
  projects!: Table<PortfolioProject, string>;
  studySessions!: Table<StudySession, string>;

  private readonly connectionIssueState = signal<DatabaseConnectionIssue | null>(null);
  readonly connectionIssue = this.connectionIssueState.asReadonly();

  constructor(@Inject(DEV_PATH_DATABASE_NAME) databaseName = DB_NAME) {
    super(databaseName);
    declareSchemas(this);
    // Dexie's default handlers still run: they close this connection so the other tab can go on.
    this.on('versionchange', () => this.connectionIssueState.set('outdated'));
    this.on('blocked', () => this.connectionIssueState.set('blocked'));
    this.on(
      'ready',
      () => {
        if (this.connectionIssueState() === 'blocked') {
          this.connectionIssueState.set(null);
        }
      },
      true,
    );
  }
}

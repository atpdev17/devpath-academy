import { Inject, Injectable, InjectionToken } from '@angular/core';
import Dexie, { Table } from 'dexie';
import {
  APP_DATA_SCHEMA_VERSION,
  AppSetting,
  BackupRecord,
  ContentVersion,
  DeveloperProfile,
} from '../../core/models';

export const DB_NAME = 'devpath-academy';
export const DB_SCHEMA_VERSION = APP_DATA_SCHEMA_VERSION;
export const DEV_PATH_DATABASE_NAME = new InjectionToken<string>('DEV_PATH_DATABASE_NAME', {
  providedIn: 'root',
  factory: () => DB_NAME,
});
export const DB_TABLE_NAMES = ['profiles', 'settings', 'backupRecords', 'contentVersions'] as const;

@Injectable({ providedIn: 'root' })
export class DevPathDatabase extends Dexie {
  profiles!: Table<DeveloperProfile, string>;
  settings!: Table<AppSetting, string>;
  backupRecords!: Table<BackupRecord, string>;
  contentVersions!: Table<ContentVersion, string>;

  constructor(@Inject(DEV_PATH_DATABASE_NAME) databaseName = DB_NAME) {
    super(databaseName);
    this.version(DB_SCHEMA_VERSION).stores({
      profiles: '&id, updatedAt, onboardingCompleted',
      settings: '&key, updatedAt',
      backupRecords: '&id, operation, createdAt, [operation+createdAt]',
      contentVersions: '&id, &version, importedAt',
    });
  }
}

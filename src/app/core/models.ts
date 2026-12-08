/** v1: foundation. v2: learning platform tables (see docs/architecture/0002). */
export const APP_DATA_SCHEMA_VERSION = 2;
export const PRIMARY_PROFILE_ID = 'primary' as const;

export type ProfileId = typeof PRIMARY_PROFILE_ID;

export interface DeveloperProfile {
  id: ProfileId;
  displayName: string;
  locale: 'ca';
  timeZone: string;
  onboardingCompleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type StructuredCloneValue =
  | null
  | boolean
  | number
  | string
  | Date
  | Blob
  | ArrayBuffer
  | StructuredCloneValue[]
  | { [key: string]: StructuredCloneValue };

export interface AppSetting {
  key: string;
  value: StructuredCloneValue;
  updatedAt: Date;
}

export type BackupOperation = 'export' | 'restore';

export interface BackupRecord {
  id: string;
  operation: BackupOperation;
  fileName: string;
  size: number;
  checksumSha256: string;
  schemaVersion: number;
  createdAt: Date;
}

export interface ContentVersion {
  id: string;
  version: string;
  importedAt: Date;
}

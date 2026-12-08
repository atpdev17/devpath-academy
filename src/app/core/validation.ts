import {
  APP_DATA_SCHEMA_VERSION,
  AppSetting,
  BackupRecord,
  ContentVersion,
  DeveloperProfile,
  PRIMARY_PROFILE_ID,
  StructuredCloneValue,
} from './models';

const MAX_SETTING_KEY_LENGTH = 100;
const MAX_ID_LENGTH = 200;
const MAX_FILE_NAME_LENGTH = 255;
const MAX_VERSION_LENGTH = 100;

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export function normalizeDisplayName(value: string): string {
  const normalized = value.trim().replace(/\s+/g, ' ');
  if (normalized.length < 2 || normalized.length > 80) {
    throw new ValidationError('El nom visible ha de tenir entre 2 i 80 caràcters.');
  }
  return normalized;
}

export function assertValidTimeZone(value: string): void {
  if (!value.trim()) {
    throw new ValidationError('La zona horària és obligatòria.');
  }
  try {
    new Intl.DateTimeFormat('ca', { timeZone: value }).format(new Date());
  } catch {
    throw new ValidationError('La zona horària no és una zona IANA vàlida.');
  }
}

export function normalizeSettingKey(value: string): string {
  const normalized = value.trim();
  if (!normalized || normalized.length > MAX_SETTING_KEY_LENGTH) {
    throw new ValidationError('La clau de configuració ha de tenir entre 1 i 100 caràcters.');
  }
  return normalized;
}

export function assertStructuredCloneCompatible(
  value: unknown,
): asserts value is StructuredCloneValue {
  const ancestors = new WeakSet<object>();

  const visit = (candidate: unknown): void => {
    if (candidate === null || typeof candidate === 'boolean' || typeof candidate === 'string') {
      return;
    }
    if (typeof candidate === 'number') {
      if (Number.isFinite(candidate)) {
        return;
      }
      throw new ValidationError('El valor de configuració conté un nombre no finit.');
    }
    if (
      typeof candidate === 'undefined' ||
      typeof candidate === 'function' ||
      typeof candidate === 'symbol' ||
      typeof candidate === 'bigint'
    ) {
      throw new ValidationError('El valor de configuració conté un tipus no admès.');
    }
    if (candidate instanceof Date) {
      if (Number.isFinite(candidate.getTime())) {
        return;
      }
      throw new ValidationError('El valor de configuració conté una data invàlida.');
    }
    if (candidate instanceof Blob || candidate instanceof ArrayBuffer) {
      return;
    }
    if (ArrayBuffer.isView(candidate)) {
      throw new ValidationError('El valor de configuració conté un tipus no admès.');
    }

    const object = candidate as object;
    if (ancestors.has(object)) {
      throw new ValidationError('El valor de configuració conté un cicle.');
    }

    if (Array.isArray(candidate)) {
      ancestors.add(object);
      try {
        for (const item of candidate) {
          visit(item);
        }
      } finally {
        ancestors.delete(object);
      }
      return;
    }

    const prototype = Object.getPrototypeOf(object) as object | null;
    if (prototype !== Object.prototype && prototype !== null) {
      throw new ValidationError('El valor de configuració conté un prototip no admès.');
    }

    ancestors.add(object);
    try {
      for (const key of Reflect.ownKeys(object)) {
        if (typeof key !== 'string') {
          throw new ValidationError('El valor de configuració conté una clau no admesa.');
        }
        visit((candidate as Record<string, unknown>)[key]);
      }
    } finally {
      ancestors.delete(object);
    }
  };

  visit(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isValidDate(value: unknown): value is Date {
  return value instanceof Date && Number.isFinite(value.getTime());
}

function isBoundedNonBlankString(value: unknown, maximumLength: number): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maximumLength;
}

export function assertDeveloperProfile(value: unknown): asserts value is DeveloperProfile {
  if (!isRecord(value)) {
    throw new ValidationError('El perfil no és un objecte vàlid.');
  }
  if (value['id'] !== PRIMARY_PROFILE_ID || value['locale'] !== 'ca') {
    throw new ValidationError('El backup conté un perfil no admès.');
  }
  if (
    typeof value['displayName'] !== 'string' ||
    normalizeDisplayName(value['displayName']) !== value['displayName']
  ) {
    throw new ValidationError('El nom visible del perfil no està normalitzat.');
  }
  if (typeof value['timeZone'] !== 'string' || value['timeZone'].trim() !== value['timeZone']) {
    throw new ValidationError('La zona horària del perfil no està normalitzada.');
  }
  assertValidTimeZone(value['timeZone']);
  if (
    typeof value['onboardingCompleted'] !== 'boolean' ||
    !isValidDate(value['createdAt']) ||
    !isValidDate(value['updatedAt']) ||
    value['createdAt'].getTime() > value['updatedAt'].getTime()
  ) {
    throw new ValidationError('El perfil té camps obligatoris invàlids.');
  }
}

export function assertAppSetting(value: unknown): asserts value is AppSetting {
  if (
    !isRecord(value) ||
    typeof value['key'] !== 'string' ||
    normalizeSettingKey(value['key']) !== value['key'] ||
    !isValidDate(value['updatedAt']) ||
    !('value' in value)
  ) {
    throw new ValidationError('El backup conté una configuració invàlida.');
  }
  assertStructuredCloneCompatible(value['value']);
}

export function assertBackupRecord(value: unknown): asserts value is BackupRecord {
  if (
    !isRecord(value) ||
    !isBoundedNonBlankString(value['id'], MAX_ID_LENGTH) ||
    (value['operation'] !== 'export' && value['operation'] !== 'restore') ||
    !isBoundedNonBlankString(value['fileName'], MAX_FILE_NAME_LENGTH) ||
    typeof value['size'] !== 'number' ||
    !Number.isSafeInteger(value['size']) ||
    value['size'] < 0 ||
    typeof value['checksumSha256'] !== 'string' ||
    !/^[a-f0-9]{64}$/.test(value['checksumSha256']) ||
    typeof value['schemaVersion'] !== 'number' ||
    !Number.isInteger(value['schemaVersion']) ||
    value['schemaVersion'] < 1 ||
    value['schemaVersion'] > APP_DATA_SCHEMA_VERSION ||
    !isValidDate(value['createdAt'])
  ) {
    throw new ValidationError('El backup conté un registre d’operació invàlid.');
  }
}

export function assertContentVersion(value: unknown): asserts value is ContentVersion {
  if (
    !isRecord(value) ||
    !isBoundedNonBlankString(value['id'], MAX_ID_LENGTH) ||
    !isBoundedNonBlankString(value['version'], MAX_VERSION_LENGTH) ||
    !isValidDate(value['importedAt'])
  ) {
    throw new ValidationError('El backup conté una versió de contingut invàlida.');
  }
}

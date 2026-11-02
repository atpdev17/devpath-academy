import { Injectable } from '@angular/core';
import { liveQuery } from 'dexie';
import { from, map, Observable } from 'rxjs';
import { AppSetting, StructuredCloneValue } from '../../core/models';
import { assertStructuredCloneCompatible, normalizeSettingKey } from '../../core/validation';
import { DevPathDatabase } from './dev-path-database';

@Injectable({ providedIn: 'root' })
export class SettingsRepository {
  constructor(private readonly database: DevPathDatabase) {}

  observe<T extends StructuredCloneValue>(key: string): Observable<T | undefined> {
    return from(liveQuery(() => this.database.settings.get(key))).pipe(
      map((setting) => setting?.value as T | undefined),
    );
  }

  async get<T extends StructuredCloneValue>(key: string): Promise<T | undefined> {
    const setting = await this.database.settings.get(key);
    return setting?.value as T | undefined;
  }

  async set(key: string, value: StructuredCloneValue): Promise<void> {
    const normalizedKey = normalizeSettingKey(key);
    assertStructuredCloneCompatible(value);
    const setting: AppSetting = { key: normalizedKey, value, updatedAt: new Date() };
    await this.database.transaction('rw', this.database.settings, () =>
      this.database.settings.put(setting),
    );
  }
}

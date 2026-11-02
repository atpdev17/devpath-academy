import { Injectable } from '@angular/core';
import { liveQuery } from 'dexie';
import { from, Observable } from 'rxjs';
import { DeveloperProfile, PRIMARY_PROFILE_ID } from '../../core/models';
import { assertValidTimeZone, normalizeDisplayName } from '../../core/validation';
import { DevPathDatabase } from './dev-path-database';

export interface SaveProfileInput {
  displayName: string;
  timeZone: string;
  onboardingCompleted?: boolean;
}

@Injectable({ providedIn: 'root' })
export class ProfileRepository {
  constructor(private readonly database: DevPathDatabase) {}

  observePrimary(): Observable<DeveloperProfile | undefined> {
    return from(liveQuery(() => this.database.profiles.get(PRIMARY_PROFILE_ID)));
  }

  getPrimary(): Promise<DeveloperProfile | undefined> {
    return this.database.profiles.get(PRIMARY_PROFILE_ID);
  }

  async savePrimary(input: SaveProfileInput): Promise<DeveloperProfile> {
    const displayName = normalizeDisplayName(input.displayName);
    const timeZone = input.timeZone.trim();
    assertValidTimeZone(timeZone);

    return this.database.transaction('rw', this.database.profiles, async () => {
      const existing = await this.database.profiles.get(PRIMARY_PROFILE_ID);
      const now = new Date();
      const profile: DeveloperProfile = {
        id: PRIMARY_PROFILE_ID,
        displayName,
        locale: 'ca',
        timeZone,
        onboardingCompleted: input.onboardingCompleted ?? true,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      await this.database.profiles.put(profile);
      return profile;
    });
  }
}

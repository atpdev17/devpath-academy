import { Injectable } from '@angular/core';

export interface BrowserStorageStatus {
  estimateSupported: boolean;
  persistenceSupported: boolean;
  persisted: boolean | null;
  usage: number | null;
  quota: number | null;
}

@Injectable({ providedIn: 'root' })
export class BrowserStorageService {
  async getStatus(): Promise<BrowserStorageStatus> {
    const storage = globalThis.navigator?.storage;
    const estimateSupported = typeof storage?.estimate === 'function';
    const persistenceSupported =
      typeof storage?.persisted === 'function' && typeof storage.persist === 'function';

    let usage: number | null = null;
    let quota: number | null = null;
    let persisted: boolean | null = null;

    if (estimateSupported) {
      try {
        const estimate = await storage.estimate();
        usage = estimate.usage ?? null;
        quota = estimate.quota ?? null;
      } catch {
        // The browser may expose the API but deny it in private or restricted contexts.
      }
    }
    if (typeof storage?.persisted === 'function') {
      try {
        persisted = await storage.persisted();
      } catch {
        // Keep the unknown fallback.
      }
    }

    return { estimateSupported, persistenceSupported, persisted, usage, quota };
  }

  /** Call only from a direct user action: browsers may reject requests without activation. */
  async requestPersistence(): Promise<boolean | null> {
    const persist = globalThis.navigator?.storage?.persist;
    if (typeof persist !== 'function') {
      return null;
    }
    try {
      return await persist.call(globalThis.navigator.storage);
    } catch {
      return false;
    }
  }
}

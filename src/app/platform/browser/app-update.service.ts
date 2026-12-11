import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SwUpdate } from '@angular/service-worker';

/** How often an open tab asks the service worker for a new version. */
export const UPDATE_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

/**
 * Tells the learner when a new version of the app has been downloaded, so they choose when to
 * reload instead of running stale code (and stale learning content) indefinitely.
 */
@Injectable({ providedIn: 'root' })
export class AppUpdateService {
  private readonly swUpdate = inject(SwUpdate);
  private readonly updateReadyState = signal(false);
  private readonly unrecoverableState = signal(false);

  /** A newer version is downloaded and will run after a reload. */
  readonly updateReady = this.updateReadyState.asReadonly();
  /** The cached version is broken (e.g. files evicted); only a reload can recover. */
  readonly unrecoverable = this.unrecoverableState.asReadonly();

  constructor() {
    if (!this.swUpdate.isEnabled) {
      return;
    }
    const destroyRef = inject(DestroyRef);
    this.swUpdate.versionUpdates.pipe(takeUntilDestroyed(destroyRef)).subscribe((event) => {
      if (event.type === 'VERSION_READY') {
        this.updateReadyState.set(true);
      }
    });
    this.swUpdate.unrecoverable
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe(() => this.unrecoverableState.set(true));

    const timer = setInterval(() => void this.check(), UPDATE_CHECK_INTERVAL_MS);
    destroyRef.onDestroy(() => clearInterval(timer));
  }

  /** Activates the downloaded version and reloads; local data in IndexedDB is not touched. */
  async applyUpdate(): Promise<void> {
    try {
      await this.swUpdate.activateUpdate();
    } finally {
      this.reload();
    }
  }

  reload(): void {
    document.location.reload();
  }

  private async check(): Promise<void> {
    try {
      await this.swUpdate.checkForUpdate();
    } catch {
      // Offline or the server is unreachable: the next check will try again.
    }
  }
}

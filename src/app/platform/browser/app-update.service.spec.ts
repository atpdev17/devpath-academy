import { TestBed } from '@angular/core/testing';
import { SwUpdate, VersionEvent } from '@angular/service-worker';
import { Subject } from 'rxjs';
import { AppUpdateService } from './app-update.service';

function setup(isEnabled: boolean) {
  const versionUpdates = new Subject<VersionEvent>();
  const unrecoverable = new Subject<{ type: 'UNRECOVERABLE_STATE'; reason: string }>();
  const swUpdate = {
    isEnabled,
    versionUpdates,
    unrecoverable,
    activateUpdate: vi.fn(() => Promise.resolve(true)),
    checkForUpdate: vi.fn(() => Promise.resolve(false)),
  };
  TestBed.configureTestingModule({ providers: [{ provide: SwUpdate, useValue: swUpdate }] });
  const service = TestBed.inject(AppUpdateService);
  const reload = vi.spyOn(service, 'reload').mockImplementation(() => undefined);
  return { service, swUpdate, versionUpdates, unrecoverable, reload };
}

describe('AppUpdateService', () => {
  it('announces a downloaded version only when it is ready', () => {
    const { service, versionUpdates } = setup(true);
    versionUpdates.next({ type: 'VERSION_DETECTED', version: { hash: 'b' } });
    expect(service.updateReady()).toBe(false);

    versionUpdates.next({
      type: 'VERSION_READY',
      currentVersion: { hash: 'a' },
      latestVersion: { hash: 'b' },
    });
    expect(service.updateReady()).toBe(true);
  });

  it('flags an unrecoverable cache', () => {
    const { service, unrecoverable } = setup(true);
    unrecoverable.next({ type: 'UNRECOVERABLE_STATE', reason: 'evicted' });
    expect(service.unrecoverable()).toBe(true);
  });

  it('activates the update before reloading', async () => {
    const { service, swUpdate, reload } = setup(true);
    await service.applyUpdate();
    expect(swUpdate.activateUpdate).toHaveBeenCalledOnce();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('does nothing when the service worker is disabled', () => {
    const { service, versionUpdates } = setup(false);
    versionUpdates.next({
      type: 'VERSION_READY',
      currentVersion: { hash: 'a' },
      latestVersion: { hash: 'b' },
    });
    expect(service.updateReady()).toBe(false);
  });
});

import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AppUpdateService } from '../../platform/browser/app-update.service';
import { DatabaseConnectionIssue, DevPathDatabase } from '../../platform/storage/dev-path-database';
import { AppStatusBannerComponent } from './app-status-banner.component';

describe('AppStatusBannerComponent', () => {
  const updateReady = signal(false);
  const unrecoverable = signal(false);
  const connectionIssue = signal<DatabaseConnectionIssue | null>(null);
  const updates = {
    updateReady,
    unrecoverable,
    applyUpdate: vi.fn(() => Promise.resolve()),
    reload: vi.fn(),
  };

  beforeEach(() => {
    updateReady.set(false);
    unrecoverable.set(false);
    connectionIssue.set(null);
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      imports: [AppStatusBannerComponent],
      providers: [
        { provide: AppUpdateService, useValue: updates },
        { provide: DevPathDatabase, useValue: { connectionIssue } },
      ],
    });
  });

  function render(): HTMLElement {
    const fixture = TestBed.createComponent(AppStatusBannerComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('stays empty but keeps the live region when everything is fine', () => {
    const element = render();
    expect(element.querySelector('[aria-live="polite"]')).toBeTruthy();
    expect(element.querySelector('.status-banner')).toBeNull();
  });

  it('offers to apply a ready update', () => {
    updateReady.set(true);
    const element = render();
    expect(element.textContent).toContain('nova versió');
    element.querySelector('button')?.click();
    expect(updates.applyUpdate).toHaveBeenCalledOnce();
  });

  it('asks to reload when another tab upgraded the database, before any update notice', () => {
    updateReady.set(true);
    connectionIssue.set('outdated');
    const element = render();
    expect(element.textContent).toContain('altra pestanya');
    element.querySelector('button')?.click();
    expect(updates.reload).toHaveBeenCalledOnce();
  });

  it('asks to close other tabs when the upgrade is blocked', () => {
    connectionIssue.set('blocked');
    const element = render();
    expect(element.textContent).toContain('Tanca les altres pestanyes');
    expect(element.querySelector('button')).toBeNull();
  });
});

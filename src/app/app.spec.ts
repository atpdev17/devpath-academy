import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { App } from './app';
import { ThemeService } from './platform/browser/theme.service';
import { CONTENT_LOADER } from './platform/learning/content-catalog.service';

const theme = signal<'dark' | 'light'>('dark');
const themeServiceStub = {
  theme: theme.asReadonly(),
  toggle: vi.fn(),
};

describe('App shell', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([]),
        provideServiceWorker('ngsw-worker.js', { enabled: false }),
        { provide: ThemeService, useValue: themeServiceStub },
        { provide: CONTENT_LOADER, useValue: () => new Promise(() => undefined) },
      ],
    }).compileComponents();
  });

  it('crea el shell accessible amb les destinacions d’aprenentatge i de dades', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance).toBeTruthy();
    expect(element.querySelector('.skip-link')?.getAttribute('href')).toBe('#main-content');
    expect(element.textContent).toContain('DevPath');
    for (const label of ['Inici', 'Diagnòstic', 'Itineraris', 'Recursos', 'Perfil', 'Dades']) {
      expect(element.textContent).toContain(label);
    }
    expect(element.querySelectorAll('nav[aria-label] a').length).toBeGreaterThanOrEqual(10);
    expect(element.querySelector('main#main-content')).toBeTruthy();
  });
});

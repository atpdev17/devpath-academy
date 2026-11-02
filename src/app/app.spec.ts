import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { ThemeService } from './platform/browser/theme.service';

const theme = signal<'dark' | 'light'>('dark');
const themeServiceStub = {
  theme: theme.asReadonly(),
  toggle: vi.fn(),
};

describe('App shell', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([]), { provide: ThemeService, useValue: themeServiceStub }],
    }).compileComponents();
  });

  it('crea el shell accessible amb les tres destinacions reals', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance).toBeTruthy();
    expect(element.querySelector('.skip-link')?.getAttribute('href')).toBe('#main-content');
    expect(element.textContent).toContain('DevPath');
    expect(element.textContent).toContain('Dashboard');
    expect(element.textContent).toContain('My Developer Profile');
    expect(element.textContent).toContain('Data & Backups');
    expect(element.querySelector('main#main-content')).toBeTruthy();
  });
});

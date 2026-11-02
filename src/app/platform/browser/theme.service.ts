import { DOCUMENT } from '@angular/common';
import { inject, Injectable, signal } from '@angular/core';
import { SettingsRepository } from '../storage/settings.repository';

export type Theme = 'dark' | 'light';
const THEME_SETTING = 'theme';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly settings = inject(SettingsRepository);
  private readonly currentTheme = signal<Theme>('dark');
  readonly theme = this.currentTheme.asReadonly();

  constructor() {
    this.apply('dark');
    this.settings.observe<string>(THEME_SETTING).subscribe((storedTheme) => {
      if (storedTheme === 'dark' || storedTheme === 'light') {
        this.apply(storedTheme);
      }
    });
  }

  async toggle(): Promise<void> {
    const nextTheme: Theme = this.currentTheme() === 'dark' ? 'light' : 'dark';
    this.apply(nextTheme);
    await this.settings.set(THEME_SETTING, nextTheme);
  }

  private apply(theme: Theme): void {
    this.currentTheme.set(theme);
    this.document.documentElement.dataset['theme'] = theme;
    this.document.documentElement.style.colorScheme = theme;
  }
}

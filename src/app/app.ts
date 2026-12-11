import { Component, DestroyRef, HostListener, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { ThemeService } from './platform/browser/theme.service';
import { ContentCatalogService } from './platform/learning/content-catalog.service';
import { AppStatusBannerComponent } from './shared/ui/app-status-banner.component';
import { IconComponent, IconName } from './shared/ui/icon.component';

interface NavItem {
  path: string;
  label: string;
  icon: IconName;
  exact?: boolean;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, IconComponent, AppStatusBannerComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly themeService = inject(ThemeService);
  protected readonly menuOpen = signal(false);

  protected readonly navGroups: NavGroup[] = [
    {
      label: 'Aprenentatge',
      items: [
        { path: '/', label: 'Inici', icon: 'home', exact: true },
        { path: '/diagnostic', label: 'Diagnòstic', icon: 'diagnostic' },
        { path: '/specialties', label: 'Especialitats', icon: 'specialties' },
        { path: '/paths', label: 'Itineraris', icon: 'paths' },
        { path: '/resources', label: 'Recursos', icon: 'resources' },
      ],
    },
    {
      label: 'Pràctica i progrés',
      items: [
        { path: '/practice', label: 'Pràctica', icon: 'practice' },
        { path: '/portfolio', label: 'Portafolis', icon: 'portfolio' },
        { path: '/progress', label: 'Progrés', icon: 'progress' },
      ],
    },
    {
      label: 'Compte',
      items: [
        { path: '/profile', label: 'Perfil', icon: 'profile' },
        { path: '/data', label: 'Dades i backups', icon: 'data' },
      ],
    },
  ];

  /** The four destinations always visible in the mobile tab bar. */
  protected readonly mobileTabs: NavItem[] = [
    { path: '/', label: 'Inici', icon: 'home', exact: true },
    { path: '/paths', label: 'Itineraris', icon: 'paths' },
    { path: '/practice', label: 'Pràctica', icon: 'practice' },
    { path: '/progress', label: 'Progrés', icon: 'progress' },
  ];

  constructor() {
    // Content loads in the background; pages show their own loading and error states.
    void inject(ContentCatalogService).load();
    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe(() => this.menuOpen.set(false));
  }

  protected toggleMenu(): void {
    this.menuOpen.update((open) => !open);
  }

  @HostListener('document:keydown.escape')
  protected closeMenu(): void {
    this.menuOpen.set(false);
  }
}

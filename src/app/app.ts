import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ContentCatalogService } from './platform/learning/content-catalog.service';
import { ThemeService } from './platform/browser/theme.service';

interface NavItem {
  path: string;
  label: string;
  short: string;
  icon: string;
  exact?: boolean;
}

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly themeService = inject(ThemeService);

  protected readonly learningNav: NavItem[] = [
    { path: '/', label: 'Inici', short: 'Inici', icon: '⌂', exact: true },
    { path: '/diagnostic', label: 'Diagnòstic', short: 'Diagnòstic', icon: '◎' },
    { path: '/specialties', label: 'Especialitats', short: 'Especialitats', icon: '◈' },
    { path: '/paths', label: 'Itineraris', short: 'Itineraris', icon: '↗' },
    { path: '/resources', label: 'Recursos', short: 'Recursos', icon: '▤' },
    { path: '/practice', label: 'Pràctica', short: 'Pràctica', icon: '✎' },
    { path: '/portfolio', label: 'Portafolis', short: 'Portafolis', icon: '▣' },
    { path: '/progress', label: 'Progrés', short: 'Progrés', icon: '▲' },
  ];

  protected readonly accountNav: NavItem[] = [
    { path: '/profile', label: 'Perfil', short: 'Perfil', icon: '◇' },
    { path: '/data', label: 'Dades i backups', short: 'Dades', icon: '⇄' },
  ];

  constructor() {
    // Content loads in the background; pages show their own loading and error states.
    void inject(ContentCatalogService).load();
  }
}

import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    title: 'Dashboard · DevPath Academy',
    loadComponent: () =>
      import('./features/dashboard/dashboard.page').then((module) => module.DashboardPage),
  },
  {
    path: 'profile',
    title: 'My Developer Profile · DevPath Academy',
    loadComponent: () =>
      import('./features/developer-profile/developer-profile.page').then(
        (module) => module.DeveloperProfilePage,
      ),
  },
  {
    path: 'data',
    title: 'Data & Backups · DevPath Academy',
    loadComponent: () =>
      import('./features/settings/data-management/data-management.page').then(
        (module) => module.DataManagementPage,
      ),
  },
  { path: '**', redirectTo: '' },
];

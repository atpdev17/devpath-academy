import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    title: 'Inici · DevPath Academy',
    loadComponent: () =>
      import('./features/dashboard/dashboard.page').then((module) => module.DashboardPage),
  },
  {
    path: 'diagnostic',
    title: 'Diagnòstic · DevPath Academy',
    loadComponent: () =>
      import('./features/learning/diagnostic/diagnostic.page').then(
        (module) => module.DiagnosticPage,
      ),
  },
  {
    path: 'specialties',
    title: 'Especialitats · DevPath Academy',
    loadComponent: () =>
      import('./features/learning/specialties/specialties.page').then(
        (module) => module.SpecialtiesPage,
      ),
  },
  {
    path: 'specialties/:specialtyId',
    title: 'Especialitat · DevPath Academy',
    loadComponent: () =>
      import('./features/learning/specialties/specialty-detail.page').then(
        (module) => module.SpecialtyDetailPage,
      ),
  },
  {
    path: 'competencies/:competencyId',
    title: 'Competència · DevPath Academy',
    loadComponent: () =>
      import('./features/learning/competencies/competency-detail.page').then(
        (module) => module.CompetencyDetailPage,
      ),
  },
  {
    path: 'paths',
    title: 'Itineraris · DevPath Academy',
    loadComponent: () =>
      import('./features/learning/paths/paths.page').then((module) => module.PathsPage),
  },
  {
    path: 'paths/:pathId',
    title: 'Itinerari · DevPath Academy',
    loadComponent: () =>
      import('./features/learning/paths/path-detail.page').then((module) => module.PathDetailPage),
  },
  {
    path: 'resources',
    title: 'Recursos · DevPath Academy',
    loadComponent: () =>
      import('./features/learning/resources/resources.page').then((module) => module.ResourcesPage),
  },
  {
    path: 'practice',
    title: 'Pràctica · DevPath Academy',
    loadComponent: () =>
      import('./features/learning/practice/practice.page').then((module) => module.PracticePage),
  },
  {
    path: 'practice/:activityId',
    title: 'Activitat · DevPath Academy',
    loadComponent: () =>
      import('./features/learning/practice/activity-detail.page').then(
        (module) => module.ActivityDetailPage,
      ),
  },
  {
    path: 'portfolio',
    title: 'Portafolis · DevPath Academy',
    loadComponent: () =>
      import('./features/learning/portfolio/portfolio.page').then((module) => module.PortfolioPage),
  },
  {
    path: 'progress',
    title: 'Progrés · DevPath Academy',
    loadComponent: () =>
      import('./features/learning/progress/progress.page').then((module) => module.ProgressPage),
  },
  {
    path: 'profile',
    title: 'Perfil · DevPath Academy',
    loadComponent: () =>
      import('./features/developer-profile/developer-profile.page').then(
        (module) => module.DeveloperProfilePage,
      ),
  },
  {
    path: 'data',
    title: 'Dades i backups · DevPath Academy',
    loadComponent: () =>
      import('./features/settings/data-management/data-management.page').then(
        (module) => module.DataManagementPage,
      ),
  },
  { path: '**', redirectTo: '' },
];

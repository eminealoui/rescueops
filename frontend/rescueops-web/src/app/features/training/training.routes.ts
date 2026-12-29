import { Routes } from '@angular/router';
import { roleGuard } from '../../core/auth/role.guard';

/** Routes locales du module 06, chargées paresseusement par le routeur RescueOps. */
export const TRAINING_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./shell/training-shell').then((m) => m.TrainingShell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'catalogue' },
      {
        path: 'mon-espace',
        title: 'Mon espace formation · RescueOps',
        canActivate: [roleGuard('APPRENANT')],
        loadComponent: () => import('./apprenant/espace-apprenant-page').then((m) => m.EspaceApprenantPage),
      },
      {
        path: 'progression',
        title: 'Suivi pédagogique · RescueOps',
        canActivate: [roleGuard('APPRENANT', 'FORMATEUR', 'ADMIN')],
        loadComponent: () => import('./suivi/progression-page').then((m) => m.ProgressionPage),
      },
      {
        path: 'catalogue',
        title: 'Catalogue des formations · RescueOps',
        canActivate: [roleGuard('FORMATEUR', 'APPRENANT', 'ADMIN', 'GESTIONNAIRE_RESSOURCES')],
        loadComponent: () => import('./catalogue/catalogue-page').then((m) => m.CataloguePage),
      },
      {
        path: 'gestion',
        title: 'Gestion des formations · RescueOps',
        canActivate: [roleGuard('FORMATEUR', 'ADMIN')],
        loadComponent: () => import('./gestion/gestion-page').then((m) => m.GestionPage),
      },
      {
        path: 'statistiques',
        title: 'Statistiques des formations · RescueOps',
        canActivate: [roleGuard('FORMATEUR', 'ADMIN')],
        loadComponent: () => import('./statistiques/statistiques-page').then((m) => m.StatistiquesPage),
      },
      {
        path: 'quiz',
        title: 'Évaluations et quiz · RescueOps',
        canActivate: [roleGuard('FORMATEUR', 'APPRENANT', 'ADMIN')],
        loadComponent: () => import('./quiz/quiz-page').then((m) => m.QuizPage),
      },
      {
        path: 'simulations',
        title: 'Simulations · RescueOps',
        canActivate: [roleGuard('FORMATEUR', 'APPRENANT', 'ADMIN')],
        loadComponent: () => import('./simulations/simulations-page').then((m) => m.SimulationsPage),
      },
      {
        path: 'certifications',
        title: 'Certifications · RescueOps',
        canActivate: [roleGuard('FORMATEUR', 'APPRENANT', 'ADMIN', 'GESTIONNAIRE_RESSOURCES')],
        loadComponent: () => import('./certifications/certifications-page').then((m) => m.CertificationsPage),
      },
    ],
  },
];

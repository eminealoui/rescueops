import { Routes } from '@angular/router';

export const INTERVENTIONS_ROUTES: Routes = [
  {
    path: '',
    title: 'Interventions · RescueOps',
    loadComponent: () =>
      import('./missions').then((m) => m.Missions),
  },
];
import {
  ChangeDetectionStrategy,
  Component,
  inject,
  computed,
} from '@angular/core';

import {
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
  Routes,
} from '@angular/router';

import { AuthService } from '../../core/auth/auth.service';
import { roleGuard } from '../../core/auth/role.guard';

@Component({
  selector: 'app-emergency-shell',

  imports: [
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
  ],

  changeDetection: ChangeDetectionStrategy.OnPush,

  template: `

    <nav class="sous" aria-label="Gestion des urgences">

    @if (estOperateur()) {

    <a
        routerLink="incidents"
        routerLinkActive="on"
        ariaCurrentWhenActive="page">

        Centre opérationnel

    </a>

    <a
        routerLink="carte"
        routerLinkActive="on"
        ariaCurrentWhenActive="page">

        Carte des urgences

    </a>

    }

      <a
        routerLink="declarer"
        routerLinkActive="on"
        ariaCurrentWhenActive="page">

        Signaler une urgence

      </a>

      <a
        routerLink="mes-incidents"
        routerLinkActive="on"
        ariaCurrentWhenActive="page">

        Mes signalements

      </a>

    </nav>

    <router-outlet />

  `,

  styles: `

    .sous {
      display: flex;
      gap: 22px;
      border-bottom: 1px solid var(--line);
      margin-bottom: 22px;
      overflow-x: auto;
    }

    .sous a {
      padding: 10px 0;
      font-size: 13.5px;
      color: var(--text-2);
      border-bottom: 2px solid transparent;
      white-space: nowrap;
    }

    .sous a.on {
      color: var(--brand);
      border-color: var(--brand);
      font-weight: 600;
    }

  `,
})
export class EmergencyShell {

  private readonly auth = inject(AuthService);

  protected readonly estOperateur = computed(() =>
    this.auth.hasAnyRole([
      'OPERATEUR',
      'ADMIN',
    ])
  );

}

export const EMERGENCY_ROUTES: Routes = [

  {
    path: '',
    component: EmergencyShell,

    children: [

      {
        path: '',
        pathMatch: 'full',

        redirectTo: () => {

          const auth = inject(AuthService);

          return auth.hasAnyRole([
            'OPERATEUR',
            'ADMIN',
          ])
            ? 'incidents'
            : 'declarer';

        },
      },

      {
        path: 'declarer',

        title: 'Signaler une urgence · RescueOps',

        loadComponent: () =>
          import('./declaration')
            .then(m => m.Declaration),
      },

      {
        path: 'mes-incidents',

        title: 'Mes signalements · RescueOps',

        loadComponent: () =>
          import('./mes-incidents')
            .then(m => m.MesIncidents),
      },

      {
        path: 'incidents',

        title: 'Centre opérationnel · RescueOps',

        canActivate: [
          roleGuard('OPERATEUR', 'ADMIN')
        ],

        loadComponent: () =>
          import('./incidents')
            .then(m => m.Incidents),
      },

      {
        path: 'incidents/:id',

        title: 'Détails incident · RescueOps',

        canActivate: [
          roleGuard('OPERATEUR', 'ADMIN')
        ],

        loadComponent: () =>
          import('./incident-detail')
            .then(m => m.IncidentDetail),
      },

      {
        path: 'carte',

        title: 'Carte des urgences · RescueOps',

        canActivate: [
            roleGuard('OPERATEUR', 'ADMIN')
        ],

        loadComponent: () =>
            import('./carte-urgences')
            .then(m => m.CarteUrgences),
        },

    ],

  },

];
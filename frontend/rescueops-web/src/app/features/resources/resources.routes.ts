import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet, Routes } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { roleGuard } from '../../core/auth/role.guard';
import { Role } from '../../core/auth/roles';

const GESTION: Role[] = ['GESTIONNAIRE_RESSOURCES', 'ADMIN'];

const SOUS_PAGES: { label: string; path: string; roles: readonly Role[] }[] = [
  { label: 'Disponibilités', path: 'disponibilites', roles: [] },
  { label: 'Ambulances', path: 'ambulances', roles: GESTION },
  { label: 'Équipes', path: 'equipes', roles: GESTION },
  { label: 'Équipements', path: 'equipements', roles: GESTION },
  { label: 'Maintenance', path: 'maintenance', roles: GESTION },
];

/** Module 2 · Gestion des ressources : sous-navigation par rôle. */
@Component({
  selector: 'app-resources-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav class="sous" aria-label="Gestion des ressources">
      @for (p of pages(); track p.path) {
        <a [routerLink]="p.path" routerLinkActive="on" ariaCurrentWhenActive="page">{{ p.label }}</a>
      }
    </nav>
    <router-outlet />
  `,
  styles: `
    .sous { display: flex; gap: 22px; border-bottom: 1px solid var(--line); margin-bottom: 22px; overflow-x: auto; scrollbar-width: none; }
    .sous a { padding: 10px 0; font-size: 13.5px; color: var(--text-2); border-bottom: 2px solid transparent; white-space: nowrap;
              transition: color var(--t-fast), border-color var(--t); }
    .sous a:hover { color: var(--text); }
    .sous a.on { color: var(--brand); border-color: var(--brand); font-weight: 600; }
  `,
})
export class ResourcesShell {
  private readonly auth = inject(AuthService);
  protected readonly pages = computed(() => SOUS_PAGES.filter((p) => this.auth.hasAnyRole(p.roles)));
}

export const RESOURCES_ROUTES: Routes = [
  {
    path: '',
    component: ResourcesShell,
    children: [
      { path: '', redirectTo: 'disponibilites', pathMatch: 'full' },
      { path: 'disponibilites', title: 'Disponibilités · RescueOps', loadComponent: () => import('./disponibilites').then((m) => m.Disponibilites) },
      { path: 'ambulances', title: 'Ambulances · RescueOps', canActivate: [roleGuard(...GESTION)], loadComponent: () => import('./ambulances').then((m) => m.Ambulances) },
      { path: 'equipes', title: 'Équipes · RescueOps', canActivate: [roleGuard(...GESTION)], loadComponent: () => import('./equipes').then((m) => m.Equipes) },
      { path: 'equipements', title: 'Équipements · RescueOps', canActivate: [roleGuard(...GESTION)], loadComponent: () => import('./equipements').then((m) => m.Equipements) },
      { path: 'maintenance', title: 'Maintenance · RescueOps', canActivate: [roleGuard(...GESTION)], loadComponent: () => import('./maintenances').then((m) => m.Maintenances) },
    ],
  },
];

import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { Role } from '../../../core/auth/roles';

interface EspaceFormation {
  label: string;
  path: string;
  roles: readonly Role[];
}

const ESPACES: readonly EspaceFormation[] = [
  { label: 'Catalogue', path: 'catalogue', roles: ['FORMATEUR', 'APPRENANT', 'ADMIN', 'GESTIONNAIRE_RESSOURCES'] },
  { label: 'Gestion', path: 'gestion', roles: ['FORMATEUR', 'ADMIN'] },
  { label: 'Statistiques', path: 'statistiques', roles: ['FORMATEUR', 'ADMIN'] },
  { label: 'Mon espace', path: 'mon-espace', roles: ['APPRENANT'] },
  { label: 'Progression', path: 'progression', roles: ['APPRENANT', 'FORMATEUR', 'ADMIN'] },
  { label: 'Quiz', path: 'quiz', roles: ['FORMATEUR', 'APPRENANT', 'ADMIN'] },
  { label: 'Simulations', path: 'simulations', roles: ['FORMATEUR', 'APPRENANT', 'ADMIN'] },
  { label: 'Certifications', path: 'certifications', roles: ['FORMATEUR', 'APPRENANT', 'ADMIN', 'GESTIONNAIRE_RESSOURCES'] },
];

/** Sous-navigation de MS6 selon les rôles du compte. */
@Component({
  selector: 'app-training-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav class="tabs" aria-label="Espaces de formation" tabindex="0" #navigation>
      @for (space of espaces(); track space.path) {
        <a #onglet [routerLink]="space.path" routerLinkActive="on" ariaCurrentWhenActive="page"
           (isActiveChange)="$event && montrerOnglet(navigation, onglet)">{{ space.label }}</a>
      }
    </nav>
    <router-outlet />
  `,
  styles: `
    :host { display: block; min-width: 0; max-width: 100%; }
    .tabs { display: flex; box-sizing: border-box; width: 100%; min-width: 0; gap: 22px; margin: 0 0 22px; overflow-x: auto; overflow-y: hidden; border-bottom: 1px solid var(--line); scrollbar-width: none; scroll-padding-inline: 12px; overscroll-behavior-x: contain; -webkit-overflow-scrolling: touch; }
    .tabs::-webkit-scrollbar { height: 0; }
    .tabs:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; border-radius: var(--radius-sm); }
    .tabs a { flex: none; padding: 10px 0; border-bottom: 2px solid transparent; color: var(--text-2); font-size: 13px; white-space: nowrap; scroll-margin-inline: 12px; }
    .tabs a { transition: color var(--t-fast) var(--ease), border-color var(--t) var(--ease); }
    .tabs a:hover { color: var(--text); }
    .tabs a.on { color: var(--brand); border-color: var(--brand); font-weight: 600; }
    .tabs a:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; border-radius: var(--radius-sm); }
    @media (max-width: 760px) {
      .tabs { scrollbar-width: thin; scrollbar-color: var(--brand) var(--surface-2); }
      .tabs::-webkit-scrollbar { height: 4px; }
      .tabs::-webkit-scrollbar-track { background: var(--surface-2); }
      .tabs::-webkit-scrollbar-thumb { background: var(--brand); border-radius: var(--radius-pill); }
    }
  `,
})
export class TrainingShell {
  private readonly auth = inject(AuthService);
  protected readonly espaces = computed(() => ESPACES.filter((space) => this.auth.hasAnyRole(space.roles)));

  /** Défilement horizontal uniquement, y compris à l'ouverture d'un lien direct. */
  protected montrerOnglet(navigation: HTMLElement, onglet: HTMLElement): void {
    const zone = navigation.getBoundingClientRect();
    const lien = onglet.getBoundingClientRect();
    if (lien.left < zone.left) navigation.scrollLeft -= zone.left - lien.left;
    else if (lien.right > zone.right) navigation.scrollLeft += lien.right - zone.right;
  }
}

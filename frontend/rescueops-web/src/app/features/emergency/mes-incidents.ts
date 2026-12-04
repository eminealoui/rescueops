import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';

import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import { EmergencyApi } from '../../core/api/emergency.api';

import {
  Incident,
  PageResponse,
  LIBELLES_STATUT,
  LIBELLES_TYPE,
} from '../../core/api/emergency.models';

@Component({
  selector: 'app-mes-incidents',
  imports: [DatePipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,

  template: `

    <div class="eyebrow">
      Module 01 — Gestion des urgences
    </div>

    <h1 class="page-title">
      Mes signalements
    </h1>

    <p class="page-sub">
      Consultez l'état de traitement de vos urgences.
    </p>

    <div class="barre">

      <a
        routerLink="/urgences/declarer"
        class="btn btn-primary">
        Nouveau signalement
      </a>

      <button
        class="btn btn-outline"
        [disabled]="chargement()"
        (click)="charger(donnees()?.page ?? 0)">
        Actualiser
      </button>

    </div>

    @if (chargement()) {
      <p>Chargement des signalements...</p>
    }

    @if (donnees(); as page) {

      <p>{{ page.totalElements }} signalement(s)</p>

      @for (incident of page.content; track incident.id) {

        <article class="card incident">

          <div class="entete">

            <h2>
              {{ incident.titre || 'Incident sans titre' }}
            </h2>

            <span
              class="tag statut"
              [attr.data-statut]="incident.statut">

              {{ statuts[incident.statut] }}

            </span>

          </div>

          <p>{{ incident.description }}</p>

          <div class="meta">

            <span>
              {{ incident.type
                ? types[incident.type]
                : 'Non classé' }}
            </span>

            <span>
              {{ incident.adresse || 'Adresse inconnue' }}
            </span>

            <span>
              {{ incident.creeLe |
                date:'dd/MM/yyyy HH:mm' }}
            </span>

          </div>

          @if (incident.motifRejet) {
            <p>
              Motif du rejet : {{ incident.motifRejet }}
            </p>
          }

          @if (incident.statut === 'FUSIONNE') {
            <p>
              Votre signalement a été rattaché
              à un incident principal.
            </p>
          }

        </article>

      } @empty {

        <div class="card vide">
          Vous n'avez encore aucun signalement.
        </div>

      }

      @if (page.totalPages > 1) {

        <div class="pagination">

          <button
            class="btn btn-outline"
            [disabled]="page.first || chargement()"
            (click)="charger(page.page - 1)">
            Précédent
          </button>

          <span>
            {{ page.page + 1 }} / {{ page.totalPages }}
          </span>

          <button
            class="btn btn-outline"
            [disabled]="page.last || chargement()"
            (click)="charger(page.page + 1)">
            Suivant
          </button>

        </div>

      }

    }

  `,

  styles: `

    .barre, .pagination {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      margin: 22px 0;
    }

    .incident {
      margin-bottom: 14px;
      display: grid;
      gap: 10px;
    }

    .entete {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
    }

    h2 {
      margin: 0;
      font-size: 18px;
    }

    .meta {
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
      color: var(--text-2);
      font-size: 12px;
    }

    .statut {
      background: var(--surface-2);
      color: var(--text);
      border-radius: var(--radius-pill);
      padding: 5px 10px;
    }

    .statut[data-statut="SIGNALE"] {
      background: var(--warn-soft);
    }

    .statut[data-statut="VALIDE"],
    .statut[data-statut="CLOTURE"] {
      background: var(--ok-soft);
    }

    .statut[data-statut="EN_COURS"] {
      background: var(--brand-soft);
    }

    .statut[data-statut="REJETE"] {
      background: var(--danger-soft);
    }

    .pagination {
      justify-content: center;
    }

    .vide {
      color: var(--text-2);
    }

  `,

})
export class MesIncidents {

  private readonly api = inject(EmergencyApi);

  protected readonly statuts = LIBELLES_STATUT;
  protected readonly types = LIBELLES_TYPE;

  protected readonly donnees =
    signal<PageResponse<Incident> | null>(null);

  protected readonly chargement = signal(false);

  constructor() {
    this.charger(0);
  }

  protected charger(page: number): void {

    if (this.chargement()) {
      return;
    }

    this.chargement.set(true);

    this.api.mesIncidents(page, 10)
      .pipe(
        finalize(() => this.chargement.set(false))
      )
      .subscribe({

        next: (resultat) => {
          this.donnees.set(resultat);
        },

        error: () => {
          // Intercepteur HTTP commun.
        },

      });

  }
}
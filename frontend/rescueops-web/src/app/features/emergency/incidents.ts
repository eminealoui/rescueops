import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';

import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize, forkJoin } from 'rxjs';

import { EmergencyApi } from '../../core/api/emergency.api';

import {
  Incident,
  PageResponse,
  StatutIncident,
  TypeIncident,
  STATUTS_INCIDENT,
  TYPES_INCIDENT,
  LIBELLES_STATUT,
  LIBELLES_TYPE,
  LIBELLES_PRIORITE,
} from '../../core/api/emergency.models';

@Component({
  selector: 'app-incidents',

  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
  ],

  changeDetection: ChangeDetectionStrategy.OnPush,

  templateUrl: './incidents.html',
  styleUrl: './incidents.scss',
})
export class Incidents {

  private readonly api = inject(EmergencyApi);

  protected readonly statuts = STATUTS_INCIDENT;
  protected readonly types = TYPES_INCIDENT;

  protected readonly libellesStatut = LIBELLES_STATUT;
  protected readonly libellesType = LIBELLES_TYPE;
  protected readonly libellesPriorite = LIBELLES_PRIORITE;

  protected readonly statut =
    signal<StatutIncident | null>(null);

  protected readonly type =
    signal<TypeIncident | null>(null);

  protected readonly recherche = signal('');

  protected readonly chargement = signal(false);

  protected readonly donnees =
    signal<PageResponse<Incident> | null>(null);

  protected readonly statistiques = signal({
    total: 0,
    signales: 0,
    enCours: 0,
    clotures: 0,
  });

  constructor() {

    this.charger(0);
    this.chargerStatistiques();

  }

  protected charger(page = 0): void {

    if (this.chargement()) {
      return;
    }

    this.chargement.set(true);

    this.api.lister(
      this.statut(),
      this.type(),
      this.recherche(),
      page,
      10
    )
    .pipe(
      finalize(() => this.chargement.set(false))
    )
    .subscribe({

      next: resultat => {
        this.donnees.set(resultat);
      },

      error: () => {
        // Intercepteur HTTP commun.
      },

    });

  }

  protected chargerStatistiques(): void {

    forkJoin({

      total: this.api.lister(null, null, '', 0, 1),

      signales: this.api.lister(
        'SIGNALE', null, '', 0, 1
      ),

      enCours: this.api.lister(
        'EN_COURS', null, '', 0, 1
      ),

      clotures: this.api.lister(
        'CLOTURE', null, '', 0, 1
      ),

    }).subscribe({

      next: resultat => {

        this.statistiques.set({

          total: resultat.total.totalElements,

          signales:
            resultat.signales.totalElements,

          enCours:
            resultat.enCours.totalElements,

          clotures:
            resultat.clotures.totalElements,

        });

      },

      error: () => {},

    });

  }

  protected actualiser(): void {

    this.charger(
      this.donnees()?.page ?? 0
    );

    this.chargerStatistiques();

  }

  protected filtrerStatut(
    statut: StatutIncident | null
  ): void {

    this.statut.set(statut);
    this.charger(0);

  }

  protected reinitialiser(): void {

    this.statut.set(null);
    this.type.set(null);
    this.recherche.set('');

    this.charger(0);

  }
}